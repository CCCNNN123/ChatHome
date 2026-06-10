export interface User {
  id: number
  username: string
  password: string
  nickname?: string
  avatar?: string
  created_at: string
  updated_at: string
}

export interface Room {
  id: number
  name: string
  description?: string
  created_at: string
  updated_at: string
}

export interface Message {
  id: number
  message_id: string
  room_id: number
  user_id: number
  username: string
  content: string
  message_type?: string
  emoji?: string
  created_at: string
}

export interface Document {
  id: number
  filename: string
  file_path: string
  chunk_count: number
  created_at: string
}

export interface AuthResponse {
  user: User
  token: string
}

export interface WSMessageServer {
  type: string
  id?: number
  message_id?: string
  room_id?: number
  user_id?: number
  username?: string
  content?: string
  emoji?: string
  file_url?: string
  file_name?: string
  message_type?: string
  reply_to?: string
  reply_message?: { content: string; username: string; user_id: number } | null
  created_at?: string
  online_users?: string[]
  success?: boolean
  read_by?: { user_id: number; username: string; read_at: string }[]
  is_typing?: boolean
}

export interface WSMessageClient {
  type: string
  message_id: string
  room_id?: number
  content?: string
  emoji?: string
  file_url?: string
  file_name?: string
  reply_to?: string
  is_typing?: boolean
}
