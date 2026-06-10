import express from 'express'
import { pool } from '../db/connection'
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth'
import { addUserToRoomCache } from '../db/redis'
import multer from 'multer'
import path from 'path'
import fs from 'fs'

// 文件上传目录
const uploadsDir = path.join(__dirname, '../../uploads/rooms')
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true })
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9)
    cb(null, `${uniqueSuffix}${path.extname(file.originalname)}`)
  },
})

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
})

const router = express.Router()

router.get('/', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT r.*,
        (SELECT COUNT(*) FROM room_users ru WHERE ru.room_id = r.id) AS member_count,
        (SELECT m.content FROM messages m WHERE m.room_id = r.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
        (SELECT m.created_at FROM messages m WHERE m.room_id = r.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_at
      FROM rooms r
      JOIN room_users ru ON r.id = ru.room_id
      WHERE ru.user_id = ?
      ORDER BY last_message_at DESC, r.updated_at DESC
    `, [req.user!.id])

    res.json({ rooms: rows })
  } catch (error) {
    res.status(500).json({ detail: 'Internal server error' })
  }
})

router.post('/', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const { name, description } = req.body

    if (!name) {
      return res.status(400).json({ detail: 'Room name is required' })
    }

    const [result] = await pool.execute(
      'INSERT INTO rooms (name, description, created_by) VALUES (?, ?, ?)',
      [name, description || '', req.user!.id]
    )

    const roomId = (result as any).insertId

    await pool.execute(
      'INSERT INTO room_users (room_id, user_id) VALUES (?, ?)',
      [roomId, req.user!.id]
    )

    await addUserToRoomCache(req.user!.id, roomId)

    const [rows] = await pool.execute('SELECT * FROM rooms WHERE id = ?', [roomId])
    const room = (rows as any)[0]

    res.status(201).json({ room })
  } catch (error) {
    res.status(500).json({ detail: 'Internal server error' })
  }
})

router.post('/join', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const { room_id } = req.body

    if (!room_id) {
      return res.status(400).json({ detail: 'Room ID is required' })
    }

    const [roomRows] = await pool.execute('SELECT * FROM rooms WHERE id = ?', [room_id])
    
    if ((roomRows as any[]).length === 0) {
      return res.status(404).json({ detail: 'Room not found' })
    }

    try {
      await pool.execute(
        'INSERT IGNORE INTO room_users (room_id, user_id) VALUES (?, ?)',
        [room_id, req.user!.id]
      )
    } catch (error: any) {
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(400).json({ detail: 'Already joined this room' })
      }
      throw error
    }

    await addUserToRoomCache(req.user!.id, room_id)

    const [rows] = await pool.execute('SELECT * FROM rooms WHERE id = ?', [room_id])
    const room = (rows as any)[0]

    res.json({ room })
  } catch (error) {
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 搜索房间（支持加入公共房间）
router.get('/search', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const keyword = (req.query.q as string) || ''
    const userId = req.user!.id

    const [rows] = await pool.execute(`
      SELECT r.*,
        (SELECT COUNT(*) FROM room_users ru WHERE ru.room_id = r.id) AS member_count,
        (SELECT EXISTS(SELECT 1 FROM room_users ru2 WHERE ru2.room_id = r.id AND ru2.user_id = ?)) AS is_member
      FROM rooms r
      WHERE r.is_private = 0 AND (r.name LIKE ? OR r.description LIKE ?)
      ORDER BY r.updated_at DESC
      LIMIT 50
    `, [userId, `%${keyword}%`, `%${keyword}%`])

    res.json({ rooms: rows })
  } catch (error) {
    console.error('Search rooms error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 获取用户列表（用于创建私聊）
router.get('/users', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id
    const keyword = (req.query.q as string) || ''

    const [rows] = await pool.execute(`
      SELECT id, username, nickname, avatar, created_at
      FROM users
      WHERE id != ? AND (username LIKE ? OR nickname LIKE ?)
      ORDER BY username ASC
      LIMIT 50
    `, [userId, `%${keyword}%`, `%${keyword}%`])

    res.json({ users: rows })
  } catch (error) {
    console.error('Get users error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 创建或获取私聊房间
router.post('/direct', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const { user_id: targetUserId } = req.body
    const currentUserId = req.user!.id

    if (!targetUserId || targetUserId === currentUserId) {
      return res.status(400).json({ detail: 'Invalid target user' })
    }

    // 检查目标用户是否存在
    const [targetRows] = await pool.execute('SELECT id, username FROM users WHERE id = ?', [targetUserId])
    if ((targetRows as any[]).length === 0) {
      return res.status(404).json({ detail: 'User not found' })
    }

    // 查找是否已存在私聊（2 用户都加入的 is_private=1 房间）
    const [existingRows] = await pool.execute(`
      SELECT r.id, r.name
      FROM rooms r
      JOIN room_users ru1 ON r.id = ru1.room_id AND ru1.user_id = ?
      JOIN room_users ru2 ON r.id = ru2.room_id AND ru2.user_id = ?
      WHERE r.is_private = 1
      LIMIT 1
    `, [currentUserId, targetUserId])

    if ((existingRows as any[]).length > 0) {
      const room = (existingRows as any)[0]
      return res.json({ room, is_new: false })
    }

    // 创建新私聊房间
    const targetUser = (targetRows as any)[0]
    const currentUserRows = await pool.execute('SELECT username FROM users WHERE id = ?', [currentUserId])
    const currentUser = (currentUserRows[0] as any)[0]
    const roomName = `${currentUser?.username || '用户'} & ${targetUser.username}`

    const [insertResult] = await pool.execute(
      'INSERT INTO rooms (name, description, is_private, created_by) VALUES (?, ?, 1, ?)',
      [roomName, '私聊', currentUserId]
    )
    const roomId = (insertResult as any).insertId

    await pool.execute(
      'INSERT INTO room_users (room_id, user_id) VALUES (?, ?), (?, ?)',
      [roomId, currentUserId, roomId, targetUserId]
    )

    await addUserToRoomCache(currentUserId, roomId)
    await addUserToRoomCache(targetUserId, roomId)

    const [newRoomRows] = await pool.execute('SELECT * FROM rooms WHERE id = ?', [roomId])
    res.status(201).json({ room: (newRoomRows as any)[0], is_new: true })
  } catch (error) {
    console.error('Create direct room error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 文件上传到房间
router.post('/:roomId/upload', authenticateToken, upload.single('file'), async (req: AuthenticatedRequest, res) => {
  try {
    const roomId = parseInt(req.params.roomId)
    if (!req.file) {
      return res.status(400).json({ detail: 'No file uploaded' })
    }

    // 检查用户是否在房间里
    const [memberRows] = await pool.execute(
      'SELECT 1 FROM room_users WHERE room_id = ? AND user_id = ?',
      [roomId, req.user!.id]
    )
    if ((memberRows as any[]).length === 0) {
      return res.status(403).json({ detail: 'Not a member of this room' })
    }

    const fileUrl = `/uploads/rooms/${req.file.filename}`
    res.json({
      file_url: fileUrl,
      file_name: req.file.originalname,
      file_size: req.file.size,
    })
  } catch (error) {
    console.error('File upload error:', error)
    res.status(500).json({ detail: 'Failed to upload file' })
  }
})

router.get('/:roomId/messages', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const roomId = parseInt(req.params.roomId)

    const [rows] = await pool.execute(`
      SELECT m.id, m.message_id, m.room_id, m.user_id, m.content, m.message_type, m.emoji, m.file_url, m.file_name, m.reply_to, m.created_at, u.username, u.nickname
      FROM messages m
      JOIN users u ON m.user_id = u.id
      WHERE m.room_id = ?
      ORDER BY m.created_at ASC
      LIMIT 100
    `, [roomId])

    // 获取被引用的消息信息
    const replyIds = (rows as any[]).map((r) => r.reply_to).filter(Boolean)
    let replyMap: Record<string, any> = {}
    if (replyIds.length > 0) {
      const placeholders = replyIds.map(() => '?').join(',')
      const [replyRows] = await pool.execute(`
        SELECT m.message_id, m.content, m.user_id, u.username
        FROM messages m JOIN users u ON m.user_id = u.id
        WHERE m.message_id IN (${placeholders})
      `, replyIds)
      ;(replyRows as any[]).forEach((r) => {
        replyMap[r.message_id] = { content: r.content, username: r.username, user_id: r.user_id }
      })
    }

    const messages = (rows as any[]).map((row) => ({
      id: row.id,
      message_id: row.message_id,
      room_id: row.room_id,
      user_id: Number(row.user_id),
      username: row.username,
      nickname: row.nickname,
      content: row.content,
      message_type: row.message_type,
      emoji: row.emoji,
      file_url: row.file_url,
      file_name: row.file_name,
      reply_to: row.reply_to,
      reply_message: row.reply_to ? replyMap[row.reply_to] : null,
      created_at: row.created_at,
      read_by: [],
    }))

    res.json({ messages })
  } catch (error) {
    console.error('Get messages error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

export default router
