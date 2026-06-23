import express from 'express'
import { pool } from '../db/connection'
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth'
import multer from 'multer'
import path from 'path'
import fs from 'fs'

const router = express.Router()

// 图片上传配置
const feedsUploadsDir = path.join(__dirname, '../../uploads/feeds')
if (!fs.existsSync(feedsUploadsDir)) {
  fs.mkdirSync(feedsUploadsDir, { recursive: true })
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, feedsUploadsDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9)
    cb(null, `${uniqueSuffix}${path.extname(file.originalname)}`)
  },
})

const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } })

// 获取朋友圈动态列表
router.get('/', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id

    // 获取动态列表（按时间倒序）
    const [feedRows] = await pool.execute(`
      SELECT f.*, u.username, u.nickname, u.avatar 
      FROM feeds f 
      JOIN users u ON f.user_id = u.id 
      ORDER BY f.created_at DESC 
      LIMIT 20
    `)

    const feeds = await Promise.all((feedRows as any[]).map(async (feed: any) => {
      // 获取点赞数
      const [likeCountRows] = await pool.execute('SELECT COUNT(*) as like_count FROM feed_likes WHERE feed_id = ?', [feed.id])
      const likeCount = (likeCountRows as any[])[0].like_count

      // 检查当前用户是否点赞
      const [likedRows] = await pool.execute('SELECT id FROM feed_likes WHERE feed_id = ? AND user_id = ?', [feed.id, userId])
      const liked = (likedRows as any[]).length > 0

      // 获取评论列表
      const [commentRows] = await pool.execute(`
        SELECT c.*, u.username, u.nickname 
        FROM feed_comments c 
        JOIN users u ON c.user_id = u.id 
        WHERE c.feed_id = ? 
        ORDER BY c.created_at ASC
      `, [feed.id])

      // 解析图片JSON - 支持TEXT和JSON字段
      let images: string[] = []
      if (feed.images) {
        try {
          const parsed = typeof feed.images === 'string' ? JSON.parse(feed.images) : feed.images
          images = Array.isArray(parsed) ? parsed : []
        } catch {
          images = []
        }
      }

      return {
        id: feed.id,
        userId: feed.user_id,
        username: feed.username,
        nickname: feed.nickname,
        avatar: feed.avatar,
        content: feed.content,
        images,
        video: feed.video_url,
        location: feed.location,
        createdAt: feed.created_at,
        likes: likeCount,
        liked,
        comments: (commentRows as any[]).map((c: any) => ({
          id: c.id,
          userId: c.user_id,
          username: c.username,
          nickname: c.nickname,
          content: c.content,
          createdAt: c.created_at,
        })),
      }
    }))

    res.json(feeds)
  } catch (error) {
    console.error('Get feeds error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 获取单条动态详情
router.get('/:feedId', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const feedId = parseInt(req.params.feedId)
    const userId = req.user!.id

    const [feedRows] = await pool.execute(`
      SELECT f.*, u.username, u.nickname, u.avatar 
      FROM feeds f 
      JOIN users u ON f.user_id = u.id 
      WHERE f.id = ?
    `, [feedId])

    if ((feedRows as any[]).length === 0) {
      return res.status(404).json({ detail: 'Feed not found' })
    }

    const feed = (feedRows as any[])[0]

    // 获取点赞数
    const [likeCountRows] = await pool.execute('SELECT COUNT(*) as like_count FROM feed_likes WHERE feed_id = ?', [feedId])
    const likeCount = (likeCountRows as any[])[0].like_count

    // 检查当前用户是否点赞
    const [likedRows] = await pool.execute('SELECT id FROM feed_likes WHERE feed_id = ? AND user_id = ?', [feedId, userId])
    const liked = (likedRows as any[]).length > 0

    // 获取评论列表
    const [commentRows] = await pool.execute(`
      SELECT c.*, u.username, u.nickname 
      FROM feed_comments c 
      JOIN users u ON c.user_id = u.id 
      WHERE c.feed_id = ? 
      ORDER BY c.created_at ASC
    `, [feedId])

    // 解析图片JSON
    let images: string[] = []
    if (feed.images) {
      try {
        const parsed = typeof feed.images === 'string' ? JSON.parse(feed.images) : feed.images
        images = Array.isArray(parsed) ? parsed : []
      } catch {
        images = []
      }
    }

    res.json({
      id: feed.id,
      userId: feed.user_id,
      username: feed.username,
      nickname: feed.nickname,
      avatar: feed.avatar,
      content: feed.content,
      images,
      video: feed.video_url,
      location: feed.location,
      createdAt: feed.created_at,
      likes: likeCount,
      liked,
      comments: (commentRows as any[]).map((c: any) => ({
        id: c.id,
        userId: c.user_id,
        username: c.username,
        nickname: c.nickname,
        content: c.content,
        createdAt: c.created_at,
      })),
    })
  } catch (error) {
    console.error('Get feed error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 发布动态
router.post('/', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id
    const { content, images, video_url, location } = req.body

    // 解析图片数组
    let imagesJson = null
    if (Array.isArray(images) && images.length > 0) {
      imagesJson = JSON.stringify(images)
    }

    const [result] = await pool.execute(
      'INSERT INTO feeds (user_id, content, images, video_url, location) VALUES (?, ?, ?, ?, ?)',
      [userId, content || null, imagesJson, video_url || null, location || null]
    )

    res.json({ feed_id: (result as any).insertId })
  } catch (error: any) {
    console.error('Create feed error:', error)
    res.status(500).json({ detail: error?.message || 'Internal server error' })
  }
})

// 上传图片
router.post('/upload', authenticateToken, upload.single('file'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ detail: 'No file uploaded' })
    }
    const fileUrl = `/uploads/feeds/${req.file.filename}`
    res.json({ file_url: fileUrl })
  } catch (error) {
    console.error('Upload image error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 删除动态
router.delete('/:feedId', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const feedId = parseInt(req.params.feedId)
    const userId = req.user!.id

    // 检查权限
    const [feedRows] = await pool.execute('SELECT user_id FROM feeds WHERE id = ?', [feedId])
    if ((feedRows as any[]).length === 0) {
      return res.status(404).json({ detail: 'Feed not found' })
    }

    const feed = (feedRows as any[])[0]
    if (feed.user_id !== userId) {
      return res.status(403).json({ detail: 'Not authorized' })
    }

    await pool.execute('DELETE FROM feeds WHERE id = ?', [feedId])
    res.json({ success: true })
  } catch (error) {
    console.error('Delete feed error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 点赞/取消点赞
router.post('/:feedId/like', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const feedId = parseInt(req.params.feedId)
    const userId = req.user!.id

    // 检查是否已点赞
    const [existingRows] = await pool.execute('SELECT id FROM feed_likes WHERE feed_id = ? AND user_id = ?', [feedId, userId])

    if ((existingRows as any[]).length > 0) {
      // 取消点赞
      await pool.execute('DELETE FROM feed_likes WHERE feed_id = ? AND user_id = ?', [feedId, userId])
      res.json({ success: true, liked: false })
    } else {
      // 点赞
      await pool.execute('INSERT INTO feed_likes (feed_id, user_id) VALUES (?, ?)', [feedId, userId])
      res.json({ success: true, liked: true })
    }
  } catch (error) {
    console.error('Like feed error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 添加评论
router.post('/:feedId/comments', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const feedId = parseInt(req.params.feedId)
    const userId = req.user!.id
    const { content } = req.body

    const [result] = await pool.execute(
      'INSERT INTO feed_comments (feed_id, user_id, content) VALUES (?, ?, ?)',
      [feedId, userId, content]
    )

    // 获取评论详情
    const [commentRows] = await pool.execute(`
      SELECT c.*, u.username, u.nickname 
      FROM feed_comments c 
      JOIN users u ON c.user_id = u.id 
      WHERE c.id = ?
    `, [(result as any).insertId])

    const comment = (commentRows as any[])[0]
    res.json({
      id: comment.id,
      userId: comment.user_id,
      username: comment.username,
      nickname: comment.nickname,
      content: comment.content,
      createdAt: comment.created_at,
    })
  } catch (error) {
    console.error('Add comment error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 删除评论
router.delete('/:feedId/comments/:commentId', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const commentId = parseInt(req.params.commentId)
    const userId = req.user!.id

    // 检查权限
    const [commentRows] = await pool.execute('SELECT user_id FROM feed_comments WHERE id = ?', [commentId])
    if ((commentRows as any[]).length === 0) {
      return res.status(404).json({ detail: 'Comment not found' })
    }

    const comment = (commentRows as any[])[0]
    if (comment.user_id !== userId) {
      return res.status(403).json({ detail: 'Not authorized' })
    }

    await pool.execute('DELETE FROM feed_comments WHERE id = ?', [commentId])
    res.json({ success: true })
  } catch (error) {
    console.error('Delete comment error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

export default router
