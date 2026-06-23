import express from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import multer from 'multer'
import path from 'path'
import { pool } from '../db/connection'
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth'
import fs from 'fs'

const router = express.Router()

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, '../../uploads')
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true })
}

// Configure multer for avatar uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir)
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9)
    const ext = path.extname(file.originalname)
    cb(null, `avatar-${uniqueSuffix}${ext}`)
  },
})

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase())
    const mimetype = allowedTypes.test(file.mimetype)
    if (extname && mimetype) {
      return cb(null, true)
    }
    cb(new Error('Only image files are allowed'))
  },
})

router.post('/register', async (req, res) => {
  try {
    console.log('Register request body:', req.body)
    const { username, password } = req.body

    if (!username || !password) {
      return res.status(400).json({ detail: 'Username and password are required' })
    }

    if (username.length < 3 || username.length > 50) {
      return res.status(400).json({ detail: 'Username must be 3-50 characters' })
    }

    if (password.length < 4) {
      return res.status(400).json({ detail: 'Password must be at least 4 characters' })
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    const [result] = await pool.execute(
      'INSERT INTO users (username, password, nickname) VALUES (?, ?, ?)',
      [username, hashedPassword, username]
    )

    const userId = (result as any).insertId

    // @ts-ignore
    const token = jwt.sign({ id: userId }, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN,
    })

    const [rows] = await pool.execute(
      'SELECT id, username, nickname, avatar, created_at, updated_at FROM users WHERE id = ?',
      [userId]
    )

    const user = (rows as any)[0]

    console.log('User registered:', user)
    res.status(201).json({ user, token })
  } catch (error: any) {
    console.error('Register error:', error)
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ detail: 'Username already exists' })
    }
    res.status(500).json({ detail: 'Internal server error', error: error.message })
  }
})

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body

    if (!username || !password) {
      return res.status(400).json({ detail: 'Username and password are required' })
    }

    const [rows] = await pool.execute(
      'SELECT * FROM users WHERE username = ?',
      [username]
    )

    const user = (rows as any)[0]

    if (!user) {
      return res.status(401).json({ detail: 'Invalid username or password' })
    }

    const validPassword = await bcrypt.compare(password, user.password)

    if (!validPassword) {
      return res.status(401).json({ detail: 'Invalid username or password' })
    }

    // @ts-ignore
    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN,
    })

    const safeUser = {
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      avatar: user.avatar,
      created_at: user.created_at,
      updated_at: user.updated_at,
    }

    res.json({ user: safeUser, token })
  } catch (error) {
    res.status(500).json({ detail: 'Internal server error' })
  }
})

router.get('/me', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, username, nickname, avatar, signature, bio, online_status, last_active, created_at, updated_at FROM users WHERE id = ?',
      [req.user!.id]
    )

    const user = (rows as any)[0]

    if (!user) {
      return res.status(404).json({ detail: 'User not found' })
    }

    res.json({ user })
  } catch (error) {
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 获取指定用户详情（公开）
router.get('/user/:userId', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = parseInt(req.params.userId)

    const [rows] = await pool.execute(
      'SELECT id, username, nickname, avatar, signature, bio, online_status, last_active, created_at FROM users WHERE id = ?',
      [userId]
    )

    if ((rows as any[]).length === 0) {
      return res.status(404).json({ detail: 'User not found' })
    }

    const user = (rows as any)[0]

    // 查询好友状态
    let friendship: any = null
    const [friendRows] = await pool.execute(
      'SELECT status FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)',
      [req.user!.id, userId, userId, req.user!.id]
    )
    if ((friendRows as any[]).length > 0) {
      friendship = (friendRows as any)[0]
    }

    res.json({ user, friendship })
  } catch (error) {
    console.error('Get user error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// Upload avatar
router.post('/avatar', authenticateToken, upload.single('avatar'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ detail: 'No file uploaded' })
    }

    const avatarUrl = `/uploads/${req.file.filename}`

    // Update user's avatar in database
    await pool.execute(
      'UPDATE users SET avatar = ? WHERE id = ?',
      [avatarUrl, req.user!.id]
    )

    res.json({ avatar: avatarUrl })
  } catch (error) {
    console.error('Avatar upload error:', error)
    res.status(500).json({ detail: 'Failed to upload avatar' })
  }
})

// Update user profile
router.put('/profile', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const { nickname, signature, bio } = req.body

    let updates: string[] = []
    let values: any[] = []

    if (nickname !== undefined) {
      if (nickname.length < 1 || nickname.length > 50) {
        return res.status(400).json({ detail: 'Nickname must be 1-50 characters' })
      }
      updates.push('nickname = ?')
      values.push(nickname)
    }

    if (signature !== undefined) {
      if (signature.length > 100) {
        return res.status(400).json({ detail: 'Signature too long' })
      }
      updates.push('signature = ?')
      values.push(signature)
    }

    if (bio !== undefined) {
      if (bio.length > 500) {
        return res.status(400).json({ detail: 'Bio too long' })
      }
      updates.push('bio = ?')
      values.push(bio)
    }

    if (updates.length > 0) {
      values.push(req.user!.id)
      await pool.execute(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values)
    }

    const [rows] = await pool.execute(
      'SELECT id, username, nickname, avatar, signature, bio, online_status, created_at, updated_at FROM users WHERE id = ?',
      [req.user!.id]
    )

    const user = (rows as any)[0]
    res.json({ user })
  } catch (error) {
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// ============= 好友系统 =============

// 获取好友列表
router.get('/friends', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id

    const [rows] = await pool.execute(`
      SELECT 
        u.id, 
        u.username, 
        u.nickname, 
        u.avatar, 
        u.signature, 
        u.online_status, 
        u.last_active,
        f.status,
        f.created_at as friendship_date
      FROM friends f
      JOIN users u ON (
        (f.user_id = ? AND f.friend_id = u.id) OR
        (f.friend_id = ? AND f.user_id = u.id)
      )
      WHERE f.status = 'accepted'
      ORDER BY u.online_status DESC, u.username ASC
    `, [userId, userId])

    res.json({ friends: rows })
  } catch (error) {
    console.error('Get friends error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 获取好友申请列表（收到的）
router.get('/friend-requests', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id

    const [rows] = await pool.execute(`
      SELECT 
        f.id,
        f.user_id,
        u.username, 
        u.nickname, 
        u.avatar,
        f.message,
        f.created_at,
        f.status
      FROM friends f
      JOIN users u ON f.user_id = u.id
      WHERE f.friend_id = ? AND f.status = 'pending'
      ORDER BY f.created_at DESC
    `, [userId])

    res.json({ requests: rows })
  } catch (error) {
    console.error('Get friend requests error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 发送好友申请
router.post('/friend-request', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id
    const { friend_id, message } = req.body

    if (!friend_id) {
      return res.status(400).json({ detail: 'Friend ID is required' })
    }

    if (friend_id === userId) {
      return res.status(400).json({ detail: 'Cannot add yourself as friend' })
    }

    // 检查目标用户是否存在
    const [targetRows] = await pool.execute('SELECT id FROM users WHERE id = ?', [friend_id])
    if ((targetRows as any[]).length === 0) {
      return res.status(404).json({ detail: 'User not found' })
    }

    // 检查是否已有好友关系
    const [existingRows] = await pool.execute(`
      SELECT * FROM friends 
      WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)
    `, [userId, friend_id, friend_id, userId])

    if ((existingRows as any[]).length > 0) {
      const existing = (existingRows as any)[0]
      if (existing.status === 'accepted') {
        return res.status(400).json({ detail: 'Already friends' })
      } else if (existing.user_id === userId) {
        return res.status(400).json({ detail: 'Friend request already sent' })
      } else if (existing.user_id === friend_id) {
        // 对方先申请了我，直接接受
        await pool.execute('UPDATE friends SET status = ? WHERE id = ?', ['accepted', existing.id])
        return res.json({ success: true, message: 'Mutual friend request accepted', status: 'accepted' })
      }
    }

    // 创建好友申请
    await pool.execute(
      'INSERT INTO friends (user_id, friend_id, status, message) VALUES (?, ?, ?, ?)',
      [userId, friend_id, 'pending', message || '']
    )

    res.json({ success: true, status: 'pending' })
  } catch (error: any) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ detail: 'Friend request already exists' })
    }
    console.error('Friend request error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 接受/拒绝好友申请
router.post('/friend-request/:requestId/respond', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id
    const requestId = parseInt(req.params.requestId)
    const { accept } = req.body

    // 检查是否是收到的申请
    const [rows] = await pool.execute('SELECT * FROM friends WHERE id = ? AND friend_id = ?', [requestId, userId])
    if ((rows as any[]).length === 0) {
      return res.status(404).json({ detail: 'Friend request not found' })
    }

    const newStatus = accept === true ? 'accepted' : 'rejected'
    await pool.execute('UPDATE friends SET status = ? WHERE id = ?', [newStatus, requestId])

    res.json({ success: true, status: newStatus })
  } catch (error) {
    console.error('Respond friend request error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 删除好友
router.delete('/friends/:friendId', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id
    const friendId = parseInt(req.params.friendId)

    await pool.execute(
      'DELETE FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)',
      [userId, friendId, friendId, userId]
    )

    res.json({ success: true })
  } catch (error) {
    console.error('Delete friend error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

export default router
