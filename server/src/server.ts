import express from 'express'
import http from 'http'
import { WebSocketServer } from 'ws'
import cors from 'cors'
import dotenv from 'dotenv'
import path from 'path'
import { initDatabase, createDatabaseIfNotExists } from './db/connection'
import { connectRedis } from './db/redis'
import { ChatServer } from './ws/ChatServer'
import authRoutes from './routes/auth'
import roomRoutes from './routes/rooms'
import aiRoutes from './routes/ai'
import knowledgeRoutes from './routes/knowledge'
import adminRoutes from './routes/admin'
import treeholeRoutes from './routes/treehole'
import profileRoutes from './routes/profile'
import gameRoutes from './routes/games'
import feedRoutes from './routes/feeds'

dotenv.config()

const app = express()
const server = http.createServer(app)
const wss = new WebSocketServer({ server })

const corsOrigin = process.env.CORS_ORIGIN || '*'
app.use(cors({ origin: corsOrigin }))
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')))

app.use('/api/auth', authRoutes)
app.use('/api/rooms', roomRoutes)
app.use('/api/treehole', treeholeRoutes)
app.use('/api/profile', profileRoutes)
app.use('/api/games', gameRoutes)
app.use('/api/feeds', feedRoutes)
app.use('/api/ai', aiRoutes)
app.use('/api/knowledge', knowledgeRoutes)
app.use('/api/admin', adminRoutes)

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' })
})

new ChatServer(wss)

const PORT = process.env.PORT || 8000

async function start() {
  try {
    await createDatabaseIfNotExists()
    await initDatabase()
    await connectRedis()
    server.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`)
      console.log(`WebSocket server running on ws://localhost:${PORT}`)
    })
  } catch (error) {
    console.error('Failed to start server:', error)
    process.exit(1)
  }
}

start()
