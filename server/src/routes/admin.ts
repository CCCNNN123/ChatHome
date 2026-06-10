import express from 'express'
import { pool } from '../db/connection'
import { authenticateToken, requireAdmin, AuthenticatedRequest } from '../middleware/auth'

const router = express.Router()

// Get all users (admin only)
router.get('/users', authenticateToken, requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, username, nickname, avatar, role, created_at, updated_at FROM users ORDER BY created_at DESC'
    )
    res.json({ users: rows })
  } catch (error) {
    console.error('Get users error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// Update user role (admin only)
router.put('/users/:id/role', authenticateToken, requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = parseInt(req.params.id)
    const { role } = req.body

    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ detail: 'Invalid role' })
    }

    // Prevent admin from demoting themselves
    if (userId === req.user!.id) {
      return res.status(400).json({ detail: 'Cannot modify your own role' })
    }

    await pool.execute('UPDATE users SET role = ? WHERE id = ?', [role, userId])

    const [rows] = await pool.execute(
      'SELECT id, username, nickname, avatar, role, created_at, updated_at FROM users WHERE id = ?',
      [userId]
    )

    const user = (rows as any[])[0]
    if (!user) {
      return res.status(404).json({ detail: 'User not found' })
    }

    res.json({ user })
  } catch (error) {
    console.error('Update user role error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// Delete user (admin only)
router.delete('/users/:id', authenticateToken, requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = parseInt(req.params.id)

    // Prevent admin from deleting themselves
    if (userId === req.user!.id) {
      return res.status(400).json({ detail: 'Cannot delete your own account' })
    }

    await pool.execute('DELETE FROM users WHERE id = ?', [userId])

    res.json({ success: true })
  } catch (error) {
    console.error('Delete user error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

// Get system stats (admin only)
router.get('/stats', authenticateToken, requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const [userCount] = await pool.execute('SELECT COUNT(*) as count FROM users')
    const [roomCount] = await pool.execute('SELECT COUNT(*) as count FROM rooms')
    const [messageCount] = await pool.execute('SELECT COUNT(*) as count FROM messages')
    const [docCount] = await pool.execute('SELECT COUNT(*) as count FROM knowledge_docs')

    res.json({
      stats: {
        users: (userCount as any[])[0].count,
        rooms: (roomCount as any[])[0].count,
        messages: (messageCount as any[])[0].count,
        documents: (docCount as any[])[0].count,
      }
    })
  } catch (error) {
    console.error('Get stats error:', error)
    res.status(500).json({ detail: 'Internal server error' })
  }
})

export default router