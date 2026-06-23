import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '@/services/api'
import { useAuthStore } from '@/store/authStore'
import { FreeCanvas, type Element } from '@/components/FreeCanvas'
import {
  ArrowLeft,
  Camera,
  MapPin,
  Calendar,
  UserPlus,
  MessageSquare,
  Edit,
  Check,
  X,
  Heart,
  Star,
  Music,
  Book,
  Gamepad2,
  Sparkles,
} from 'lucide-react'

export default function ProfilePage() {
  const { userId } = useParams<{ userId: string }>()
  const navigate = useNavigate()
  const me = useAuthStore((s) => s.user)
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)
  const [editingBio, setEditingBio] = useState(false)
  const [bioText, setBioText] = useState('')
  const [editingMood, setEditingMood] = useState(false)
  const [moodText, setMoodText] = useState('')
  const [editingLocation, setEditingLocation] = useState(false)
  const [locationText, setLocationText] = useState('')
  const [uploadingCover, setUploadingCover] = useState(false)
  const coverInputRef = useRef<HTMLInputElement>(null)
  const [saving, setSaving] = useState(false)

  const id = parseInt(userId || '0')
  const isOwner = me?.id === id

  useEffect(() => {
    loadProfile()
  }, [id])

  const loadProfile = async () => {
    try {
      setLoading(true)
      const res = await api.getUserProfile(id)
      setUser(res.user)
      setProfile(res.profile)
      // bio 从 users 表读取，mood 和 location 从 user_profiles 表读取
      setBioText(res.user?.bio || '')
      setMoodText(res.profile?.mood || '')
      setLocationText(res.profile?.location || '')
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setUploadingCover(true)
      const res = await api.uploadProfileCover(file)
      setProfile((p: any) => ({ ...p, cover_url: res.cover_url }))
    } catch (e) {
      alert('封面上传失败')
    } finally {
      setUploadingCover(false)
    }
  }

  const handleSaveBio = async () => {
    setSaving(true)
    try {
      await api.updateUserTableProfile({ bio: bioText })
      setUser((u: any) => ({ ...u, bio: bioText }))
      setEditingBio(false)
    } catch (e) {
      alert('保存失败')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveMood = async () => {
    setSaving(true)
    try {
      await api.updateUserProfile({ mood: moodText })
      setProfile((p: any) => ({ ...p, mood: moodText }))
      setEditingMood(false)
    } catch (e) {
      alert('保存失败')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveLocation = async () => {
    setSaving(true)
    try {
      await api.updateUserProfile({ location: locationText })
      setProfile((p: any) => ({ ...p, location: locationText }))
      setEditingLocation(false)
    } catch (e) {
      alert('保存失败')
    } finally {
      setSaving(false)
    }
  }

  const handleElementsSave = async (elements: Element[]) => {
    try {
      await api.updateUserProfile({ elements })
      setProfile((p: any) => ({ ...p, elements }))
    } catch (e) {
      alert('保存失败')
    }
  }

  const handleAddFriend = async () => {
    try {
      await api.sendFriendRequest(id)
      alert('已发送好友申请')
    } catch (e) {
      alert('操作失败')
    }
  }

  const handleChat = () => {
    navigate(`/chat?direct=${id}`)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 p-6 flex items-center justify-center">
        <div className="text-gray-500">加载中...</div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 p-6 flex items-center justify-center">
        <div className="text-gray-500">用户不存在</div>
      </div>
    )
  }

  const API_BASE = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:8000'
  const avatarUrl = user.avatar?.startsWith('http')
    ? user.avatar
    : user.avatar
    ? `${API_BASE}${user.avatar}`
    : null

  const coverUrl = profile?.cover_url?.startsWith('http')
    ? profile.cover_url
    : profile?.cover_url
    ? `${API_BASE}${profile.cover_url}`
    : null

  const displayName = user.nickname || user.username

  // 从数据库获取真实数据
  const level = user.level || 1
  const likes = user.likes || 0
  const posts = user.posts || 0
  const friends = user.friend_count || 0
  const interests = user.interests || []

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50">
      {/* 返回按钮 */}
      <button
        onClick={() => navigate(-1)}
        className="fixed top-4 left-4 z-50 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 backdrop-blur text-gray-700 shadow-lg hover:bg-white hover:shadow-xl transition-all"
      >
        <ArrowLeft className="h-5 w-5" />
      </button>

      {/* 封面区 */}
      <div className="relative w-full h-56 md:h-72 overflow-hidden">
        {/* 渐变背景 + 装饰 */}
        <div
          className="absolute inset-0 transition-all duration-700"
          style={{
            backgroundImage: coverUrl ? `url(${coverUrl})` : undefined,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            background: coverUrl ? undefined : 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #ec4899 100%)',
          }}
        >
          {!coverUrl && (
            <div className="absolute inset-0 opacity-20">
              {[...Array(12)].map((_, i) => (
                <div
                  key={i}
                  className="absolute rounded-full bg-white"
                  style={{
                    width: 20 + Math.random() * 80,
                    height: 20 + Math.random() * 80,
                    top: `${Math.random() * 100}%`,
                    left: `${Math.random() * 100}%`,
                    filter: 'blur(10px)',
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {/* 封面编辑按钮（仅主人） */}
        {isOwner && (
          <>
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              onChange={handleCoverUpload}
              style={{ display: 'none' }}
            />
            <button
              onClick={() => coverInputRef.current?.click()}
              disabled={uploadingCover}
              className="absolute top-4 right-4 flex items-center gap-2 rounded-full bg-white/90 backdrop-blur px-4 py-2 text-sm font-semibold text-gray-700 shadow-lg hover:bg-white hover:shadow-xl transition-all"
            >
              <Camera className="h-4 w-4" />
              {uploadingCover ? '上传中...' : '更换封面'}
            </button>
          </>
        )}

        {/* 底部渐变遮罩 */}
        <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-white via-white/40 to-transparent" />
      </div>

      {/* 内容区 */}
      <div className="max-w-4xl mx-auto px-4 md:px-6 -mt-20 relative z-10">
        {/* 用户头部信息 */}
        <div className="flex flex-col md:flex-row gap-6 mb-8">
          {/* 大头像 */}
          <div className="flex-shrink-0 relative">
            <div className="h-36 w-36 md:h-44 md:w-44 rounded-3xl overflow-hidden border-4 border-white shadow-2xl bg-gradient-to-br from-indigo-500 to-purple-600">
              {avatarUrl ? (
                <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-6xl font-bold text-white">
                  {displayName.charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            {/* 等级徽章 */}
            <div className="absolute -bottom-2 -right-2 flex items-center gap-1 rounded-full bg-gradient-to-r from-yellow-400 to-orange-500 px-3 py-1.5 text-xs font-bold text-white shadow-lg">
              <Star className="h-3 w-3" />
              Lv.{level}
            </div>
          </div>

          {/* 基本信息 */}
          <div className="flex-1 md:pt-8">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex-1 min-w-0">
                <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 flex items-center gap-3 flex-wrap">
                  {displayName}
                  <span className="text-sm font-normal text-gray-500">@{user.username}</span>
                  {user.online_status === 'online' && (
                    <span className="flex items-center gap-1 rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-600">
                      <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
                      在线
                    </span>
                  )}
                </h1>

                {/* 个人签名 */}
                {editingMood ? (
                  <div className="mt-3 flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-yellow-500" />
                    <input
                      type="text"
                      value={moodText}
                      onChange={(e) => setMoodText(e.target.value)}
                      placeholder="今天的心情..."
                      maxLength={50}
                      className="flex-1 rounded-xl border-2 border-yellow-300 bg-yellow-50 px-4 py-2 text-sm text-gray-700 outline-none focus:border-yellow-400"
                      autoFocus
                    />
                    <button
                      onClick={handleSaveMood}
                      disabled={saving}
                      className="flex h-8 w-8 items-center justify-center rounded-xl bg-yellow-400 text-white shadow hover:bg-yellow-500"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => setEditingMood(false)}
                      className="flex h-8 w-8 items-center justify-center rounded-xl bg-gray-100 text-gray-500 hover:bg-gray-200"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <p
                    className="mt-3 flex items-center gap-2 text-sm text-gray-600 italic cursor-pointer hover:text-gray-800"
                    onClick={() => isOwner && setEditingMood(true)}
                  >
                    <Sparkles className="h-4 w-4 text-yellow-500" />
                    {profile?.mood || (isOwner ? '点击添加心情...' : '这个人很懒，没写心情')}
                  </p>
                )}

                {/* 所在地 */}
                <div className="mt-2 flex items-center gap-4 text-sm text-gray-500 flex-wrap">
                  {editingLocation ? (
                    <div className="flex items-center gap-2 flex-1 max-w-sm">
                      <MapPin className="h-4 w-4 text-red-500" />
                      <input
                        type="text"
                        value={locationText}
                        onChange={(e) => setLocationText(e.target.value)}
                        placeholder="来自哪里..."
                        maxLength={40}
                        className="flex-1 rounded-lg border-2 border-red-200 bg-red-50 px-3 py-1.5 text-sm text-gray-700 outline-none focus:border-red-400"
                        autoFocus
                      />
                      <button
                        onClick={handleSaveLocation}
                        disabled={saving}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-400 text-white shadow hover:bg-red-500"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setEditingLocation(false)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-gray-100 text-gray-500 hover:bg-gray-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div
                      className="flex items-center gap-1.5 cursor-pointer hover:text-gray-700"
                      onClick={() => isOwner && setEditingLocation(true)}
                    >
                      <MapPin className="h-4 w-4 text-red-500" />
                      <span>{profile?.location || (isOwner ? '添加位置' : '未知')}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-blue-500" />
                    <span>注册于 {new Date(user.created_at).toLocaleDateString('zh-CN')}</span>
                  </div>
                </div>
              </div>

              {/* 操作按钮 */}
              <div className="flex gap-2">
                {isOwner ? (
                  <button
                    onClick={() => navigate('/settings')}
                    className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 px-5 py-3 text-sm font-semibold text-white shadow-lg hover:shadow-xl transition-all"
                  >
                    <Edit className="h-4 w-4" />
                    编辑个人资料
                  </button>
                ) : (
                  <>
                    <button
                      onClick={handleAddFriend}
                      className="flex items-center gap-2 rounded-2xl border-2 border-indigo-500 bg-white px-5 py-3 text-sm font-semibold text-indigo-600 shadow-sm hover:bg-indigo-50 transition-all"
                    >
                      <UserPlus className="h-4 w-4" />
                      加好友
                    </button>
                    <button
                      onClick={handleChat}
                      className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 px-5 py-3 text-sm font-semibold text-white shadow-lg hover:shadow-xl transition-all"
                    >
                      <MessageSquare className="h-4 w-4" />
                      聊天
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* 数据统计卡片 */}
            <div className="mt-6 grid grid-cols-3 gap-3 md:gap-4">
              <div className="rounded-2xl border border-pink-100 bg-white/80 backdrop-blur p-4 text-center shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center justify-center gap-1 text-pink-500 mb-1">
                  <Heart className="h-4 w-4" />
                </div>
                <div className="text-xl font-bold text-gray-900">{likes}</div>
                <div className="text-xs text-gray-500">获赞</div>
              </div>
              <div className="rounded-2xl border border-blue-100 bg-white/80 backdrop-blur p-4 text-center shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center justify-center gap-1 text-blue-500 mb-1">
                  <Book className="h-4 w-4" />
                </div>
                <div className="text-xl font-bold text-gray-900">{posts}</div>
                <div className="text-xs text-gray-500">动态</div>
              </div>
              <div className="rounded-2xl border border-green-100 bg-white/80 backdrop-blur p-4 text-center shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center justify-center gap-1 text-green-500 mb-1">
                  <UserPlus className="h-4 w-4" />
                </div>
                <div className="text-xl font-bold text-gray-900">{friends}</div>
                <div className="text-xs text-gray-500">好友</div>
              </div>
            </div>
          </div>
        </div>

        {/* 个人简介 */}
        <div className="mb-6 rounded-3xl border border-gray-200 bg-white/90 backdrop-blur-xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <Book className="h-5 w-5 text-indigo-500" />
              个人简介
            </h2>
            {isOwner && !editingBio && (
              <button
                onClick={() => setEditingBio(true)}
                className="flex items-center gap-1 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-100 transition-colors"
              >
                <Edit className="h-3 w-3" />
                编辑
              </button>
            )}
          </div>

          {editingBio ? (
            <div>
              <textarea
                value={bioText}
                onChange={(e) => setBioText(e.target.value)}
                placeholder="写点什么介绍自己吧..."
                rows={4}
                maxLength={500}
                className="w-full rounded-2xl border-2 border-indigo-200 bg-indigo-50/50 px-4 py-3 text-sm text-gray-700 outline-none focus:border-indigo-400 resize-none"
                autoFocus
              />
              <div className="mt-3 flex items-center justify-between">
                <span className="text-xs text-gray-400">{bioText.length}/500</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => setEditingBio(false)}
                    className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                  >
                    取消
                  </button>
                  <button
                    onClick={handleSaveBio}
                    disabled={saving}
                    className="rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 px-5 py-2 text-xs font-semibold text-white shadow hover:shadow-md"
                  >
                    保存
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm leading-relaxed text-gray-700 whitespace-pre-wrap">
              {user?.bio || (isOwner ? '点击右上角"编辑"，介绍一下自己吧～' : '这个人很神秘，什么也没写...')}
            </p>
          )}
        </div>

        {/* 兴趣标签（从数据库获取） */}
        <div className="mb-6 rounded-3xl border border-gray-200 bg-gradient-to-br from-pink-50 via-purple-50 to-indigo-50 p-6 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-gray-900 flex items-center gap-2">
            <Gamepad2 className="h-5 w-5 text-purple-500" />
            兴趣爱好
            {isOwner && (
              <span className="text-xs text-gray-400 font-normal">· 去树洞添加标签</span>
            )}
          </h2>
          <div className="flex flex-wrap gap-2">
            {interests.length > 0 ? (
              interests.map((tag: string, idx: number) => (
                <span
                  key={tag}
                  className="rounded-full border px-4 py-1.5 text-xs font-medium"
                  style={{
                    borderColor: ['#fecaca', '#fed7aa', '#fde68a', '#d9f99d', '#a7f3d0', '#a5f3fc', '#bfdbfe', '#c7d2fe', '#e9d5ff', '#fce7f3'][idx % 10],
                    background: ['#fef2f2', '#fff7ed', '#fefce8', '#f7fee7', '#ecfccb', '#f0fdfa', '#eff6ff', '#eef2ff', '#f5f3ff', '#fdf4ff'][idx % 10],
                    color: ['#dc2626', '#ea580c', '#ca8a04', '#65a30d', '#059669', '#0891b2', '#2563eb', '#4f46e5', '#7c3aed', '#db2777'][idx % 10],
                  }}
                >
                  {tag}
                </span>
              ))
            ) : (
              <span className="text-sm text-gray-400">
                {isOwner ? '去树洞添加你的兴趣标签吧～' : '暂无兴趣标签'}
              </span>
            )}
          </div>
        </div>

        {/* 自由编辑区 */}
        <div className="mb-8 rounded-3xl border border-gray-200 bg-white/90 backdrop-blur-xl p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-purple-500" />
              {isOwner ? '我的自由画布' : `${displayName} 的自由画布`}
            </h2>
            {!isOwner && (
              <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-500">
                仅浏览
              </span>
            )}
          </div>

          <FreeCanvas
            initialElements={(profile?.elements || []) as Element[]}
            onSave={handleElementsSave}
            editable={isOwner}
            ownerName={displayName}
          />
        </div>

        {/* 底部留白 */}
        <div className="h-16" />
      </div>
    </div>
  )
}
