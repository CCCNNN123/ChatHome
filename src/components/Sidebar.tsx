import { cn } from '@/lib/utils'
import type { LucideIcon } from 'lucide-react'
import { MessageSquare, Bot, Database, LogOut, Settings, Sparkles, User, Camera, Gamepad2 } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { useState, useRef } from 'react'
import { api } from '@/services/api'

interface NavItem {
  to: string
  icon: LucideIcon
  label: string
}

const navItems: NavItem[] = [
  { to: '/', icon: MessageSquare, label: '聊天室' },
  { to: '/feed', icon: Camera, label: '朋友圈' },
  { to: '/games', icon: Gamepad2, label: '游戏' },
  { to: '/treehole', icon: Sparkles, label: '树洞' },
  { to: '/ai', icon: Bot, label: 'AI 助手' },
  { to: '/knowledge', icon: Database, label: '知识库' },
]

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

export function Sidebar() {
  const logout = useAuthStore((s) => s.logout)
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)
  const navigate = useNavigate()
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const handleAvatarClick = () => {
    fileInputRef.current?.click()
  }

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

  const getAvatarUrl = (avatar?: string) => {
    if (!avatar) return null
    if (avatar.startsWith('http')) return avatar
    return `${API_BASE}${avatar}`
  }

  return (
    <aside className="fixed left-0 top-0 bottom-0 z-50 flex w-16 flex-col items-center border-r border-gray-200/50 bg-white/60 backdrop-blur-xl py-4">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleAvatarChange}
        accept="image/*"
        className="hidden"
      />
      
      {/* 头像按钮：点击进入个人主页，右键/双击上传头像 */}
      <button
        onClick={() => navigate(`/profile/${user?.id}`)}
        onDoubleClick={(e) => {
          e.stopPropagation()
          handleAvatarClick()
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          handleAvatarClick()
        }}
        className="mb-8 mt-2 relative flex h-10 w-10 items-center justify-center rounded-xl overflow-hidden bg-gradient-to-br from-gray-700 to-gray-800 shadow-[0_4px_14px_rgba(0,0,0,0.3)] hover:shadow-[0_4px_20px_rgba(0,0,0,0.4)] hover:-translate-y-0.5 transition-all group"
        title={`${user?.nickname || user?.username || '用户'} - 点击进入主页 (双击/右键更换头像)`}
      >
        {user?.avatar ? (
          <img
            src={getAvatarUrl(user.avatar)}
            alt="avatar"
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="text-xs font-bold text-white">
            {user?.username?.charAt(0).toUpperCase() || 'U'}
          </span>
        )}
        {uploading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        {/* 悬浮提示图标 */}
        <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
          <User className="h-4 w-4 text-white" />
        </div>
      </button>

      <nav className="flex flex-1 flex-col items-center gap-2">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                'group relative flex h-11 w-11 items-center justify-center rounded-xl transition-all duration-300',
                isActive
                  ? 'bg-gradient-to-br from-gray-700 to-gray-800 text-white shadow-[0_4px_14px_rgba(0,0,0,0.35)]'
                  : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100/80'
              )
            }
            title={item.label}
          >
            {({ isActive }) => (
              <>
                <item.icon className="h-5 w-5" />
                <div className="absolute left-full ml-2 px-2.5 py-1.5 rounded-lg bg-gray-900 text-white text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                  {item.label}
                </div>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <NavLink
        to="/settings"
        className={({ isActive }) =>
          cn(
            'mb-2 group relative flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-300',
            isActive
              ? 'bg-gradient-to-br from-gray-700 to-gray-800 text-white shadow-[0_4px_14px_rgba(0,0,0,0.35)]'
              : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100/80'
          )
        }
        title="设置"
      >
        <Settings className="h-4 w-4" />
        <div className="absolute left-full ml-2 px-2.5 py-1.5 rounded-lg bg-gray-900 text-white text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
          设置
        </div>
      </NavLink>

      <button
        onClick={handleLogout}
        className="mt-auto flex h-10 w-10 items-center justify-center rounded-xl text-gray-400 transition-all duration-300 hover:text-red-500 hover:bg-red-50 group relative"
        title="退出登录"
      >
        <LogOut className="h-4 w-4" />
        <div className="absolute left-full ml-2 px-2.5 py-1.5 rounded-lg bg-gray-900 text-white text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
          退出登录
        </div>
      </button>
    </aside>
  )
}
