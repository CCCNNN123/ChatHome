import { WebSocketServer, WebSocket, type RawData } from 'ws'
import jwt from 'jsonwebtoken'
import { pool } from '../db/connection'
import { isMessageDuplicate, markMessageProcessed, addUserToRoomCache, getUserRoomsFromCache } from '../db/redis'
import type { WSMessageServer, WSMessageClient } from '../types'

interface ClientConnection {
  ws: WebSocket
  userId: number
  username: string
  roomIds: number[]
  typingRooms: Set<number>
}

export class ChatServer {
  private wss: WebSocketServer
  private clients: Map<string, ClientConnection> = new Map()
  private roomClients: Map<number, Set<string>> = new Map()
  private typingTimers: Map<string, NodeJS.Timeout> = new Map()

  constructor(wss: WebSocketServer) {
    this.wss = wss
    this.setupEventListeners()
  }

  private setupEventListeners() {
    this.wss.on('connection', (ws, req) => {
      this.handleConnection(ws, req)
    })
  }

  private async handleConnection(ws: WebSocket, req: any) {
    const token = req.url?.split('token=')[1]

    if (!token) {
      ws.close(1008, 'No token provided')
      return
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as { id: number }
      
      const [rows] = await pool.execute('SELECT id, username FROM users WHERE id = ?', [decoded.id])
      const user = (rows as { id: number; username: string }[])[0]

      if (!user) {
        ws.close(1008, 'Invalid token')
        return
      }

      const clientId = this.generateClientId()
      const connection: ClientConnection = {
        ws,
        userId: user.id,
        username: user.username,
        roomIds: [],
        typingRooms: new Set(),
      }

      this.clients.set(clientId, connection)

      this.joinUserToRooms(clientId, connection)

      ws.on('message', (data) => {
        this.handleMessage(clientId, data)
      })

      ws.on('close', () => {
        this.handleDisconnect(clientId)
      })
    } catch (error) {
      ws.close(1008, 'Invalid token')
    }
  }

  private async joinUserToRooms(clientId: string, connection: ClientConnection) {
    let roomIds: number[] = []
    
    try {
      const cachedRoomIds = await getUserRoomsFromCache(connection.userId)
      if (cachedRoomIds.length > 0) {
        console.log(`Loading cached rooms for user ${connection.userId}: ${cachedRoomIds}`)
        roomIds = cachedRoomIds
        
        for (const roomId of roomIds) {
          try {
            await pool.execute(
              'INSERT IGNORE INTO room_users (room_id, user_id) VALUES (?, ?)',
              [roomId, connection.userId]
            )
          } catch (e) {
            console.error(`Failed to join room ${roomId}:`, e)
          }
        }
      } else {
        const [rows] = await pool.execute(
          'SELECT room_id FROM room_users WHERE user_id = ?',
          [connection.userId]
        )
        roomIds = (rows as { room_id: number }[]).map((r) => r.room_id)
      }
    } catch (e) {
      console.error('Failed to load cached rooms:', e)
      const [rows] = await pool.execute(
        'SELECT room_id FROM room_users WHERE user_id = ?',
        [connection.userId]
      )
      roomIds = (rows as { room_id: number }[]).map((r) => r.room_id)
    }
    
    connection.roomIds = roomIds

    roomIds.forEach((roomId) => {
      if (!this.roomClients.has(roomId)) {
        this.roomClients.set(roomId, new Set())
      }
      this.roomClients.get(roomId)!.add(clientId)
    })

    this.broadcastOnlineUsers()
  }

  private handleMessage(clientId: string, data: RawData) {
    try {
      const message: WSMessageClient = JSON.parse(data.toString())
      const connection = this.clients.get(clientId)

      if (!connection) return

      switch (message.type) {
        case 'chat_message':
          this.handleChatMessage(clientId, message)
          break
        case 'join_room':
          this.handleJoinRoom(clientId, message.room_id!)
          break
        case 'typing':
          this.handleTyping(clientId, message.room_id!, true)
          break
        case 'stop_typing':
          this.handleTyping(clientId, message.room_id!, false)
          break
        case 'mark_read':
          this.handleMarkRead(clientId, message.message_id!, message.room_id!)
          break
      }
    } catch (error) {
      console.error('Message parse error:', error)
    }
  }

  private async handleTyping(clientId: string, roomId: number, isTyping: boolean) {
    const connection = this.clients.get(clientId)
    if (!connection) return

    if (!connection.roomIds.includes(roomId)) return

    const timerKey = `${clientId}-${roomId}`
    
    // Clear existing timer if any
    const existingTimer = this.typingTimers.get(timerKey)
    if (existingTimer) {
      clearTimeout(existingTimer)
      this.typingTimers.delete(timerKey)
    }

    if (isTyping) {
      connection.typingRooms.add(roomId)
      
      // Auto-stop typing after 3 seconds
      const timer = setTimeout(() => {
        this.handleTyping(clientId, roomId, false)
      }, 3000)
      this.typingTimers.set(timerKey, timer)
    } else {
      connection.typingRooms.delete(roomId)
    }

    const response: WSMessageServer = {
      type: isTyping ? 'user_typing' : 'user_stop_typing',
      user_id: connection.userId,
      username: connection.username,
      room_id: roomId,
    }

    this.broadcastToRoom(roomId, response, clientId)
  }

  private async handleMarkRead(clientId: string, messageId: string, roomId: number) {
    const connection = this.clients.get(clientId)
    if (!connection) return

    try {
      await pool.execute(
        'INSERT IGNORE INTO message_reads (message_id, user_id) VALUES (?, ?)',
        [messageId, connection.userId]
      )

      // Broadcast read status to room
      const response: WSMessageServer = {
        type: 'message_read',
        message_id: messageId,
        room_id: roomId,
        user_id: connection.userId,
        username: connection.username,
        read_by: [{ 
          user_id: connection.userId, 
          username: connection.username, 
          read_at: new Date().toISOString() 
        }],
      }

      this.broadcastToRoom(roomId, response)
    } catch (error) {
      console.error('Mark read error:', error)
    }
  }

  private async handleChatMessage(clientId: string, message: WSMessageClient) {
    const connection = this.clients.get(clientId)
    if (!connection || !message.room_id || (!message.content && !message.file_url)) return

    if (!connection.roomIds.includes(message.room_id)) {
      return
    }

    // Stop typing indicator when message is sent
    this.handleTyping(clientId, message.room_id, false)

    try {
      const duplicate = await isMessageDuplicate(message.message_id)
      
      if (duplicate) {
        const ackResponse: WSMessageServer = {
          type: 'message_ack',
          message_id: message.message_id,
          success: true,
          room_id: message.room_id,
        }
        connection.ws.send(JSON.stringify(ackResponse))
        return
      }

      await markMessageProcessed(message.message_id)

      const messageType = message.file_url ? 'file' : (message.emoji ? 'emoji' : 'text')

      const [result] = await pool.execute(
        'INSERT INTO messages (room_id, user_id, content, message_type, emoji, file_url, file_name, reply_to, message_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          message.room_id,
          connection.userId,
          message.content || '',
          messageType,
          message.emoji || null,
          message.file_url || null,
          message.file_name || null,
          message.reply_to || null,
          message.message_id,
        ]
      )

      const dbMessageId = (result as any).insertId

      // Mark message as read by sender
      await pool.execute(
        'INSERT IGNORE INTO message_reads (message_id, user_id) VALUES (?, ?)',
        [message.message_id, connection.userId]
      )

      // 构建回复引用信息
      let replyMessage: any = null
      if (message.reply_to) {
        const [replyRows] = await pool.execute(`
          SELECT m.content, m.user_id, u.username
          FROM messages m JOIN users u ON m.user_id = u.id
          WHERE m.message_id = ?
        `, [message.reply_to])
        if ((replyRows as any[]).length > 0) {
          const r = (replyRows as any)[0]
          replyMessage = { content: r.content, username: r.username, user_id: Number(r.user_id) }
        }
      }

      const response: WSMessageServer = {
        type: 'new_message',
        id: dbMessageId,
        message_id: message.message_id,
        room_id: message.room_id,
        user_id: connection.userId,
        username: connection.username,
        content: message.content,
        emoji: message.emoji,
        file_url: message.file_url,
        file_name: message.file_name,
        message_type: messageType,
        reply_to: message.reply_to,
        reply_message: replyMessage,
        created_at: new Date().toISOString(),
        read_by: [{ user_id: connection.userId, username: connection.username, read_at: new Date().toISOString() }],
      }

      this.broadcastToRoom(message.room_id, response)

      const ackResponse: WSMessageServer = {
        type: 'message_ack',
        message_id: message.message_id,
        success: true,
        room_id: message.room_id,
      }
      connection.ws.send(JSON.stringify(ackResponse))
      
    } catch (error) {
      console.error('Chat message error:', error)
      try {
        const ackResponse: WSMessageServer = {
          type: 'message_ack',
          message_id: message.message_id,
          success: true,
          room_id: message.room_id,
        }
        connection.ws.send(JSON.stringify(ackResponse))
      } catch (e) {}
    }
  }

  private async handleJoinRoom(clientId: string, roomId: number) {
    const connection = this.clients.get(clientId)
    if (!connection) return

    if (connection.roomIds.includes(roomId)) return

    try {
      await pool.execute(
        'INSERT IGNORE INTO room_users (room_id, user_id) VALUES (?, ?)',
        [roomId, connection.userId]
      )

      await addUserToRoomCache(connection.userId, roomId)

      connection.roomIds.push(roomId)

      if (!this.roomClients.has(roomId)) {
        this.roomClients.set(roomId, new Set())
      }
      this.roomClients.get(roomId)!.add(clientId)

      this.broadcastOnlineUsers()
    } catch (error) {
      console.error('Join room error:', error)
    }
  }

  private handleDisconnect(clientId: string) {
    const connection = this.clients.get(clientId)

    if (connection) {
      // Clear all typing timers for this client
      connection.typingRooms.forEach((roomId) => {
        const timerKey = `${clientId}-${roomId}`
        const timer = this.typingTimers.get(timerKey)
        if (timer) {
          clearTimeout(timer)
          this.typingTimers.delete(timerKey)
        }
        // Broadcast stop typing
        const response: WSMessageServer = {
          type: 'user_stop_typing',
          user_id: connection.userId,
          username: connection.username,
          room_id: roomId,
        }
        this.broadcastToRoom(roomId, response)
      })

      connection.roomIds.forEach((roomId) => {
        this.roomClients.get(roomId)?.delete(clientId)
      })
      this.clients.delete(clientId)
      this.broadcastOnlineUsers()
    }
  }

  private broadcastToRoom(roomId: number, message: WSMessageServer, excludeClientId?: string) {
    const clients = this.roomClients.get(roomId)
    if (!clients) return

    clients.forEach((clientId) => {
      if (excludeClientId && clientId === excludeClientId) return
      const connection = this.clients.get(clientId)
      if (connection && connection.ws.readyState === 1) {
        connection.ws.send(JSON.stringify(message))
      }
    })
  }

  private broadcastOnlineUsers() {
    const onlineUsers = new Set<string>()
    
    this.clients.forEach((connection) => {
      onlineUsers.add(connection.username)
    })

    const response: WSMessageServer = {
      type: 'online_users',
      online_users: Array.from(onlineUsers),
    }

    this.clients.forEach((connection) => {
      if (connection.ws.readyState === 1) {
        connection.ws.send(JSON.stringify(response))
      }
    })
  }

  private generateClientId(): string {
    return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
  }
}
