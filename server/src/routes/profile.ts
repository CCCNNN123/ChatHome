import express from 'express'
import { pool } from '../db/connection'
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth'
import multer from 'multer'
import path from 'path'
import fs from 'fs'

const router = express.Router()

// 个人主页文件上传配置
const profileUploadsDir = path.join(__dirname, '../../uploads/profiles')
if (!fs.existsSync(profileUploadsDir)) {
  fs.mkdirSync(profileUploadsDir, { recursive: true })
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, profileUploadsDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9)
    cb(null, `${uniqueSuffix}${path.extname(file.originalname)}`)
  },
})

const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } })

// 获取用户个人主页
router.get('/:userId', async (req: AuthenticatedRequest, res) => {
  try {
    const userId = parseInt(req.params.userId)

    // 获取用户基础信息（包括等级、获赞、动态、兴趣标签）
    const [userRows] = await pool.execute(
      'SELECT id, username, nickname, avatar, signature, bio, online_status, last_active, created_at, level, likes, posts, interests FROM users WHERE id = ?',
      [userId]
    )

    if ((userRows as any[]).length === 0) {
      return res.status(404).json({ detail: 'User not found' })
    }

    const userRaw = (userRows as any[])[0]

    // 获取好友数量
    const [friendCountRows] = await pool.execute(
      'SELECT COUNT(*) as friend_count FROM friends WHERE (user_id = ? OR friend_id = ?) AND status = "accepted"',
      [userId, userId]
    )
    const friendCount = (friendCountRows as any[])[0].friend_count

    // 获取个人主页扩展信息
    const [profileRows] = await pool.execute(
      'SELECT * FROM user_profiles WHERE user_id = ?',
      [userId]
    )

    const profile = (profileRows as any[]).length > 0 ? (profileRows as any)[0] : null

    // 解析 JSON 字段
    const interests = userRaw.interests
      ? typeof userRaw.interests === 'string'
        ? JSON.parse(userRaw.interests)
        : userRaw.interests
      : []

    res.json({
      user: {
        id: userRaw.id,
        username: userRaw.username,
        nickname: userRaw.nickname,
        avatar: userRaw.avatar,
        signature: userRaw.signature,
        bio: userRaw.bio,
        online_status: userRaw.online_status,
        last_active: userRaw.last_active,
        created_at: userRaw.created_at,
        level: userRaw.level || 1,
        likes: userRaw.likes || 0,
        posts: userRaw.posts || 0,
        interests: Array.isArray(interests) ? interests : [],
        friend_count: friendCount,
      },
      profile: profile ? {
        cover_url: profile.cover_url,
        bio: profile.bio,
        mood: profile.mood,
        location: profile.location,
        elements: profile.elements ? JSON.parse(profile.elements) : null,
        updated_at: profile.updated_at,
      } : null,
    })
  } catch (error) {
    console.error('Get profile error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 更新个人主页（用户表字段）
router.put('/user', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id
    const { bio, interests } = req.body

    const updates: string[] = []
    const values: any[] = []

    if (bio !== undefined) {
      updates.push('bio = ?')
      values.push(bio)
    }
    if (interests !== undefined) {
      updates.push('interests = ?')
      values.push(Array.isArray(interests) ? JSON.stringify(interests) : interests)
    }

    if (updates.length > 0) {
      values.push(userId)
      await pool.execute(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values)
    }

    res.json({ success: true })
  } catch (error) {
    console.error('Update user profile error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 更新个人主页（扩展表字段）
router.put('/', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id
    const { cover_url, bio, mood, location, elements } = req.body

    const [rows] = await pool.execute('SELECT id FROM user_profiles WHERE user_id = ?', [userId])
    const exists = (rows as any[]).length > 0

    if (exists) {
      const updates: string[] = []
      const values: any[] = []
      if (cover_url !== undefined) {
        updates.push('cover_url = ?')
        values.push(cover_url)
      }
      if (bio !== undefined) {
        updates.push('bio = ?')
        values.push(bio)
      }
      if (mood !== undefined) {
        updates.push('mood = ?')
        values.push(mood)
      }
      if (location !== undefined) {
        updates.push('location = ?')
        values.push(location)
      }
      if (elements !== undefined) {
        updates.push('elements = ?')
        values.push(JSON.stringify(elements))
      }

      if (updates.length > 0) {
        values.push(userId)
        await pool.execute(`UPDATE user_profiles SET ${updates.join(', ')} WHERE user_id = ?`, values)
      }
    } else {
      await pool.execute(
        'INSERT INTO user_profiles (user_id, cover_url, bio, mood, location, elements) VALUES (?, ?, ?, ?, ?, ?)',
        [userId, cover_url || null, bio || null, mood || null, location || null, elements ? JSON.stringify(elements) : null]
      )
    }

    res.json({ success: true })
  } catch (error) {
    console.error('Update profile error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 上传封面图
router.post('/cover', authenticateToken, upload.single('file'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ detail: 'No file uploaded' })
    }
    const userId = req.user!.id
    const coverUrl = `/uploads/profiles/${req.file.filename}`

    const [rows] = await pool.execute('SELECT id FROM user_profiles WHERE user_id = ?', [userId])
    if ((rows as any[]).length > 0) {
      await pool.execute('UPDATE user_profiles SET cover_url = ? WHERE user_id = ?', [coverUrl, userId])
    } else {
      await pool.execute('INSERT INTO user_profiles (user_id, cover_url) VALUES (?, ?)', [userId, coverUrl])
    }

    res.json({ cover_url: coverUrl })
  } catch (error) {
    console.error('Upload cover error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 上传自由编辑区的文件（图片/视频等）
router.post('/upload', authenticateToken, upload.single('file'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ detail: 'No file uploaded' })
    }
    const fileUrl = `/uploads/profiles/${req.file.filename}`
    res.json({
      file_url: fileUrl,
      file_name: req.file.originalname,
      file_type: req.file.mimetype,
      file_size: req.file.size,
    })
  } catch (error) {
    console.error('Upload file error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

export default router
