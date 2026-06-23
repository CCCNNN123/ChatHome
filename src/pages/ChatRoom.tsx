import { useEffect, useState, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '@/services/api'
import { chatWS } from '@/services/websocket'
import { useAuthStore } from '@/store/authStore'
import { useRoomStore } from '@/store/roomStore'
import { useChatWebSocket } from '@/hooks/useChatWebSocket'
import { useReliableMessage } from '@/hooks/useReliableMessage'
import { Sidebar } from '@/components/Sidebar'
import { ChatMessage } from '@/components/ChatMessage'
import { MessageInput } from '@/components/MessageInput'
import { ArrowLeft, Users, Clock, CheckCircle, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Message, WSMessageServer, PendingMessage } from '@/types'
import { v4 as uuidv4 } from 'uuid'

export default function ChatRoomPage() {
  const { roomId } = useParams<{ roomId: string }>()
  const roomIdNum = roomId ? parseInt(roomId) : null
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const onlineUsers = useRoomStore((s) => s.onlineUsers)
  const [messages, setMessages] = useState<Message[]>([])
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [typingUsers, setTypingUsers] = useState<Map<number, { username: string; timestamp: number }>>(new Map())
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { sendMessage, pendingMessages } = useReliableMessage(roomIdNum)
  const incrementUnread = useRoomStore((s) => s.incrementUnread)
  const currentRoomId = useRoomStore((s) => s.currentRoomId)

  useChatWebSocket(roomIdNum)

  useEffect(() => {
    if (!roomIdNum) return
    loadMessages()
  }, [roomIdNum])

  useEffect(() => {
    if (!roomIdNum || !user) return

    const handleNewMessage = (msg: WSMessageServer) => {
      if (msg.room_id !== roomIdNum) return
      
      // 如果当前不在这个房间，增加未读计数
      if (currentRoomId !== roomIdNum) {
        incrementUnread(roomIdNum!)
      }

      const newMsg: Message = {
        id: msg.id || Date.now(),
        message_id: msg.message_id || '',
        room_id: msg.room_id || roomIdNum,
        user_id: msg.user_id || 0,
        username: msg.username || '未知',
        content: msg.content || '',
        file_url: msg.file_url,
        file_name: msg.file_name,
        message_type: msg.message_type,
        reply_to: msg.reply_to,
        reply_message: msg.reply_message,
        created_at: msg.created_at || new Date().toISOString(),
        read_by: msg.read_by,
      }
      setMessages((prev) => {
        const existingIndex = prev.findIndex((m) => m.message_id === msg.message_id)
        if (existingIndex >= 0) {
          const updated = [...prev]
          updated[existingIndex] = { ...updated[existingIndex], ...newMsg }
          return updated
        }
        return [...prev, newMsg]
      })
    }

    const handleTyping = (msg: WSMessageServer) => {
      if (msg.room_id !== roomIdNum || msg.user_id === user.id) return
      setTypingUsers((prev) => {
        const newMap = new Map(prev)
        newMap.set(msg.user_id!, { username: msg.username!, timestamp: Date.now() })
        return newMap
      })
    }

    const handleStopTyping = (msg: WSMessageServer) => {
      if (msg.room_id !== roomIdNum) return
      setTypingUsers((prev) => {
        const newMap = new Map(prev)
        newMap.delete(msg.user_id!)
        return newMap
      })
    }

    const handleMessageRead = (msg: WSMessageServer) => {
      if (msg.room_id !== roomIdNum) return
      setMessages((prev) =>
        prev.map((m) =>
          m.message_id === msg.message_id
            ? {
                ...m,
                read_by: [...(m.read_by || []), ...(msg.read_by || [])].filter(
                  (v, i, a) => a.findIndex((t) => t.user_id === v.user_id) === i
                ),
              }
            : m
        )
      )
    }

    const handleOnlineUsers = (msg: WSMessageServer) => {
      if (msg.online_users) {
        useRoomStore.getState().setOnlineUsers(msg.online_users)
      }
    }

    chatWS.on('new_message', handleNewMessage)
    chatWS.on('user_typing', handleTyping)
    chatWS.on('user_stop_typing', handleStopTyping)
    chatWS.on('message_read', handleMessageRead)
    chatWS.on('online_users', handleOnlineUsers)

    return () => {
      chatWS.off('new_message', handleNewMessage)
      chatWS.off('user_typing', handleTyping)
      chatWS.off('user_stop_typing', handleStopTyping)
      chatWS.off('message_read', handleMessageRead)
      chatWS.off('online_users', handleOnlineUsers)
    }
  }, [roomIdNum, user])

  // 清理过期正在输入
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now()
      setTypingUsers((prev) => {
        const newMap = new Map(prev)
        let changed = false
        newMap.forEach((value, key) => {
          if (now - value.timestamp > 5000) {
            newMap.delete(key)
            changed = true
          }
        })
        return changed ? newMap : prev
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, pendingMessages])

  const loadMessages = async () => {
    try {
      const res = await api.getMessages(roomIdNum!)
      setMessages(res.messages)
    } catch (e) {
      console.error('Failed to load messages:', e)
    } finally {
      setLoading(false)
    }
  }

  const handleSend = useCallback(() => {
    if (!inputValue.trim() || !roomIdNum) return
    sendMessage(inputValue.trim(), replyTo?.message_id)
    setInputValue('')
    setReplyTo(null)
    chatWS.send({ type: 'stop_typing', message_id: '', room_id: roomIdNum })
  }, [inputValue, roomIdNum, sendMessage, replyTo])

  const handleFileSend = useCallback(
    async (file: File) => {
      if (!roomIdNum) return
      setUploading(true)
      try {
        const result = await api.uploadRoomFile(roomIdNum, file)
        // 以文件消息形式发送到聊天室
        const messageId = uuidv4()
        chatWS.send({
          type: 'chat_message',
          message_id: messageId,
          room_id: roomIdNum,
          content: '',
          file_url: result.file_url,
          file_name: result.file_name,
          reply_to: replyTo?.message_id,
        })
        setReplyTo(null)
      } catch (e) {
        console.error('File upload failed:', e)
      } finally {
        setUploading(false)
      }
    },
    [roomIdNum, replyTo]
  )

  const handleTyping = useCallback(() => {
    if (!roomIdNum) return
    chatWS.send({ type: 'typing', message_id: '', room_id: roomIdNum })

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current)
    }
    typingTimeoutRef.current = setTimeout(() => {
      chatWS.send({ type: 'stop_typing', message_id: '', room_id: roomIdNum })
    }, 3000)
  }, [roomIdNum])

  const handleReply = useCallback((msg: Message) => {
    setReplyTo(msg)
  }, [])

  // 撤回消息
  const handleRecall = useCallback(async (msg: Message) => {
    if (Number(msg.user_id) !== Number(user?.id)) return
    if (!confirm('确定撤回这条消息吗？')) return
    try {
      await api.recallMessage(msg.message_id)
      // 立即更新本地消息
      setMessages((prev) =>
        prev.map((m) =>
          m.message_id === msg.message_id
            ? { ...m, content: '(此消息已撤回)', message_type: 'recalled' }
            : m
        )
      )
    } catch (e) {
      console.error('Recall failed:', e)
    }
  }, [user])

  const getPendingMessagesForRoom = (): PendingMessage[] => {
    const result: PendingMessage[] = []
    pendingMessages.forEach((msg) => {
      if (msg.room_id === roomIdNum) {
        result.push(msg)
      }
    })
    return result.sort((a, b) => a.createdAt - b.createdAt)
  }

  const renderMessageStatus = (status: PendingMessage['status']) => {
    switch (status) {
      case 'sending':
        return <Clock className="h-3 w-3 text-gray-400 animate-spin" />
      case 'sent':
        return <CheckCircle className="h-3 w-3 text-green-500" />
      case 'failed':
        return <XCircle className="h-3 w-3 text-red-500" />
      default:
        return null
    }
  }

  const typingUsersList = Array.from(typingUsers.values())
  const typingText =
    typingUsersList.length > 0
      ? typingUsersList.map((t) => t.username).join(', ') + ' 正在输入...'
      : ''

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-primary-50 via-accent-50/20 to-purple-50/20">
      <Sidebar />
      <main className="ml-16 flex flex-1 flex-col">
        <div className="flex items-center gap-4 border-b border-surface-200/50 bg-white/60 backdrop-blur-xl px-6 py-4">
          <button
            onClick={() => navigate('/')}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-gray-500 transition-all duration-300 hover:bg-surface-100 hover:text-gray-700"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h2 className="text-lg font-semibold text-gray-900">聊天室 #{roomId}</h2>
          </div>
          <div className="ml-auto flex items-center gap-2 rounded-xl bg-surface-50 px-3 py-1.5">
            <Users className="h-4 w-4 text-primary-500" />
            <span className="text-xs font-medium text-gray-600">{onlineUsers.length} 在线</span>
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden">
          <div className="flex flex-1 flex-col">
            {loading ? (
              <div className="flex-1 space-y-4 p-6">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex gap-3 animate-pulse">
                    <div className="h-9 w-9 rounded-xl bg-surface-100" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-24 rounded-lg bg-surface-100" />
                      <div className="h-9 w-3/4 rounded-2xl bg-surface-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6">
                {messages.map((msg) => {
                  const pending = pendingMessages.get(msg.message_id)
                  const isOwnMessage = Number(msg.user_id) === Number(user?.id)
                  return (
                    <ChatMessage
                    key={msg.id}
                    message={msg}
                    isOwn={isOwnMessage}
                    onReply={handleReply}
                    onRecall={isOwnMessage ? () => handleRecall(msg) : undefined}
                  >
                      {pending && isOwnMessage && <div className="ml-2">{renderMessageStatus(pending.status)}</div>}
                      {msg.read_by && msg.read_by.length > 1 && (
                        <span className="ml-2 text-xs text-gray-400">{msg.read_by.length} 人已读</span>
                      )}
                    </ChatMessage>
                  )
                })}
                {getPendingMessagesForRoom().map((pending) => {
                  const existsInMessages = messages.some((m) => m.message_id === pending.message_id)
                  if (existsInMessages) return null
                  return (
                    <div key={pending.message_id} className="flex justify-end mb-4">
                      <div className="flex items-end gap-2">
                        <div className="max-w-md rounded-2xl bg-gradient-to-r from-gray-800 to-gray-900 px-4 py-3 text-white">
                          <p className="text-sm">{pending.content}</p>
                        </div>
                        {renderMessageStatus(pending.status)}
                      </div>
                    </div>
                  )
                })}
                {typingText && (
                  <div className="flex items-center gap-2 text-sm text-gray-500 animate-pulse">
                    <span>{typingText}</span>
                    <span className="flex gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="h-1.5 w-1.5 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="h-1.5 w-1.5 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                    </span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
            <MessageInput
              value={inputValue}
              onChange={setInputValue}
              onSend={handleSend}
              onFileSend={handleFileSend}
              onTyping={handleTyping}
              disabled={uploading}
              replyTo={replyTo}
              onClearReply={() => setReplyTo(null)}
              placeholder="输入消息，Enter 发送..."
            />
          </div>

          <aside className="hidden w-60 border-l border-surface-200 bg-white/80 backdrop-blur-xl p-4 lg:block">
            <div className="flex items-center gap-2 mb-4">
              <Users className="h-4 w-4 text-primary-500" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">在线用户</h3>
            </div>
            <div className="space-y-2">
              {onlineUsers.map((u) => (
                <div
                  key={u}
                  className={cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all duration-300',
                    u === user?.username ? 'bg-primary-50' : 'hover:bg-surface-100'
                  )}
                >
                  <div
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-lg text-xs font-semibold',
                      u === user?.username
                        ? 'bg-gradient-to-br from-primary-500 to-primary-600 text-white'
                        : 'bg-surface-200 text-gray-600'
                    )}
                  >
                    {u.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{u}</p>
                    {u === user?.username && <p className="text-xs text-primary-500">你</p>}
                  </div>
                  <span className="h-2 w-2 rounded-full bg-green-500" />
                </div>
              ))}
              {onlineUsers.length === 0 && (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Users className="h-8 w-8 text-gray-300 mb-2" />
                  <p className="text-xs text-gray-400">暂无在线用户</p>
                </div>
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  )
}
