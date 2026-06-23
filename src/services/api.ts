const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api'

function getToken(): string | null {
  const stored = localStorage.getItem('chathome_user')
  if (stored) {
    try {
      const parsed = JSON.parse(stored)
      return parsed.token || null
    } catch {
      return null
    }
  }
  return null
}

function clearAuth(): void {
  localStorage.removeItem('chathome_user')
  // 只有在浏览器环境才重定向，避免 SSR 问题
  if (typeof window !== 'undefined') {
    const currentPath = window.location.pathname
    if (currentPath !== '/login') {
      window.location.href = '/login?expired=true'
    }
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = {
    ...((options.headers as Record<string, string>) || {}),
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  })

  // 401/403 表示认证失败，清除本地 token 并跳转到登录页
  if (res.status === 401 || res.status === 403) {
    clearAuth()
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Request failed' }))
    throw new Error(err.detail || 'Request failed')
  }

  return res.json()
}

import type { User, Room, Message, Document } from '@/types'

interface AuthResponse {
  user: User
  token: string
}

export const api = {
  register: (username: string, password: string) =>
    request<AuthResponse>('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),

  login: (username: string, password: string) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),

  getMe: () => request<{ user: User }>('/auth/me'),

  getRooms: () => request<{ rooms: Room[] }>('/rooms'),

  createRoom: (name: string) =>
    request<{ room: Room }>('/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }),

  joinRoom: (room_id: number) =>
    request<{ room: Room }>('/rooms/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room_id }),
    }),

  getMessages: (roomId: number) =>
    request<{ messages: Message[] }>(`/rooms/${roomId}/messages`),

  // 搜索公共房间
  searchRooms: (q: string) =>
    request<{ rooms: Room[] }>(`/rooms/search?q=${encodeURIComponent(q)}`),

  // 获取用户列表（用于私聊）
  getUsers: (q: string = '') =>
    request<{ users: User[] }>(`/rooms/users?q=${encodeURIComponent(q)}`),

  // 创建或获取私聊
  createDirectRoom: (user_id: number) =>
    request<{ room: Room; is_new: boolean }>('/rooms/direct', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id }),
    }),

  // 上传文件到房间
  async uploadRoomFile(roomId: number, file: File): Promise<{ file_url: string; file_name: string; file_size: number }> {
    const token = getToken()
    const formData = new FormData()
    formData.append('file', file)
    const res = await fetch(`${API_BASE}/rooms/${roomId}/upload`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Upload failed' }))
      throw new Error(err.detail || 'Upload failed')
    }
    return res.json()
  },

  getKnowledgeDocs: () =>
    request<{ documents: Document[] }>('/knowledge/documents'),

  deleteKnowledgeDoc: (id: number) =>
    request<{ success: boolean }>(`/knowledge/${id}`, { method: 'DELETE' }),

  async uploadKnowledgeDoc(file: File): Promise<Document> {
    const token = getToken()
    const formData = new FormData()
    formData.append('file', file)
    const res = await fetch(`${API_BASE}/knowledge/upload`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Upload failed' }))
      throw new Error(err.detail || 'Upload failed')
    }
    const data = await res.json()
    return data.document
  },

  async aiChat(message: string, knowledgeIds: number[]): Promise<ReadableStreamDefaultReader<Uint8Array>> {
    const token = getToken()
    const res = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ message, knowledge_ids: knowledgeIds }),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'AI chat failed' }))
      throw new Error(err.detail || 'AI chat failed')
    }
    return res.body!.getReader()
  },

  async uploadAvatar(file: File): Promise<{ avatar: string }> {
    const token = getToken()
    const formData = new FormData()
    formData.append('avatar', file)
    const res = await fetch(`${API_BASE}/auth/avatar`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Upload failed' }))
      throw new Error(err.detail || 'Upload failed')
    }
    return res.json()
  },

  updateProfile: (nickname: string, signature?: string, bio?: string) =>
    request<{ user: User }>('/auth/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname, signature, bio }),
    }),

  // 获取指定用户详情
  getUser: (userId: number) =>
    request<{ user: User; friendship: any }>(`/auth/user/${userId}`),

  // 好友列表
  getFriends: () =>
    request<{ friends: User[] }>('/auth/friends'),

  // 收到的好友申请
  getFriendRequests: () =>
    request<{ requests: any[] }>('/auth/friend-requests'),

  // 发送好友申请
  sendFriendRequest: (friend_id: number, message?: string) =>
    request<{ success: boolean; status: string }>('/auth/friend-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ friend_id, message }),
    }),

  // 接受/拒绝好友申请
  respondFriendRequest: (requestId: number, accept: boolean) =>
    request<{ success: boolean; status: string }>(`/auth/friend-request/${requestId}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accept }),
    }),

  // 删除好友
  deleteFriend: (friendId: number) =>
    request<{ success: boolean }>(`/auth/friends/${friendId}`, {
      method: 'DELETE',
    }),

  // 房间详情
  getRoom: (roomId: number) =>
    request<{ room: Room; my_role: string; is_owner: boolean }>(`/rooms/${roomId}`),

  // 更新房间
  updateRoom: (roomId: number, name?: string, description?: string) =>
    request<{ room: Room }>(`/rooms/${roomId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description }),
    }),

  // 房间成员
  getRoomMembers: (roomId: number) =>
    request<{ members: any[] }>(`/rooms/${roomId}/members`),

  // 踢出成员
  kickMember: (roomId: number, user_id: number) =>
    request<{ success: boolean }>(`/rooms/${roomId}/kick`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id }),
    }),

  // 设置角色
  setMemberRole: (roomId: number, user_id: number, role: string) =>
    request<{ success: boolean }>(`/rooms/${roomId}/role`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id, role }),
    }),

  // 退出房间
  leaveRoom: (roomId: number) =>
    request<{ success: boolean }>(`/rooms/${roomId}/leave`, {
      method: 'POST',
    }),

  // 撤回消息
  recallMessage: (messageId: string) =>
    request<{ success: boolean }>(`/rooms/messages/${messageId}`, {
      method: 'DELETE',
    }),

  // 搜索消息
  searchMessages: (roomId: number, q: string) =>
    request<{ messages: Message[] }>(`/rooms/${roomId}/search?q=${encodeURIComponent(q)}`),

  // 历史消息分页
  getMessageHistory: (roomId: number, before_id?: string, limit?: number) => {
    let url = `/rooms/${roomId}/history?`
    if (before_id) url += `before_id=${encodeURIComponent(before_id)}&`
    if (limit) url += `limit=${limit}`
    return request<{ messages: Message[]; has_more: boolean }>(url)
  },

  // ========== 树洞 ==========
  // 获取树洞数据
  getTreeHole: () =>
    request<{ keywords: string[]; answers: any; updated_at: string }>('/treehole'),

  // 保存树洞数据
  saveTreeHole: (keywords: string[], answers?: any) =>
    request<{ success: boolean; keywords: string[]; wordCount: number }>('/treehole', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keywords, answers }),
    }),

  // 删除树洞数据
  deleteTreeHole: () =>
    request<{ success: boolean }>('/treehole', { method: 'DELETE' }),

  // 寻找匹配基友
  findMatches: (minSimilarity?: number) => {
    const url = minSimilarity ? `/treehole/match?min=${minSimilarity}` : '/treehole/match'
    return request<{ matches: any[]; total: number; yourKeywords: string[] }>(url)
  },

  // 获取匹配推送列表
  getMatchRecommendations: () =>
    request<{ recommendations: any[] }>('/treehole/recommendations'),

  // 处理匹配推送
  processRecommendation: (id: number, action: string) =>
    request<{ success: boolean; action: string; friend_added?: boolean }>(
      `/treehole/recommendations/${id}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      }
    ),

  // ========== 个人主页 ==========
  // 获取个人主页信息
  getUserProfile: (userId: number) =>
    request<{ user: User; profile: any }>(`/profile/${userId}`),

  // 更新个人主页
  updateUserProfile: (data: any) =>
    request<{ success: boolean }>('/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),

  // 上传封面
  uploadProfileCover: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return request<{ cover_url: string }>('/profile/cover', {
      method: 'POST',
      body: formData,
    })
  },

  // 上传自由编辑区文件
  uploadProfileFile: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return request<{ file_url: string; file_name: string; file_type: string; file_size: number }>('/profile/upload', {
      method: 'POST',
      body: formData,
    })
  },

  // 更新用户表字段（bio、interests等）
  updateUserTableProfile: (data: any) =>
    request<{ success: boolean }>('/profile/user', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),

  // 狼人杀游戏 API
  createGame: () =>
    request<{ game_id: number; role: string }>('/games/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    }),

  getGame: (gameId: number) =>
    request<{ game: any; players: any[]; my_role: string }>(`/games/${gameId}`),

  gameAction: (gameId: number, actionType: string, targetUserId?: number) =>
    request<{ success: boolean; target_role?: string }>(`/games/${gameId}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action_type: actionType, target_user_id: targetUserId }),
    }),

  changePhase: (gameId: number, phase: string) =>
    request<{ success: boolean }>(`/games/${gameId}/phase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phase }),
    }),

  endGame: (gameId: number, winner: string) =>
    request<{ success: boolean }>(`/games/${gameId}/end`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ winner }),
    }),

  getCurrentGame: () =>
    request<{ game: any }>('/games/current'),

  // 朋友圈 API
  getFeeds: () =>
    request<any[]>('/feeds'),

  getFeed: (feedId: number) =>
    request<any>(`/feeds/${feedId}`),

  createFeed: (data: { content?: string; images?: string[]; video_url?: string; location?: string }) =>
    request<{ feed_id: number }>('/feeds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),

  uploadFeedImage: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return fetch(`${BASE_URL}/feeds/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      body: formData,
    }).then(res => res.json())
  },

  deleteFeed: (feedId: number) =>
    request<{ success: boolean }>(`/feeds/${feedId}`, { method: 'DELETE' }),

  likeFeed: (feedId: number) =>
    request<{ success: boolean; liked: boolean }>(`/feeds/${feedId}/like`, { method: 'POST' }),

  addComment: (feedId: number, content: string) =>
    request<any>(`/feeds/${feedId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    }),

  deleteComment: (feedId: number, commentId: number) =>
    request<{ success: boolean }>(`/feeds/${feedId}/comments/${commentId}`, { method: 'DELETE' }),

  exportChatHistory: (roomId: number) =>
    request<{ messages: Message[] }>(`/rooms/${roomId}/messages`),

  // Admin APIs
  getAdminUsers: () =>
    request<{ users: any[] }>('/admin/users'),

  updateUserRole: (userId: number, role: string) =>
    request<{ user: User }>(`/admin/users/${userId}/role`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    }),

  deleteUser: (userId: number) =>
    request<{ success: boolean }>(`/admin/users/${userId}`, { method: 'DELETE' }),

  getAdminStats: () =>
    request<{ stats: { users: number; rooms: number; messages: number; documents: number } }>('/admin/stats'),
}
