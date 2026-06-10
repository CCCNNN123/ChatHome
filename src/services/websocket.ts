import type { WSMessageClient, WSMessageServer } from '@/types'

const WS_URL = `${import.meta.env.VITE_WS_URL || 'ws://localhost:8000'}/ws`

type MessageHandler = (msg: WSMessageServer) => void

class ChatWebSocket {
  private ws: WebSocket | null = null
  private handlers: Map<string, Set<MessageHandler>> = new Map()
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private url: string
  private currentToken: string | null = null

  constructor(url: string = WS_URL) {
    this.url = url
  }

  connect(token: string) {
    // 如果 token 没变且连接已打开，不重新连接
    if (this.ws?.readyState === WebSocket.OPEN && this.currentToken === token) return

    // 如果 token 变了，先断开旧连接
    if (this.ws) {
      this.disconnect()
    }

    this.currentToken = token
    this.ws = new WebSocket(`${this.url}?token=${token}`)

    this.ws.onopen = () => {
      console.log('WebSocket connected with token:', token.substring(0, 20) + '...')
    }

    this.ws.onmessage = (event) => {
      try {
        const msg: WSMessageServer = JSON.parse(event.data)
        const typeHandlers = this.handlers.get(msg.type)
        if (typeHandlers) {
          typeHandlers.forEach((h) => h(msg))
        }
      } catch (e) {
        console.error('WS parse error:', e)
      }
    }

    this.ws.onclose = () => {
      console.log('WebSocket disconnected')
      if (this.currentToken) {
        this.reconnectTimer = setTimeout(() => this.connect(this.currentToken!), 3000)
      }
    }

    this.ws.onerror = (err) => {
      console.error('WebSocket error:', err)
    }
  }

  send(msg: WSMessageClient) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg))
    }
  }

  on(type: string, handler: MessageHandler) {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, new Set())
    }
    this.handlers.get(type)!.add(handler)
  }

  off(type: string, handler: MessageHandler) {
    this.handlers.get(type)?.delete(handler)
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (this.ws) {
      this.ws.close()
      this.ws = null
    }
    this.currentToken = null
  }
}

export const chatWS = new ChatWebSocket()