import express from 'express'
import { pool } from '../db/connection'
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth'

const router = express.Router()

// 获取当前用户的树洞数据
router.get('/', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id

    const [rows] = await pool.execute(
      'SELECT * FROM tree_holes WHERE user_id = ?',
      [userId]
    )

    if ((rows as any[]).length === 0) {
      return res.json({ keywords: [], answers: null })
    }

    const data = (rows as any[])[0]
    res.json({
      keywords: typeof data.keywords === 'string' ? JSON.parse(data.keywords) : data.keywords,
      answers: data.answers ? (typeof data.answers === 'string' ? JSON.parse(data.answers) : data.answers) : null,
      updated_at: data.updated_at,
    })
  } catch (error) {
    console.error('Get tree hole error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 保存/更新树洞数据
router.post('/', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id
    const { keywords, answers } = req.body

    if (!keywords || !Array.isArray(keywords) || keywords.length === 0) {
      return res.status(400).json({ detail: 'Keywords array is required' })
    }

    // 清理关键词（去重、去空）
    const cleanKeywords = keywords
      .map((k: string) => k.trim().toLowerCase())
      .filter((k: string, i: number, arr: string[]) => k && arr.indexOf(k) === i)
      .slice(0, 50) // 最多50个关键词

    if (cleanKeywords.length < 3) {
      return res.status(400).json({ detail: 'At least 3 keywords are required' })
    }

    // upsert
    await pool.execute(
      `INSERT INTO tree_holes (user_id, keywords, answers) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE keywords = VALUES(keywords), answers = VALUES(answers)`,
      [userId, JSON.stringify(cleanKeywords), answers ? JSON.stringify(answers) : null]
    )

    res.json({
      success: true,
      keywords: cleanKeywords,
      answers,
      wordCount: cleanKeywords.length,
    })
  } catch (error) {
    console.error('Save tree hole error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 删除树洞数据
router.delete('/', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id
    await pool.execute('DELETE FROM tree_holes WHERE user_id = ?', [userId])
    res.json({ success: true })
  } catch (error) {
    console.error('Delete tree hole error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 计算两个关键词数组的相似度（Jaccard 相似系数）
function calculateSimilarity(keywords1: string[], keywords2: string[]): number {
  if (keywords1.length === 0 || keywords2.length === 0) return 0

  const set1 = new Set(keywords1.map((k) => k.toLowerCase()))
  const set2 = new Set(keywords2.map((k) => k.toLowerCase()))

  let intersection = 0
  set1.forEach((k) => {
    if (set2.has(k)) intersection++
  })

  const union = set1.size + set2.size - intersection
  return union === 0 ? 0 : (intersection / union) * 100
}

// 寻找匹配基友
router.get('/match', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id
    const minSimilarity = parseFloat((req.query.min as string) || '80')

    // 获取当前用户的关键词
    const [myRows] = await pool.execute(
      'SELECT keywords FROM tree_holes WHERE user_id = ?',
      [userId]
    )

    if ((myRows as any[]).length === 0) {
      return res.status(400).json({ detail: 'Please save your tree hole data first' })
    }

    const myKeywords: string[] = typeof (myRows as any[])[0].keywords === 'string'
      ? JSON.parse((myRows as any[])[0].keywords)
      : (myRows as any[])[0].keywords

    // 获取所有其他用户的关键词
    const [allRows] = await pool.execute(
      'SELECT user_id, keywords FROM tree_holes WHERE user_id != ?',
      [userId]
    )

    // 计算相似度并排序
    const matches: Array<{ user_id: number; similarity: number; keywords: string[] }> = []

    for (const row of allRows as any[]) {
      const theirKeywords: string[] = typeof row.keywords === 'string'
        ? JSON.parse(row.keywords)
        : row.keywords

      const similarity = calculateSimilarity(myKeywords, theirKeywords)

      if (similarity >= minSimilarity) {
        matches.push({
          user_id: row.user_id,
          similarity: Math.round(similarity * 100) / 100,
          keywords: theirKeywords,
        })
      }
    }

    // 按相似度降序排列
    matches.sort((a, b) => b.similarity - a.similarity)

    // 获取匹配用户的详细信息
    if (matches.length === 0) {
      return res.json({ matches: [], total: 0 })
    }

    const userIds = matches.map((m) => m.user_id)
    const placeholders = userIds.map(() => '?').join(',')
    const [userRows] = await pool.execute(
      `SELECT id, username, nickname, avatar, signature, online_status FROM users WHERE id IN (${placeholders})`,
      userIds
    )

    const userMap = new Map((userRows as any[]).map((u) => [u.id, u]))

    const detailedMatches = matches.map((m) => ({
      ...m,
      user: userMap.get(m.user_id) || null,
    }))

    res.json({
      matches: detailedMatches,
      total: detailedMatches.length,
      yourKeywords: myKeywords,
    })
  } catch (error) {
    console.error('Match error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 获取收到的匹配推送
router.get('/recommendations', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id

    const [rows] = await pool.execute(`
      SELECT mr.*, u.username, u.nickname, u.avatar, u.signature, u.online_status,
             th.keywords as matched_keywords
      FROM match_recommendations mr
      JOIN users u ON mr.matched_user_id = u.id
      LEFT JOIN tree_holes th ON mr.matched_user_id = th.user_id
      WHERE mr.user_id = ? AND mr.status = 'pending'
      ORDER BY mr.similarity DESC
    `, [userId])

    const recommendations = (rows as any[]).map((r) => ({
      id: r.id,
      similarity: parseFloat(r.similarity),
      matched_keywords: r.matched_keywords
        ? (typeof r.matched_keywords === 'string' ? JSON.parse(r.matched_keywords) : r.matched_keywords)
        : [],
      user: {
        id: r.matched_user_id,
        username: r.username,
        nickname: r.nickname,
        avatar: r.avatar,
        signature: r.signature,
        online_status: r.online_status,
      },
      created_at: r.created_at,
    }))

    res.json({ recommendations })
  } catch (error) {
    console.error('Get recommendations error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 处理匹配推送（接受/拒绝/查看）
router.post('/recommendations/:id', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id
    const recommendationId = parseInt(req.params.id)
    const { action, create_friend } = req.body // action: 'view' | 'accept' | 'reject'

    // 获取推送详情
    const [rows] = await pool.execute(
      'SELECT * FROM match_recommendations WHERE id = ? AND user_id = ?',
      [recommendationId, userId]
    )

    if ((rows as any[]).length === 0) {
      return res.status(404).json({ detail: 'Recommendation not found' })
    }

    const rec = (rows as any[])[0]

    if (action === 'reject') {
      await pool.execute(
        'UPDATE match_recommendations SET status = ? WHERE id = ?',
        ['rejected', recommendationId]
      )
      return res.json({ success: true, action: 'rejected' })
    }

    if (action === 'view') {
      await pool.execute(
        'UPDATE match_recommendations SET status = ? WHERE id = ?',
        ['viewed', recommendationId]
      )
      return res.json({ success: true, action: 'viewed' })
    }

    if (action === 'accept' || create_friend) {
      // 更新状态为已接受
      await pool.execute(
        'UPDATE match_recommendations SET status = ? WHERE id = ?',
        ['accepted', recommendationId]
      )

      // 创建好友关系
      await pool.execute(`
        INSERT INTO friends (user_id, friend_id, status, message)
        VALUES (?, ?, 'accepted', '树洞匹配推荐')
        ON DUPLICATE KEY UPDATE status = 'accepted'
      `, [userId, rec.matched_user_id])

      // 也给对方建立关系
      await pool.execute(`
        INSERT INTO friends (user_id, friend_id, status, message)
        VALUES (?, ?, 'accepted', '树洞匹配推荐')
        ON DUPLICATE KEY UPDATE status = 'accepted'
      `, [rec.matched_user_id, userId])

      return res.json({ success: true, action: 'accepted', friend_added: true })
    }

    res.status(400).json({ detail: 'Invalid action' })
  } catch (error) {
    console.error('Process recommendation error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

export default router
