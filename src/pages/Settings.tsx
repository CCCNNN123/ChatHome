import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sidebar } from '@/components/Sidebar'
import { useAuthStore } from '@/store/authStore'
import { api } from '@/services/api'
import { ArrowLeft, Camera, Download, Users, Shield, MessageSquare, Database, FileText } from 'lucide-react'

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

export default function SettingsPage() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)
  const [nickname, setNickname] = useState(user?.username || '')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [stats, setStats] = useState<{ users: number; rooms: number; messages: number; documents: number } | null>(null)

  // Load admin stats if user is admin
  useEffect(() => {
    if (user?.role === 'admin') {
      api.getAdminStats().then(res => setStats(res.stats)).catch(() => {})
    }
  }, [user?.role])

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploading(true)
    try {
      const res = await api.uploadAvatar(file)
      if (user) {
        setUser({ ...user, avatar: res.avatar })
      }
    } catch (err) {
      console.error('Failed to upload avatar:', err)
    } finally {
      setUploading(false)
    }
  }

  const handleSaveNickname = async () => {
    if (!nickname.trim() || nickname === user?.username) return

    setSaving(true)
    try {
      const res = await api.updateProfile(nickname.trim())
      setUser(res.user)
    } catch (err) {
      console.error('Failed to update profile:', err)
    } finally {
      setSaving(false)
    }
  }

  const handleExportChat = async (roomId: number) => {
    try {
      const res = await api.exportChatHistory(roomId)
      const blob = new Blob([JSON.stringify(res.messages, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `chat-history-${roomId}-${new Date().toISOString().split('T')[0]}.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error('Failed to export chat:', err)
    }
  }

  const getAvatarUrl = (avatar?: string) => {
    if (!avatar) return null
    if (avatar.startsWith('http')) return avatar
    return `${API_BASE}${avatar}`
  }

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-primary-50 via-accent-50/20 to-purple-50/20">
      <Sidebar />
      <main className="ml-16 flex flex-1 flex-col">
        <div className="flex items-center gap-4 border-b border-surface-200/50 bg-white/60 backdrop-blur-xl px-6 py-4">
          <button
            onClick={() => navigate(-1)}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-gray-500 transition-all duration-300 hover:bg-surface-100 hover:text-gray-700"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h2 className="text-lg font-semibold text-gray-900">设置</h2>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto max-w-2xl space-y-8">
            {/* Profile Section */}
            <div className="rounded-2xl bg-white/80 backdrop-blur-xl border border-gray-200/50 p-6 shadow-[0_4px_20px_rgba(0,0,0,0.05)]">
              <h3 className="text-lg font-semibold text-gray-900 mb-6">个人资料</h3>
              
              <div className="flex items-center gap-6 mb-6">
                <div className="relative">
                  <div className="h-20 w-20 rounded-2xl overflow-hidden bg-gradient-to-br from-gray-700 to-gray-800 shadow-[0_4px_14px_rgba(0,0,0,0.3)]">
                    {user?.avatar ? (
                      <img
                        src={getAvatarUrl(user.avatar)}
                        alt="avatar"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center">
                        <span className="text-2xl font-bold text-white">
                          {user?.username?.charAt(0).toUpperCase() || 'U'}
                        </span>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-lg border border-gray-200 text-gray-600 hover:text-gray-900 transition-colors"
                  >
                    {uploading ? (
                      <div className="h-4 w-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Camera className="h-4 w-4" />
                    )}
                  </button>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleAvatarChange}
                    accept="image/*"
                    className="hidden"
                  />
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">头像</p>
                  <p className="text-xs text-gray-400">点击更换头像，支持 jpg、png、gif、webp 格式，最大 2MB</p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">用户名</label>
                  <input
                    type="text"
                    value={user?.username || ''}
                    disabled
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-gray-500 cursor-not-allowed"
                  />
                  <p className="text-xs text-gray-400 mt-1">用户名无法修改</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">昵称</label>
                  <div className="flex gap-3">
                    <input
                      type="text"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder="输入昵称"
                      className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-3 text-gray-900 placeholder-gray-400 focus:border-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-100 transition-all"
                    />
                    <button
                      onClick={handleSaveNickname}
                      disabled={saving || !nickname.trim() || nickname === user?.username}
                      className="px-6 py-3 rounded-xl bg-gradient-to-r from-gray-800 to-gray-900 text-white font-semibold shadow-[0_2px_8px_rgba(0,0,0,0.3)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.4)] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                    >
                      {saving ? '保存中...' : '保存'}
                    </button>
                  </div>
                </div>

                {user?.role === 'admin' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">角色</label>
                    <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-gray-200 bg-green-50">
                      <Shield className="h-4 w-4 text-green-600" />
                      <span className="text-sm font-medium text-green-700">管理员</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Admin Panel Link */}
            {user?.role === 'admin' && (
              <div className="rounded-2xl bg-gradient-to-r from-purple-50 to-blue-50 border border-purple-200/50 p-6 shadow-[0_4px_20px_rgba(0,0,0,0.05)]">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">管理员面板</h3>
                {stats && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/80">
                      <Users className="h-4 w-4 text-blue-500" />
                      <span className="text-sm text-gray-600">{stats.users} 用户</span>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/80">
                      <MessageSquare className="h-4 w-4 text-green-500" />
                      <span className="text-sm text-gray-600">{stats.rooms} 聊天室</span>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/80">
                      <FileText className="h-4 w-4 text-orange-500" />
                      <span className="text-sm text-gray-600">{stats.messages} 消息</span>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/80">
                      <Database className="h-4 w-4 text-purple-500" />
                      <span className="text-sm text-gray-600">{stats.documents} 文档</span>
                    </div>
                  </div>
                )}
                <button
                  onClick={() => navigate('/admin')}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 text-white font-medium shadow-lg hover:shadow-xl transition-all"
                >
                  <Shield className="h-4 w-4" />
                  进入管理员面板
                </button>
              </div>
            )}

            {/* Export Section */}
            <div className="rounded-2xl bg-white/80 backdrop-blur-xl border border-gray-200/50 p-6 shadow-[0_4px_20px_rgba(0,0,0,0.05)]">
              <h3 className="text-lg font-semibold text-gray-900 mb-6">数据导出</h3>
              <p className="text-sm text-gray-500 mb-4">导出聊天记录为 JSON 格式，方便备份和分析。</p>
              <button
                onClick={() => handleExportChat(1)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 hover:border-gray-300 transition-all"
              >
                <Download className="h-4 w-4" />
                导出聊天室 #1 聊天记录
              </button>
            </div>

            {/* About Section */}
            <div className="rounded-2xl bg-white/80 backdrop-blur-xl border border-gray-200/50 p-6 shadow-[0_4px_20px_rgba(0,0,0,0.05)]">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">关于 ChatHome</h3>
              <div className="space-y-2 text-sm text-gray-500">
                <p>版本: 1.0.0</p>
                <p>构建: React + TypeScript + TailwindCSS</p>
                <p>后端: Node.js + Express + WebSocket</p>
                <p>数据库: MySQL + Redis</p>
                <p>AI: DeepSeek</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}