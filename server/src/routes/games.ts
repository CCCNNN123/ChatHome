import express from 'express'
import { pool } from '../db/connection'
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth'

const router = express.Router()

// 角色列表
const ROLES = ['werewolf', 'werewolf', 'seer', 'witch', 'hunter', 'guard']

// 创建游戏
router.post('/create', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id
    const username = (req.user as any).username || 'player'
    const nickname = (req.user as any).nickname || username

    // 创建游戏
    const [gameResult] = await pool.execute('INSERT INTO games (status, phase) VALUES (?, ?)', ['waiting', 'night'])
    const gameId = (gameResult as any).insertId

    // 打乱角色
    const shuffledRoles = [...ROLES].sort(() => Math.random() - 0.5)

    // 添加当前用户
    await pool.execute(
      'INSERT INTO game_players (game_id, user_id, username, nickname, role) VALUES (?, ?, ?, ?, ?)',
      [gameId, userId, username, nickname, shuffledRoles[0]]
    )

    // 添加AI玩家
    const aiNames = ['狼人猎手', '神秘预言家', '暗夜女巫', '英勇猎人', '忠诚守卫']
    for (let i = 0; i < aiNames.length; i++) {
      await pool.execute(
        'INSERT INTO game_players (game_id, user_id, username, nickname, role) VALUES (?, ?, ?, ?, ?)',
        [gameId, -i - 1, `ai_${i}`, aiNames[i], shuffledRoles[i + 1]]
      )
    }

    // 更新游戏状态为进行中
    await pool.execute('UPDATE games SET status = ? WHERE id = ?', ['playing', gameId])

    res.json({ game_id: gameId, role: shuffledRoles[0] })
  } catch (error) {
    console.error('Create game error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 获取游戏状态
router.get('/:gameId', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const gameId = parseInt(req.params.gameId)
    const userId = req.user!.id

    // 获取游戏信息
    const [gameRows] = await pool.execute('SELECT * FROM games WHERE id = ?', [gameId])
    if ((gameRows as any[]).length === 0) {
      return res.status(404).json({ detail: 'Game not found' })
    }

    const game = (gameRows as any[])[0]

    // 获取玩家列表
    const [playerRows] = await pool.execute('SELECT * FROM game_players WHERE game_id = ?', [gameId])
    const players = (playerRows as any[]).map((p: any) => ({
      id: p.user_id,
      username: p.username,
      nickname: p.nickname,
      role: p.role,
      alive: p.alive,
      voted: p.voted,
    }))

    // 获取当前用户角色
    const myPlayer = players.find((p: any) => p.id === userId)

    res.json({
      game: {
        id: game.id,
        status: game.status,
        phase: game.phase,
        round: game.round,
        winner: game.winner,
      },
      players,
      my_role: myPlayer?.role || null,
    })
  } catch (error) {
    console.error('Get game error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 执行游戏动作（杀人、查验、投票等）
router.post('/:gameId/action', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const gameId = parseInt(req.params.gameId)
    const userId = req.user!.id
    const { action_type, target_user_id } = req.body

    // 记录动作
    await pool.execute(
      'INSERT INTO game_actions (game_id, user_id, action_type, target_user_id) VALUES (?, ?, ?, ?)',
      [gameId, userId, action_type, target_user_id || null]
    )

    // 根据动作类型处理
    if (action_type === 'vote') {
      // 更新玩家投票状态
      await pool.execute('UPDATE game_players SET voted = TRUE WHERE game_id = ? AND user_id = ?', [gameId, userId])
    } else if (action_type === 'kill') {
      // 狼人杀人 - 更新目标玩家状态
      await pool.execute('UPDATE game_players SET alive = FALSE WHERE game_id = ? AND user_id = ?', [gameId, target_user_id])
    } else if (action_type === 'check') {
      // 预言家查验 - 返回目标角色
      const [playerRows] = await pool.execute('SELECT role FROM game_players WHERE game_id = ? AND user_id = ?', [gameId, target_user_id])
      const targetRole = (playerRows as any[])[0]?.role
      return res.json({ success: true, target_role: targetRole })
    }

    res.json({ success: true })
  } catch (error) {
    console.error('Game action error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 切换游戏阶段
router.post('/:gameId/phase', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const gameId = parseInt(req.params.gameId)
    const { phase } = req.body

    // 更新阶段
    await pool.execute('UPDATE games SET phase = ? WHERE id = ?', [phase, gameId])

    // 如果进入投票阶段，重置投票状态
    if (phase === 'voting') {
      await pool.execute('UPDATE game_players SET voted = FALSE WHERE game_id = ?', [gameId])
    }

    // 如果进入新夜晚，增加回合数
    if (phase === 'night') {
      await pool.execute('UPDATE games SET round = round + 1 WHERE id = ?', [gameId])
    }

    res.json({ success: true })
  } catch (error) {
    console.error('Change phase error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 结束游戏
router.post('/:gameId/end', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const gameId = parseInt(req.params.gameId)
    const { winner } = req.body

    await pool.execute('UPDATE games SET status = ?, winner = ? WHERE id = ?', ['ended', winner, gameId])
    res.json({ success: true })
  } catch (error) {
    console.error('End game error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// 获取用户当前游戏
router.get('/current', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.user!.id

    const [rows] = await pool.execute(`
      SELECT g.* FROM games g
      JOIN game_players gp ON g.id = gp.game_id
      WHERE gp.user_id = ? AND g.status = 'playing'
    `, [userId])

    if ((rows as any[]).length === 0) {
      return res.json({ game: null })
    }

    const game = (rows as any[])[0]
    res.json({ game: { id: game.id, phase: game.phase, round: game.round } })
  } catch (error) {
    console.error('Get current game error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

export default router
