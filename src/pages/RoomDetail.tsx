import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { api } from '@/services/api'
import { ArrowLeft, Users, Crown, Shield, UserX, Settings, LogOut, Hash, MessageSquare } from 'lucide-react'

export default function RoomDetailPage() {
  const { roomId } = useParams<{ roomId: string }>()
  const navigate = useNavigate()
  const id = parseInt(roomId || '0')
  const [room, setRoom] = useState<any>(null)
  const [members, setMembers] = useState<any[]>([])
  const [isOwner, setIsOwner] = useState(false)
  const [myRole, setMyRole] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')

  useEffect(() => {
    if (!id) return
    loadRoom()
    loadMembers()
  }, [id])

  const loadRoom = async () => {
    try {
      const res: any = await api.getRoom(id)
      const roomData = res.room || res
      const ownerFlag = res.is_owner !== undefined ? res.is_owner : (roomData as any).is_owner
      const roleValue = res.my_role !== undefined ? res.my_role : (roomData as any).my_role || ''
      setRoom(roomData)
      setIsOwner(ownerFlag === true)
      setMyRole(roleValue)
      setName(roomData.name || '')
      setDescription(roomData.description || '')
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const loadMembers = async () => {
    try {
      const res = await api.getRoomMembers(id)
      setMembers(res.members)
    } catch (e) {
      console.error(e)
    }
  }

  const handleKick = async (userId: number, username: string) => {
    if (!confirm(`确定要踢出 ${username} 吗？`)) return
    try {
      await api.kickMember(id, userId)
      loadMembers()
    } catch (e: any) {
      alert(e.message)
    }
  }

  const handleSetRole = async (userId: number, role: string, username: string) => {
    try {
      await api.setMemberRole(id, userId, role)
      loadMembers()
    } catch (e: any) {
      alert(e.message)
    }
  }

  const handleSaveRoom = async () => {
    if (!name.trim()) return
    try {
      await api.updateRoom(id, name, description)
      setEditing(false)
      loadRoom()
    } catch (e: any) {
      alert(e.message)
    }
  }

  const handleLeave = async () => {
    if (!confirm('确定要退出该聊天室吗？')) return
    try {
      await api.leaveRoom(id)
      navigate('/')
    } catch (e: any) {
      alert(e.message)
    }
  }

  const canManage = isOwner || myRole === 'admin'

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-50 via-accent-50/20 to-purple-50/20 flex items-center justify-center">
        <div className="text-gray-500">加载中...</div>
      </div>
    )
  }

  if (!room) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-50 via-accent-50/20 to-purple-50/20 flex items-center justify-center">
        <div className="text-gray-500">聊天室不存在</div>
      </div>
    )
  }

  const isPrivate = (room as any).is_private === 1 || (room as any).is_private === true

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-accent-50/20 to-purple-50/20 p-6">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="h-4 w-4" />
            返回
          </button>

          <button
            onClick={() => navigate(`/chat/${room.id}`)}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-gray-800 to-gray-900 px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_8px_rgba(0,0,0,0.2)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.3)] transition-all"
          >
            <MessageSquare className="h-4 w-4" />
            进入聊天
          </button>
        </div>

        {/* 房间信息 */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm mb-4">
          <div className="flex items-start gap-4">
            <div className={`flex h-16 w-16 items-center justify-center rounded-2xl shadow-lg ${
              isPrivate
                ? 'bg-gradient-to-br from-primary-500 to-primary-600'
                : 'bg-gradient-to-br from-gray-700 to-gray-800'
            }`}>
              {isPrivate ? (
                <MessageSquare className="h-8 w-8 text-white" />
              ) : (
                <Hash className="h-8 w-8 text-white" />
              )}
            </div>
            <div className="flex-1">
              {editing ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-base font-bold text-gray-900 outline-none focus:border-primary-400"
                    placeholder="聊天室名称"
                  />
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-primary-400"
                    placeholder="聊天室描述（可选）"
                    rows={2}
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleSaveRoom}
                      className="rounded-lg bg-gradient-to-r from-gray-800 to-gray-900 px-4 py-1.5 text-xs font-semibold text-white hover:shadow-md transition-all"
                    >
                      保存
                    </button>
                    <button
                      onClick={() => setEditing(false)}
                      className="rounded-lg border-2 border-gray-300 bg-white px-4 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      取消
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <h1 className="text-xl font-bold text-gray-900">{room.name}</h1>
                    {isPrivate && (
                      <span className="rounded-full bg-primary-100 px-2 py-0.5 text-[10px] font-semibold text-primary-700">
                        私聊
                      </span>
                    )}
                  </div>
                  {room.description && (
                    <p className="mt-1 text-sm text-gray-600">{room.description}</p>
                  )}
                  <p className="mt-1 text-xs text-gray-400">
                    ID: {room.id} · 创建于 {new Date(room.created_at).toLocaleDateString('zh-CN')}
                  </p>
                  <div className="mt-2 flex gap-2 items-center">
                    {canManage && (
                      <button
                        onClick={() => setEditing(true)}
                        className="flex items-center gap-1 rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-200"
                      >
                        <Settings className="h-3.5 w-3.5" />
                        编辑信息
                      </button>
                    )}
                    {!isPrivate && (
                      <button
                        onClick={handleLeave}
                        className="flex items-center gap-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        退出聊天室
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* 成员列表 */}
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-gray-600" />
              <h2 className="text-sm font-semibold text-gray-900">成员 ({members.length})</h2>
            </div>
          </div>

          <div className="space-y-2">
            {members.map((member: any) => {
              const isOwnerMember = member.role === 'owner' || (room as any).created_by === member.id
              const isAdmin = member.role === 'admin'
              const API_BASE = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:8000'
              const avatarUrl = member.avatar?.startsWith('http')
                ? member.avatar
                : member.avatar
                ? `${API_BASE}${member.avatar}`
                : null

              return (
                <div
                  key={member.id}
                  className="flex items-center gap-3 rounded-xl p-3 hover:bg-gray-50 transition-colors"
                >
                  <Link
                    to={`/profile/${member.id}`}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-gray-700 to-gray-800 text-sm font-bold text-white flex-shrink-0 overflow-hidden"
                  >
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span>{(member.nickname || member.username).charAt(0).toUpperCase()}</span>
                    )}
                  </Link>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/profile/${member.id}`}
                        className="truncate text-sm font-semibold text-gray-900 hover:text-primary-600"
                      >
                        {member.nickname || member.username}
                      </Link>
                      {isOwnerMember && (
                        <span className="rounded bg-yellow-100 px-1.5 py-0.5 text-[10px] font-semibold text-yellow-700 flex items-center gap-0.5">
                          <Crown className="h-2.5 w-2.5" />
                          群主
                        </span>
                      )}
                      {isAdmin && !isOwnerMember && (
                        <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 flex items-center gap-0.5">
                          <Shield className="h-2.5 w-2.5" />
                          管理
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 truncate">@{member.username}</p>
                  </div>

                  {/* 在线状态 */}
                  <div className="flex items-center gap-1">
                    <span className={`h-2 w-2 rounded-full ${
                      member.online_status === 'online' ? 'bg-green-500' : 'bg-gray-300'
                    }`} />
                    <span className="text-xs text-gray-500">
                      {member.online_status === 'online' ? '在线' : '离线'}
                    </span>
                  </div>

                  {/* 管理操作 */}
                  {canManage && member.role !== 'owner' && (
                    <div className="flex items-center gap-1">
                      {!isAdmin && isOwner && (
                        <button
                          onClick={() => handleSetRole(member.id, 'admin', member.username)}
                          className="rounded-lg bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-600 hover:bg-blue-100"
                        >
                          设为管理
                        </button>
                      )}
                      {isAdmin && isOwner && (
                        <button
                          onClick={() => handleSetRole(member.id, 'member', member.username)}
                          className="rounded-lg bg-gray-100 px-2 py-1 text-[10px] font-semibold text-gray-600 hover:bg-gray-200"
                        >
                          取消管理
                        </button>
                      )}
                      <button
                        onClick={() => handleKick(member.id, member.username)}
                        className="rounded-lg bg-red-50 px-2 py-1 text-[10px] font-semibold text-red-600 hover:bg-red-100 flex items-center gap-0.5"
                      >
                        <UserX className="h-3 w-3" />
                        踢出
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
            {members.length === 0 && (
              <div className="text-center py-8 text-gray-400 text-sm">暂无成员</div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
