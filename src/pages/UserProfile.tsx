import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '@/services/api'
import { useAuthStore } from '@/store/authStore'
import { ArrowLeft, UserPlus, UserX, MessageSquare, Send, Check } from 'lucide-react'

export default function UserProfilePage() {
  const { userId } = useParams<{ userId: string }>()
  const navigate = useNavigate()
  const me = useAuthStore((s) => s.user)
  const [user, setUser] = useState<any>(null)
  const [friendship, setFriendship] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [showMessage, setShowMessage] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  const id = parseInt(userId || '0')

  useEffect(() => {
    if (!id) return
    loadUser()
  }, [id])

  const loadUser = async () => {
    try {
      setLoading(true)
      const res = await api.getUser(id)
      setUser(res.user)
      setFriendship(res.friendship)
    } catch (e) {
      console.error('Load user error:', e)
    } finally {
      setLoading(false)
    }
  }

  const handleSendRequest = async () => {
    if (actionLoading) return
    setActionLoading(true)
    try {
      await api.sendFriendRequest(id, message)
      setFriendship({ status: 'pending' })
      setMessage('')
      setShowMessage(false)
    } catch (e: any) {
      alert(e.message)
    } finally {
      setActionLoading(false)
    }
  }

  const handleAccept = async (accept: boolean) => {
    if (actionLoading) return
    setActionLoading(true)
    try {
      await api.respondFriendRequest(id, accept)
      setFriendship({ status: accept ? 'accepted' : 'rejected' })
    } catch (e: any) {
      alert(e.message)
    } finally {
      setActionLoading(false)
    }
  }

  const handleDeleteFriend = async () => {
    if (actionLoading) return
    if (!confirm('确定要删除该好友吗？')) return
    setActionLoading(true)
    try {
      await api.deleteFriend(id)
      setFriendship(null)
    } catch (e: any) {
      alert(e.message)
    } finally {
      setActionLoading(false)
    }
  }

  const handleStartChat = async () => {
    try {
      const res = await api.createDirectRoom(id)
      navigate(`/chat/${res.room.id}`)
    } catch (e: any) {
      alert(e.message)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-50 via-accent-50/20 to-purple-50/20 flex items-center justify-center">
        <div className="text-gray-500">加载中...</div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-50 via-accent-50/20 to-purple-50/20 flex items-center justify-center">
        <div className="text-gray-500">用户不存在</div>
      </div>
    )
  }

  const isMe = me?.id === user.id
  const API_BASE = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:8000'
  const avatarUrl = user.avatar?.startsWith('http') ? user.avatar : user.avatar ? `${API_BASE}${user.avatar}` : null

  const getStatusText = () => {
    if (!friendship) return null
    switch (friendship.status) {
      case 'accepted': return '✓ 已是好友'
      case 'pending': return '等待对方接受'
      case 'rejected': return '申请已被拒绝'
      default: return null
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-accent-50/20 to-purple-50/20 p-6">
      <div className="max-w-2xl mx-auto">
        <button
          onClick={() => navigate(-1)}
          className="mb-4 flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          返回
        </button>

        <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
          {/* 头像和基本信息 */}
          <div className="flex flex-col items-center text-center">
            <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-2xl overflow-hidden bg-gradient-to-br from-primary-500 to-primary-600 text-4xl font-bold text-white shadow-lg">
              {avatarUrl ? (
                <img src={avatarUrl} alt={user.nickname || user.username} className="h-full w-full object-cover" />
              ) : (
                <span>{(user.nickname || user.username).charAt(0).toUpperCase()}</span>
              )}
            </div>

            <h1 className="text-2xl font-bold text-gray-900">
              {user.nickname || user.username}
            </h1>
            <p className="mt-1 text-sm text-gray-500">@{user.username}</p>

            {/* 在线状态 */}
            <div className="mt-2 flex items-center gap-2">
              <span className={`inline-block h-2 w-2 rounded-full ${
                user.online_status === 'online' ? 'bg-green-500' : 'bg-gray-400'
              }`} />
              <span className="text-sm text-gray-600">
                {user.online_status === 'online' ? '在线' : '离线'}
              </span>
            </div>

            {user.signature && (
              <p className="mt-3 text-sm text-gray-600 italic">"{user.signature}"</p>
            )}

            {getStatusText() && (
              <div className="mt-3 rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
                {getStatusText()}
              </div>
            )}
          </div>

          {/* 个人简介 */}
          {(user.bio) && (
            <div className="mt-6 rounded-xl bg-gray-50 p-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">个人简介</h3>
              <p className="text-sm text-gray-700 whitespace-pre-wrap">{user.bio}</p>
            </div>
          )}

          {/* 账号信息 */}
          <div className="mt-6 grid grid-cols-2 gap-4">
            <div className="rounded-xl bg-gray-50 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">注册时间</h3>
              <p className="mt-2 text-sm text-gray-700">
                {new Date(user.created_at).toLocaleDateString('zh-CN')}
              </p>
            </div>
            <div className="rounded-xl bg-gray-50 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">上次活跃</h3>
              <p className="mt-2 text-sm text-gray-700">
                {new Date(user.last_active || user.created_at).toLocaleString('zh-CN')}
              </p>
            </div>
          </div>

          {/* 操作按钮 */}
          {!isMe && (
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                onClick={handleStartChat}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-gray-800 to-gray-900 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_2px_8px_rgba(0,0,0,0.2)] transition-all duration-200 hover:shadow-[0_4px_12px_rgba(0,0,0,0.3)]"
              >
                <MessageSquare className="h-4 w-4" />
                发消息
              </button>

              {!friendship && (
                <>
                  <button
                    onClick={() => setShowMessage(!showMessage)}
                    disabled={actionLoading}
                    className="flex items-center gap-2 rounded-xl border-2 border-primary-500 bg-white px-5 py-2.5 text-sm font-semibold text-primary-600 transition-all duration-200 hover:bg-primary-50 disabled:opacity-50"
                  >
                    <UserPlus className="h-4 w-4" />
                    添加好友
                  </button>
                  {showMessage && (
                    <div className="w-full mt-3 rounded-xl border border-gray-200 p-4">
                      <p className="mb-2 text-xs text-gray-500">添加消息（可选）</p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={message}
                          onChange={(e) => setMessage(e.target.value)}
                          placeholder="打个招呼吧..."
                          className="flex-1 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary-400"
                        />
                        <button
                          onClick={handleSendRequest}
                          disabled={actionLoading}
                          className="flex items-center gap-1 rounded-lg bg-primary-500 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-600 disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          发送
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {friendship?.status === 'pending' && friendship.user_id === id && (
                <>
                  <button
                    onClick={() => handleAccept(true)}
                    disabled={actionLoading}
                    className="flex items-center gap-2 rounded-xl bg-green-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-600 disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" />
                    接受
                  </button>
                  <button
                    onClick={() => handleAccept(false)}
                    disabled={actionLoading}
                    className="flex items-center gap-2 rounded-xl border-2 border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    <UserX className="h-4 w-4" />
                    拒绝
                  </button>
                </>
              )}

              {friendship?.status === 'accepted' && (
                <button
                  onClick={handleDeleteFriend}
                  disabled={actionLoading}
                  className="flex items-center gap-2 rounded-xl border-2 border-red-300 bg-white px-5 py-2.5 text-sm font-semibold text-red-600 transition-all duration-200 hover:bg-red-50 disabled:opacity-50"
                >
                  <UserX className="h-4 w-4" />
                  删除好友
                </button>
              )}
            </div>
          )}

          {isMe && (
            <div className="mt-6 text-center">
              <button
                onClick={() => navigate('/settings')}
                className="rounded-xl bg-gradient-to-r from-gray-800 to-gray-900 px-6 py-2.5 text-sm font-semibold text-white shadow-[0_2px_8px_rgba(0,0,0,0.2)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.3)] transition-all"
              >
                编辑个人资料
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
