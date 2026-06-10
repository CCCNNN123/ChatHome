export interface User {
  id: number
  username: string
  token: string
  created_at: string
  role?: 'user' | 'admin'
}

export interface Room {
  id: number
  name: string
  created_by: number
  created_at: string
  last_message?: string
  member_count?: number
}

export interface Message {
  id: number
  message_id: string
  room_id: number
  user_id: number
  username: string
  content: string
  created_at: string
  read_by?: { user_id: number; username: string; read_at: string }[]
}

export interface PendingMessage {
  message_id: string
  room_id: number
  content: string
  status: 'sending' | 'sent' | 'failed'
  retryCount: number
  createdAt: number
}

export interface Message {
  id: number
  message_id: string
  room_id: number
  user_id: number
  username: string
  nickname?: string
  content: string
  message_type?: string
  emoji?: string
  file_url?: string
  file_name?: string
  reply_to?: string
  reply_message?: { content: string; username: string; user_id: number } | null
  created_at: string
  read_by?: { user_id: number; username: string; read_at: string }[]
}

export interface WSMessageClient {
  type: 'join_room' | 'leave_room' | 'chat_message' | 'typing' | 'stop_typing' | 'mark_read'
  message_id: string
  room_id?: number
  content?: string
  emoji?: string
  file_url?: string
  file_name?: string
  reply_to?: string
  username?: string
}

export interface WSMessageServer {
  type: 'user_joined' | 'user_left' | 'new_message' | 'error' | 'message_ack' | 'user_typing' | 'user_stop_typing' | 'message_read' | 'online_users'
  username?: string
  users?: string[]
  id?: number
  message_id?: string
  content?: string
  created_at?: string
  message?: string
  user_id?: number
  room_id?: number
  success?: boolean
  online_users?: string[]
  read_by?: { user_id: number; username: string; read_at: string }[]
  message_type?: string
  emoji?: string
  file_url?: string
  file_name?: string
  reply_to?: string
  reply_message?: { content: string; username: string; user_id: number } | null
  is_typing?: boolean
}