import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sidebar } from '@/components/Sidebar'
import { useAuthStore } from '@/store/authStore'
import { api } from '@/services/api'
import { ArrowLeft, Users, Shield, Trash2, UserPlus } from 'lucide-react'

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

interface AdminUser {
  id: number
  username: string
  nickname: string
  avatar: string | null
  role: string
  created_at: string
  updated_at: string
}

export default function AdminPage() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (user?.role !== 'admin') {
      navigate('/settings')
      return
    }
    loadUsers()
  }, [user, navigate])

  const loadUsers = async () => {
    try {
      const res = await api.getAdminUsers()
      setUsers(res.users)
    } catch (err) {
      setError('Failed to load users')
    } finally {
      setLoading(false)
    }
  }

  const handleRoleChange = async (userId: number, newRole: string) => {
    try {
      const res = await api.updateUserRole(userId, newRole)
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: res.user.role } : u))
    } catch (err: any) {
      alert(err.message || 'Failed to update role')
    }
  }

  const handleDeleteUser = async (userId: number) => {
    if (!confirm('Are you sure you want to delete this user?')) return
    try {
      await api.deleteUser(userId)
      setUsers(prev => prev.filter(u => u.id !== userId))
    } catch (err: any) {
      alert(err.message || 'Failed to delete user')
    }
  }

  const getAvatarUrl = (avatar?: string) => {
    if (!avatar) return null
    if (avatar.startsWith('http')) return avatar
    return `${API_BASE}${avatar}`
  }

  if (user?.role !== 'admin') {
    return null
  }

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-primary-50 via-accent-50/20 to-purple-50/20">
      <Sidebar />
      <main className="ml-16 flex flex-1 flex-col">
        <div className="flex items-center gap-4 border-b border-surface-200/50 bg-white/60 backdrop-blur-xl px-6 py-4">
          <button
            onClick={() => navigate('/settings')}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-gray-500 transition-all duration-300 hover:bg-surface-100 hover:text-gray-700"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-purple-600" />
            <h2 className="text-lg font-semibold text-gray-900">管理员面板</h2>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto max-w-4xl">
            {error && (
              <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700">
                {error}
              </div>
            )}

            <div className="rounded-2xl bg-white/80 backdrop-blur-xl border border-gray-200/50 shadow-[0_4px_20px_rgba(0,0,0,0.05)] overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-200/50 flex items-center gap-2">
                <Users className="h-5 w-5 text-gray-500" />
                <h3 className="text-lg font-semibold text-gray-900">用户管理</h3>
              </div>

              {loading ? (
                <div className="p-8 text-center text-gray-500">Loading...</div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {users.map((u) => (
                    <div key={u.id} className="flex items-center gap-4 px-6 py-4 hover:bg-gray-50/50 transition-colors">
                      <div className="h-10 w-10 rounded-xl overflow-hidden bg-gradient-to-br from-gray-700 to-gray-800 flex-shrink-0">
                        {u.avatar ? (
                          <img src={getAvatarUrl(u.avatar)} alt="avatar" className="h-full w-full object-cover" />
                        ) : (
                          <div className="h-full w-full flex items-center justify-center">
                            <span className="text-sm font-bold text-white">{u.username.charAt(0).toUpperCase()}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-gray-900">{u.username}</p>
                          {u.role === 'admin' && (
                            <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-700">Admin</span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500">ID: {u.id} | Nickname: {u.nickname || '-'}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        {u.id !== user?.id && (
                          <>
                            <select
                              value={u.role}
                              onChange={(e) => handleRoleChange(u.id, e.target.value)}
                              className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm bg-white focus:outline-none focus:border-purple-400"
                            >
                              <option value="user">User</option>
                              <option value="admin">Admin</option>
                            </select>

                            <button
                              onClick={() => handleDeleteUser(u.id)}
                              className="p-2 rounded-lg text-red-500 hover:bg-red-50 transition-colors"
                              title="Delete user"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        {u.id === user?.id && (
                          <span className="px-3 py-1.5 text-xs text-gray-500">Current user</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}