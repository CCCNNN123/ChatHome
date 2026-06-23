import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/services/api'
import { useAuthStore } from '@/store/authStore'
import { Sidebar } from '@/components/Sidebar'
import {
  Save, Search, Sparkles, Trash2, Check, X, UserPlus, Heart,
  Coffee, Gamepad2, Music, Book, Camera, Plane, Code, Dog,
  MessageSquare, Link2
} from 'lucide-react'
import { cn } from '@/lib/utils'

// 预设标签分类
const PRESET_TAGS = [
  // 兴趣爱好
  { icon: Gamepad2, label: '游戏', tag: '游戏' },
  { icon: Music, label: '音乐', tag: '音乐' },
  { icon: Book, label: '阅读', tag: '阅读' },
  { icon: Camera, label: '摄影', tag: '摄影' },
  { icon: Plane, label: '旅行', tag: '旅行' },
  { icon: Coffee, label: '咖啡', tag: '咖啡' },
  { icon: Dog, label: '宠物', tag: '宠物' },
  { icon: Code, label: '编程', tag: '编程' },
  // 性格
  { icon: Sparkles, label: '内向', tag: '内向' },
  { icon: Heart, label: '外向', tag: '外向' },
  { icon: MessageSquare, label: '话痨', tag: '话痨' },
  { icon: Coffee, label: '社恐', tag: '社恐' },
  // 状态
  { icon: UserPlus, label: '单身', tag: '单身' },
  { icon: Heart, label: '恋爱中', tag: '恋爱中' },
]

// 词云颜色池
const WORD_CLOUD_COLORS = [
  '#6366f1', '#8b5cf6', '#d946ef', '#ec4899',
  '#f43f5e', '#f97316', '#eab308', '#22c55e',
  '#14b8a6', '#06b6d4', '#3b82f6', '#a855f7',
]

function WordCloud({ keywords }: { keywords: string[] }) {
  if (keywords.length === 0) return null

  return (
    <div className="relative w-full h-64 flex items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 border border-indigo-100">
      {keywords.map((word, index) => {
        const size = 14 + Math.random() * 20
        const rotation = -30 + Math.random() * 60
        const x = 10 + Math.random() * 75
        const y = 10 + Math.random() * 75
        const color = WORD_CLOUD_COLORS[index % WORD_CLOUD_COLORS.length]
        const opacity = 0.6 + Math.random() * 0.4

        return (
          <span
            key={`${word}-${index}`}
            className="absolute font-medium transition-all duration-300 hover:scale-110 hover:opacity-100 cursor-default"
            style={{
              fontSize: `${size}px`,
              color,
              opacity,
              transform: `rotate(${rotation}deg) translateX(${x}%) translateY(${y}%)`,
              textShadow: '0 1px 3px rgba(0,0,0,0.1)',
              whiteSpace: 'nowrap',
            }}
          >
            {word}
          </span>
        )
      })}
    </div>
  )
}

export default function TreeHolePage() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const [inputValue, setInputValue] = useState('')
  const [keywords, setKeywords] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [matching, setMatching] = useState(false)
  const [matches, setMatches] = useState<any[]>([])
  const [showMatches, setShowMatches] = useState(false)
  const [recommendations, setRecommendations] = useState<any[]>([])
  const [loadingRecs, setLoadingRecs] = useState(true)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    loadTreeHole()
    loadRecommendations()
  }, [])

  const loadTreeHole = async () => {
    try {
      const res = await api.getTreeHole()
      setKeywords(res.keywords || [])
    } catch (e) {
      console.error('Load tree hole error:', e)
    } finally {
      setLoading(false)
    }
  }

  const loadRecommendations = async () => {
    try {
      const res = await api.getMatchRecommendations()
      setRecommendations(res.recommendations || [])
    } catch (e) {
      console.error('Load recommendations error:', e)
    } finally {
      setLoadingRecs(false)
    }
  }

  const addKeyword = (tag: string) => {
    const clean = tag.trim().toLowerCase()
    if (clean && !keywords.includes(clean) && keywords.length < 50) {
      setKeywords([...keywords, clean])
    }
    setInputValue('')
  }

  const removeKeyword = (tag: string) => {
    setKeywords(keywords.filter((k) => k !== tag))
  }

  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      if (inputValue.trim()) {
        addKeyword(inputValue)
      }
    }
  }

  const handleSave = async () => {
    if (keywords.length < 3) {
      alert('请至少添加 3 个关键词')
      return
    }
    setSaving(true)
    try {
      await api.saveTreeHole(keywords)
      alert('保存成功！')
    } catch (e: any) {
      alert(e.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const handleFindMatches = async () => {
    if (keywords.length < 3) {
      alert('请先保存至少 3 个关键词')
      return
    }
    setMatching(true)
    setShowMatches(true)
    try {
      const res = await api.findMatches(80)
      setMatches(res.matches || [])
    } catch (e: any) {
      alert(e.message || '匹配失败')
    } finally {
      setMatching(false)
    }
  }

  const handleAddFriend = async (targetUserId: number) => {
    try {
      await api.sendFriendRequest(targetUserId, '通过树洞匹配推荐')
      alert('已发送好友申请！')
    } catch (e: any) {
      alert(e.message || '添加失败')
    }
  }

  const handleAcceptRecommendation = async (recId: number) => {
    try {
      const res = await api.processRecommendation(recId, 'accept')
      if (res.friend_added) {
        setRecommendations((prev) => prev.filter((r) => r.id !== recId))
        alert('已添加为好友！')
      }
    } catch (e: any) {
      alert(e.message || '操作失败')
    }
  }

  const handleRejectRecommendation = async (recId: number) => {
    try {
      await api.processRecommendation(recId, 'reject')
      setRecommendations((prev) => prev.filter((r) => r.id !== recId))
    } catch (e: any) {
      console.error(e)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen bg-gradient-to-br from-primary-50 via-accent-50/20 to-purple-50/20">
        <Sidebar />
        <main className="ml-16 flex-1 flex items-center justify-center">
          <div className="text-gray-500">加载中...</div>
        </main>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50/40 to-pink-50/30">
      <Sidebar />

      <main className="ml-16 flex-1 p-6 max-w-5xl mx-auto">
        {/* 标题区 */}
        <div className="mb-6 text-center">
          <div className="mb-2 flex items-center justify-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-200">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">树洞 · 心灵匹配</h1>
          </div>
          <p className="text-sm text-gray-500">
            写下你的兴趣、性格标签，AI 为你找到灵魂契合的基友
          </p>
        </div>

        {/* 收到的匹配推送 */}
        {recommendations.length > 0 && (
          <div className="mb-6 rounded-2xl border border-pink-200 bg-gradient-to-r from-pink-50 to-purple-50 p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <Heart className="h-5 w-5 text-pink-500" />
              <h2 className="text-sm font-bold text-gray-900">🎉 匹配推送</h2>
              <span className="rounded-full bg-pink-500 px-2 py-0.5 text-xs font-bold text-white">
                {recommendations.length}
              </span>
            </div>
            <div className="space-y-3">
              {recommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-center gap-4 rounded-xl bg-white/80 p-4"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-lg font-bold text-white shadow">
                    {(rec.user?.nickname || rec.user?.username || '?').charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-gray-900">
                        {rec.user?.nickname || rec.user?.username}
                      </h3>
                      <span className="rounded-full bg-pink-100 px-2 py-0.5 text-xs font-bold text-pink-600">
                        {rec.similarity}% 匹配
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-gray-500">
                      {rec.matched_keywords?.slice(0, 5).join(' · ')}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleAcceptRecommendation(rec.id)}
                      className="rounded-lg bg-gradient-to-r from-indigo-500 to-purple-600 px-4 py-2 text-xs font-semibold text-white shadow hover:shadow-md transition-all"
                    >
                      <UserPlus className="h-4 w-4 inline mr-1" />
                      加好友
                    </button>
                    <button
                      onClick={() => handleRejectRecommendation(rec.id)}
                      className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 关键词输入区 */}
        <div className="mb-6 rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-gray-900">
            <span>✨</span> 你的标签
            <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-normal text-indigo-600">
              {keywords.length}/50
            </span>
          </h2>

          {/* 预设标签 */}
          <div className="mb-4">
            <p className="mb-2 text-xs text-gray-500">快捷添加</p>
            <div className="flex flex-wrap gap-2">
              {PRESET_TAGS.map(({ icon: Icon, label, tag }) => {
                const active = keywords.includes(tag.toLowerCase())
                return (
                  <button
                    key={tag}
                    onClick={() => active ? removeKeyword(tag.toLowerCase()) : addKeyword(tag)}
                    className={cn(
                      'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-200',
                      active
                        ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-md scale-95'
                        : 'bg-gray-100 text-gray-700 hover:bg-indigo-100 hover:text-indigo-700'
                    )}
                  >
                    <Icon className="h-3 w-3" />
                    {label}
                    {active && <X className="h-3 w-3" />}
                  </button>
                )
              })}
            </div>
          </div>

          {/* 自定义输入 */}
          <div className="mb-4">
            <p className="mb-2 text-xs text-gray-500">自定义标签（回车或逗号添加）</p>
            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="输入关键词，按回车添加..."
                className="flex-1 rounded-xl border border-indigo-200 bg-indigo-50/50 px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 outline-none transition-all focus:border-indigo-400 focus:bg-white"
              />
              <button
                onClick={() => inputValue.trim() && addKeyword(inputValue)}
                className="rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-600 transition-colors"
              >
                添加
              </button>
            </div>
          </div>

          {/* 当前标签展示 */}
          <div className="mb-4 min-h-[60px] rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/30 p-4">
            {keywords.length === 0 ? (
              <p className="text-center text-sm text-gray-400 py-4">
                点击上方预设标签或输入自定义关键词
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {keywords.map((keyword) => (
                  <span
                    key={keyword}
                    className="group flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-purple-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm transition-all hover:shadow-md"
                  >
                    {keyword}
                    <button
                      onClick={() => removeKeyword(keyword)}
                      className="ml-1 rounded-full bg-white/20 p-0.5 hover:bg-white/40 transition-colors"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 操作按钮 */}
          <div className="flex gap-3">
            <button
              onClick={handleSave}
              disabled={saving || keywords.length < 3}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-700 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-200 transition-all hover:shadow-xl hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:translate-y-0"
            >
              {saving ? (
                <>保存中...</>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  保存我的标签
                </>
              )}
            </button>

            <button
              onClick={handleFindMatches}
              disabled={matching || keywords.length < 3}
              className="flex items-center gap-2 rounded-xl border-2 border-pink-300 bg-gradient-to-r from-pink-50 to-purple-50 px-6 py-3 text-sm font-bold text-pink-600 shadow transition-all hover:border-pink-400 hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {matching ? (
                <>搜索中...</>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  寻找匹配基友
                </>
              )}
            </button>
          </div>
          {keywords.length < 3 && keywords.length > 0 && (
            <p className="mt-2 text-xs text-gray-400">再添加 {3 - keywords.length} 个标签即可开启匹配</p>
          )}
        </div>

        {/* 词云展示 */}
        {keywords.length > 0 && (
          <div className="mb-6 rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-gray-900">
              <span>🌈</span> 你的词云
            </h2>
            <WordCloud keywords={keywords} />
          </div>
        )}

        {/* 匹配结果 */}
        {showMatches && (
          <div className="rounded-2xl border border-purple-200 bg-gradient-to-b from-purple-50 to-pink-50/50 p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
                <Heart className="h-5 w-5 text-pink-500" />
                匹配结果
                <span className="ml-2 rounded-full bg-pink-100 px-2 py-0.5 text-xs font-normal text-pink-600">
                  {matches.length} 位基友
                </span>
              </h2>
              <button
                onClick={() => setShowMatches(false)}
                className="text-xs text-gray-500 hover:text-gray-700"
              >
                收起
              </button>
            </div>

            {matching ? (
              <div className="flex items-center justify-center py-12">
                <div className="flex flex-col items-center gap-3">
                  <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
                  <p className="text-sm text-gray-500">正在分析关键词相似度...</p>
                </div>
              </div>
            ) : matches.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="mb-4 text-5xl">🔍</div>
                <h3 className="mb-2 text-lg font-semibold text-gray-900">暂无匹配</h3>
                <p className="text-sm text-gray-500 max-w-sm">
                  目前没有与你相似度达到 80% 的用户。<br />
                  试试添加更多独特的标签，或者稍后再来~
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {matches.map((match) => (
                  <div
                    key={match.user_id}
                    className="flex items-start gap-4 rounded-2xl border border-purple-200 bg-white/80 p-5 shadow-sm transition-all hover:shadow-md"
                  >
                    {/* 头像 */}
                    <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-xl font-bold text-white shadow-lg">
                      {(match.user?.nickname || match.user?.username || '?').charAt(0).toUpperCase()}
                    </div>

                    {/* 信息 */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 flex-wrap">
                        <h3 className="font-bold text-gray-900">
                          {match.user?.nickname || match.user?.username}
                        </h3>
                        {/* 匹配度徽章 */}
                        <div className="flex items-center gap-1 rounded-full bg-gradient-to-r from-pink-500 to-purple-600 px-3 py-1">
                          <Heart className="h-3 w-3 text-white" />
                          <span className="text-xs font-bold text-white">{match.similarity}%</span>
                        </div>
                        {/* 在线状态 */}
                        <span className={cn(
                          'flex items-center gap-1 rounded-full px-2 py-0.5 text-xs',
                          match.user?.online_status === 'online'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-500'
                        )}>
                          <span className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            match.user?.online_status === 'online' ? 'bg-green-500' : 'bg-gray-400'
                          )} />
                          {match.user?.online_status === 'online' ? '在线' : '离线'}
                        </span>
                      </div>

                      {match.user?.signature && (
                        <p className="mt-1 text-sm text-gray-500 truncate">
                          "{match.user.signature}"
                        </p>
                      )}

                      {/* 共同关键词 */}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {match.keywords.slice(0, 8).map((k: string) => {
                          const isCommon = keywords.includes(k)
                          return (
                            <span
                              key={k}
                              className={cn(
                                'rounded-full px-2 py-0.5 text-xs font-medium',
                                isCommon
                                  ? 'bg-gradient-to-r from-pink-100 to-purple-100 text-pink-700 border border-pink-200'
                                  : 'bg-gray-100 text-gray-600'
                              )}
                            >
                              {k}
                              {isCommon && ' ✓'}
                            </span>
                          )
                        })}
                      </div>
                    </div>

                    {/* 操作 */}
                    <div className="flex flex-col gap-2 flex-shrink-0">
                      <button
                        onClick={() => handleAddFriend(match.user_id)}
                        className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-700 px-4 py-2 text-xs font-semibold text-white shadow hover:shadow-md transition-all"
                      >
                        <UserPlus className="h-4 w-4" />
                        加好友
                      </button>
                      <button
                        onClick={() => navigate(`/profile/${match.user_id}`)}
                        className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        查看资料
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {matches.length > 0 && (
              <p className="mt-4 text-center text-xs text-gray-400">
                💡 相似度基于关键词的 Jaccard 相似系数计算，80% 以上即为高度匹配
              </p>
            )}
          </div>
        )}

        {/* 说明 */}
        <div className="mt-6 rounded-2xl border border-gray-200 bg-gray-50/50 p-5">
          <h3 className="mb-2 text-sm font-semibold text-gray-700">📖 如何使用树洞</h3>
          <ol className="space-y-1.5 text-xs text-gray-600">
            <li>1. 添加你感兴趣的 <strong>标签</strong>（至少 3 个，最多 50 个）</li>
            <li>2. 点击 <strong>保存我的标签</strong>，你的数据将被用于匹配</li>
            <li>3. 点击 <strong>寻找匹配基友</strong>，系统会找出与你标签相似度 ≥80% 的用户</li>
            <li>4. 点击 <strong>加好友</strong>，开启你们的社交之旅</li>
            <li>5. 当其他用户与你匹配时，你会收到 <strong>匹配推送</strong> 通知</li>
          </ol>
        </div>
      </main>
    </div>
  )
}
