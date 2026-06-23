import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/services/api'
import { chatWS } from '@/services/websocket'
import { useRoomStore } from '@/store/roomStore'
import { useAuthStore } from '@/store/authStore'
import { Sidebar } from '@/components/Sidebar'
import { Plus, Hash, Users, CheckCircle2, XCircle, Search, MessageSquare, Lock, Settings } from 'lucide-react'
import type { Room } from '@/types'

export default function HomePage() {
  const [rooms, setRooms] = useState<Room[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [showJoin, setShowJoin] = useState(false)
  const [roomName, setRoomName] = useState('')
  const [joinId, setJoinId] = useState('')
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)

  // 新增：搜索和用户列表
  const [activeTab, setActiveTab] = useState<'rooms' | 'search' | 'users'>('rooms')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [searchResults, setSearchResults] = useState<Room[]>([])
  const [searching, setSearching] = useState(false)
  const [users, setUsers] = useState<any[]>([])
  const [userSearchKeyword, setUserSearchKeyword] = useState('')
  const [loadingUsers, setLoadingUsers] = useState(false)

  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const setCurrentRoom = useRoomStore((s) => s.setCurrentRoom)
  const getUnreadCount = useRoomStore((s) => s.getUnreadCount)
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const userSearchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 2500)
  }

  useEffect(() => {
    loadRooms()
  }, [])

  // 监听新消息，为不在当前的房间增加未读计数
  const currentRoomId = useRoomStore((s) => s.currentRoomId)
  const incrementUnread = useRoomStore((s) => s.incrementUnread)

  useEffect(() => {
    const handleNewMessage = (msg: any) => {
      if (!msg.room_id) return
      // 只要收到消息且当前不在这个房间，增加未读计数
      if (Number(msg.room_id) !== Number(currentRoomId)) {
        incrementUnread(msg.room_id)
      }
    }
    chatWS.on('new_message', handleNewMessage)
    return () => {
      chatWS.off('new_message', handleNewMessage)
    }
  }, [currentRoomId, incrementUnread])

  // 搜索房间
  useEffect(() => {
    if (activeTab !== 'search') return
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    searchDebounceRef.current = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await api.searchRooms(searchKeyword)
        setSearchResults(res.rooms || [])
      } catch (e) {
        console.error('Search failed:', e)
      } finally {
        setSearching(false)
      }
    }, 400)
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    }
  }, [searchKeyword, activeTab])

  // 搜索用户
  useEffect(() => {
    if (activeTab !== 'users') return
    if (userSearchDebounceRef.current) clearTimeout(userSearchDebounceRef.current)
    userSearchDebounceRef.current = setTimeout(async () => {
      setLoadingUsers(true)
      try {
        const res = await api.getUsers(userSearchKeyword)
        setUsers(res.users || [])
      } catch (e) {
        console.error('Get users failed:', e)
      } finally {
        setLoadingUsers(false)
      }
    }, 400)
    return () => {
      if (userSearchDebounceRef.current) clearTimeout(userSearchDebounceRef.current)
    }
  }, [userSearchKeyword, activeTab])

  const loadRooms = async () => {
    try {
      const res = await api.getRooms()
      setRooms(res.rooms)
    } catch (e) {
      console.error('Failed to load rooms:', e)
    } finally {
      setLoading(false)
    }
  }

  const handleCreate = async () => {
    if (!roomName.trim() || creating) return
    setCreating(true)
    try {
      const res = await api.createRoom(roomName.trim())
      setRooms((prev) => [...prev, res.room])
      setRoomName('')
      setShowCreate(false)
      setCurrentRoom(res.room.id)
      showToast(`聊天室 "${res.room.name}" 创建成功`)
      navigate(`/chat/${res.room.id}`)
    } catch (e: any) {
      showToast(e.message || '创建失败', 'error')
    } finally {
      setCreating(false)
    }
  }

  const handleJoin = async () => {
    const id = parseInt(joinId)
    if (!id || joining) return
    setJoining(true)
    try {
      const res = await api.joinRoom(id)
      if (!rooms.find((r) => r.id === id)) {
        setRooms((prev) => [...prev, res.room])
      }
      setJoinId('')
      setShowJoin(false)
      setCurrentRoom(id)
      showToast(`已加入聊天室 "${res.room.name}"`)
      navigate(`/chat/${id}`)
    } catch (e: any) {
      showToast(e.message || '加入失败', 'error')
    } finally {
      setJoining(false)
    }
  }

  const handleJoinFromSearch = async (room: Room) => {
    try {
      const res = await api.joinRoom(room.id)
      if (!rooms.find((r) => r.id === room.id)) {
        setRooms((prev) => [...prev, res.room])
      }
      showToast(`已加入 "${room.name}"`)
      setCurrentRoom(room.id)
      navigate(`/chat/${room.id}`)
    } catch (e: any) {
      showToast(e.message || '加入失败', 'error')
    }
  }

  const handleCreateDirectRoom = async (targetUser: any) => {
    try {
      const res = await api.createDirectRoom(targetUser.id)
      setCurrentRoom(res.room.id)
      showToast(`已进入与 ${targetUser.username} 的私聊`)
      navigate(`/chat/${res.room.id}`)
    } catch (e: any) {
      showToast(e.message || '创建私聊失败', 'error')
    }
  }

  const enterRoom = (room: Room) => {
    setCurrentRoom(room.id)
    navigate(`/chat/${room.id}`)
  }

  const TabButton = ({
    tab,
    label,
    icon: Icon,
  }: {
    tab: 'rooms' | 'search' | 'users'
    label: string
    icon: any
  }) => (
    <button
      onClick={() => setActiveTab(tab)}
      className={
        'flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-300 ' +
        (activeTab === tab
          ? 'bg-gradient-to-r from-gray-800 to-gray-900 text-white shadow-[0_4px_14px_rgba(0,0,0,0.25)]'
          : 'border border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50')
      }
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  )

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-primary-50 via-accent-50/30 to-purple-50/30">
      <Sidebar />
      <main className="ml-16 flex-1 p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">ChatHome</h1>
          <p className="mt-1 text-sm text-gray-500">欢迎回来，{user?.username}</p>
        </div>

        <div className="mb-5 flex flex-wrap gap-3">
          <button
            onClick={() => setShowCreate(true)}
            className="group flex items-center gap-2 rounded-xl bg-gradient-to-r from-gray-800 to-gray-900 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(0,0,0,0.25)] transition-all duration-300 hover:shadow-[0_6px_20px_rgba(0,0,0,0.35)] hover:-translate-y-0.5"
          >
            <Plus className="h-4 w-4" />
            创建聊天室
          </button>
          <button
            onClick={() => setShowJoin(true)}
            className="flex items-center gap-2 rounded-xl border-2 border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-800 transition-all duration-300 hover:border-gray-400 hover:bg-gray-50 hover:shadow-sm"
          >
            <Hash className="h-4 w-4" />
            加入聊天室
          </button>
        </div>

        <div className="mb-4 flex gap-2">
          <TabButton tab="rooms" label="我的聊天室" icon={Hash} />
          <TabButton tab="search" label="搜索房间" icon={Search} />
          <TabButton tab="users" label="用户列表" icon={Users} />
        </div>

        {showCreate && (
          <div className="mb-4 animate-scale-in rounded-2xl border border-gray-200 bg-white p-5 shadow-soft">
            <div className="flex gap-3">
              <input
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                placeholder="聊天室名称"
                className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 outline-none transition-all duration-300 focus:border-gray-400 focus:bg-white"
                autoFocus
              />
              <button
                onClick={handleCreate}
                disabled={creating || !roomName.trim()}
                className="rounded-xl bg-gradient-to-r from-gray-800 to-gray-900 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(0,0,0,0.2)] transition-all duration-300 hover:shadow-[0_4px_14px_rgba(0,0,0,0.25)] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {creating ? '创建中...' : '创建'}
              </button>
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-xl border border-gray-300 bg-gray-50 px-5 py-2.5 text-sm font-semibold text-gray-700 transition-all duration-300 hover:bg-gray-100"
              >
                取消
              </button>
            </div>
          </div>
        )}

        {showJoin && (
          <div className="mb-4 animate-scale-in rounded-2xl border border-gray-200 bg-white p-5 shadow-soft">
            <div className="flex gap-3">
              <input
                type="number"
                value={joinId}
                onChange={(e) => setJoinId(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
                placeholder="聊天室 ID"
                className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 outline-none transition-all duration-300 focus:border-gray-400 focus:bg-white"
                autoFocus
              />
              <button
                onClick={handleJoin}
                disabled={joining || !joinId.trim()}
                className="rounded-xl bg-gradient-to-r from-gray-800 to-gray-900 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(0,0,0,0.2)] transition-all duration-300 hover:shadow-[0_4px_14px_rgba(0,0,0,0.25)] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {joining ? '加入中...' : '加入'}
              </button>
              <button
                onClick={() => setShowJoin(false)}
                className="rounded-xl border border-gray-300 bg-gray-50 px-5 py-2.5 text-sm font-semibold text-gray-700 transition-all duration-300 hover:bg-gray-100"
              >
                取消
              </button>
            </div>
          </div>
        )}

        {/* 我的聊天室 Tab */}
        {activeTab === 'rooms' && (
          <>
            {loading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 animate-pulse rounded-2xl bg-gray-100" />
                ))}
              </div>
            ) : rooms.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50">
                  <Users className="h-10 w-10 text-gray-400" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900">暂无聊天室</h3>
                <p className="mt-2 text-sm text-gray-500">创建一个新聊天室或加入已有的聊天室</p>
                <button
                  onClick={() => setShowCreate(true)}
                  className="mt-4 rounded-xl bg-gradient-to-r from-gray-800 to-gray-900 px-6 py-3 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(0,0,0,0.25)] transition-all duration-300 hover:shadow-[0_6px_20px_rgba(0,0,0,0.35)]"
                >
                  创建聊天室
                </button>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {rooms.map((room, index) => {
                  const isPrivate = (room as any).is_private === 1 || (room as any).is_private === true
                  const memberCount = (room as any).member_count
                  const lastMessage = (room as any).last_message
                  const unreadCount = getUnreadCount(room.id)
                  return (
                    <div
                      key={room.id}
                      className="group relative overflow-hidden rounded-2xl border border-gray-200 bg-white p-5 transition-all duration-300 hover:border-gray-300 hover:shadow-medium hover:-translate-y-1"
                      style={{ animationDelay: `${index * 50}ms` }}
                    >
                      {/* 未读消息红点 */}
                      {unreadCount > 0 && (
                        <div className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white shadow-lg">
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </div>
                      )}
                      {/* 详情按钮（右上角） */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          navigate(`/rooms/${room.id}`)
                        }}
                        className="absolute top-2 right-2 rounded-lg p-1.5 text-gray-400 opacity-0 transition-all hover:bg-gray-100 hover:text-gray-700 group-hover:opacity-100"
                        title="房间详情"
                      >
                        <Settings className="h-3.5 w-3.5" />
                      </button>
                      <div
                        onClick={() => enterRoom(room)}
                        className="cursor-pointer"
                      >
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div
                            className={
                              'flex h-10 w-10 items-center justify-center rounded-xl shadow-[0_4px_10px_rgba(0,0,0,0.2)] ' +
                              (isPrivate
                                ? 'bg-gradient-to-br from-primary-500 to-primary-600'
                                : 'bg-gradient-to-br from-gray-700 to-gray-800')
                            }
                          >
                            {isPrivate ? (
                              <MessageSquare className="h-5 w-5 text-white" />
                            ) : (
                              <Hash className="h-5 w-5 text-white" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="truncate text-sm font-semibold text-gray-900 group-hover:text-gray-700 transition-colors">
                              {room.name}
                            </h3>
                            <p className="mt-0.5 text-xs text-gray-500">ID: {room.id}</p>
                            {memberCount !== undefined && (
                              <p className="mt-0.5 text-xs text-gray-400">{memberCount} 人</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {isPrivate && <Lock className="h-3.5 w-3.5 text-gray-400" />}
                          <div className="flex h-5 w-5 items-center justify-center rounded-full bg-green-100">
                            <span className="h-2 w-2 rounded-full bg-green-500" />
                          </div>
                        </div>
                      </div>
                      {lastMessage && (
                        <div className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500 truncate">
                          {lastMessage}
                        </div>
                      )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}

        {/* 搜索房间 Tab */}
        {activeTab === 'search' && (
          <div>
            <div className="mb-4 flex items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-soft">
              <Search className="h-4 w-4 text-gray-400 flex-shrink-0" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="搜索公共聊天室..."
                className="flex-1 bg-transparent text-sm text-gray-900 placeholder-gray-400 outline-none"
              />
            </div>
            {searching ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-gray-100" />
                ))}
              </div>
            ) : searchResults.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <Search className="h-10 w-10 text-gray-300 mb-3" />
                <p className="text-sm text-gray-500">
                  {searchKeyword.trim() ? '未找到匹配的聊天室' : '输入关键词搜索公共聊天室'}
                </p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {searchResults.map((room) => {
                  const isMember = (room as any).is_member === 1 || (room as any).is_member === true
                  const memberCount = (room as any).member_count
                  return (
                    <div
                      key={room.id}
                      className="rounded-2xl border border-gray-200 bg-white p-4 transition-all duration-300 hover:border-gray-300 hover:shadow-soft"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-gray-700 to-gray-800 flex-shrink-0">
                            <Hash className="h-4 w-4 text-white" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-semibold text-gray-900">{room.name}</h3>
                            <p className="text-xs text-gray-500">ID: {room.id}</p>
                            {memberCount !== undefined && (
                              <p className="text-xs text-gray-400">{memberCount} 人</p>
                            )}
                          </div>
                        </div>
                        {isMember ? (
                          <button
                            onClick={() => enterRoom(room)}
                            className="flex-shrink-0 rounded-lg bg-green-100 px-3 py-1.5 text-xs font-semibold text-green-700 hover:bg-green-200 transition-colors"
                          >
                            进入
                          </button>
                        ) : (
                          <button
                            onClick={() => handleJoinFromSearch(room)}
                            className="flex-shrink-0 rounded-lg bg-gradient-to-r from-gray-800 to-gray-900 px-3 py-1.5 text-xs font-semibold text-white hover:shadow-sm transition-all"
                          >
                            加入
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* 用户列表 Tab */}
        {activeTab === 'users' && (
          <div>
            <div className="mb-4 flex items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-soft">
              <Users className="h-4 w-4 text-gray-400 flex-shrink-0" />
              <input
                type="text"
                value={userSearchKeyword}
                onChange={(e) => setUserSearchKeyword(e.target.value)}
                placeholder="搜索用户..."
                className="flex-1 bg-transparent text-sm text-gray-900 placeholder-gray-400 outline-none"
              />
            </div>
            {loadingUsers ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-xl bg-gray-100" />
                ))}
              </div>
            ) : users.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <Users className="h-10 w-10 text-gray-300 mb-3" />
                <p className="text-sm text-gray-500">未找到用户</p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {users.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 transition-all duration-300 hover:border-gray-300 hover:shadow-soft"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary-400 to-primary-500 text-sm font-semibold text-white flex-shrink-0">
                      {u.username?.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold text-gray-900">{u.username}</h3>
                      {u.nickname && <p className="text-xs text-gray-500">{u.nickname}</p>}
                    </div>
                    <button
                      onClick={() => handleCreateDirectRoom(u)}
                      className="flex-shrink-0 rounded-lg bg-gradient-to-r from-gray-800 to-gray-900 px-3 py-1.5 text-xs font-semibold text-white hover:shadow-sm transition-all"
                    >
                      私聊
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {toast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 animate-scale-in">
          <div
            className={
              'flex items-center gap-2 rounded-xl px-5 py-3 shadow-lg backdrop-blur-xl ' +
              (toast.type === 'success'
                ? 'bg-white/90 border border-gray-200'
                : 'bg-red-50/90 border border-red-200')
            }
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-green-500" />
            ) : (
              <XCircle className="h-4 w-4 text-red-500" />
            )}
            <span
              className={
                'text-sm font-medium ' +
                (toast.type === 'success' ? 'text-gray-800' : 'text-red-700')
              }
            >
              {toast.message}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
