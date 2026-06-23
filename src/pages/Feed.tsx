import { useState, useEffect } from 'react'
import { useAuthStore } from '@/store/authStore'
import { Sidebar } from '@/components/Sidebar'
import { api } from '@/services/api'
import {
  Camera,
  Heart,
  MessageCircle,
  Share2,
  MoreHorizontal,
  Send,
  Image,
  Video,
  Smile,
  X,
  Clock,
  MapPin,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface FeedItem {
  id: number
  userId: number
  username: string
  nickname: string
  avatar: string | null
  content: string
  images: string[]
  video: string | null
  location: string | null
  createdAt: string
  likes: number
  comments: Array<{ id: number; userId: number; username: string; nickname: string; content: string; createdAt: string }>
  liked: boolean
}

export default function FeedPage() {
  const user = useAuthStore((s) => s.user)
  const [feeds, setFeeds] = useState<FeedItem[]>([])
  const [showPostModal, setShowPostModal] = useState(false)
  const [postContent, setPostContent] = useState('')
  const [postImages, setPostImages] = useState<string[]>([])
  const [postLocation, setPostLocation] = useState('')
  const [commentInput, setCommentInput] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    loadFeeds()
  }, [])

  const loadFeeds = async () => {
    try {
      setLoading(true)
      const data = await api.getFeeds()
      setFeeds(data)
    } catch (e) {
      console.error('Load feeds error:', e)
    } finally {
      setLoading(false)
    }
  }

  const handleLike = async (feedId: number) => {
    try {
      const result = await api.likeFeed(feedId)
      setFeeds(prev => prev.map(feed => {
        if (feed.id === feedId) {
          return {
            ...feed,
            liked: result.liked,
            likes: result.liked ? feed.likes + 1 : feed.likes - 1,
          }
        }
        return feed
      }))
    } catch (e) {
      console.error('Like error:', e)
    }
  }

  const handleComment = async (feedId: number) => {
    const content = commentInput[feedId]
    if (!content?.trim()) return
    
    try {
      const newComment = await api.addComment(feedId, content)
      setFeeds(prev => prev.map(feed => {
        if (feed.id === feedId) {
          return {
            ...feed,
            comments: [...feed.comments, {
              ...newComment,
              createdAt: newComment.createdAt || new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
            }],
          }
        }
        return feed
      }))
      setCommentInput(prev => ({ ...prev, [feedId]: '' }))
    } catch (e) {
      console.error('Comment error:', e)
    }
  }

  const handlePost = async () => {
    if (!postContent.trim() && postImages.length === 0) return
    
    try {
      await api.createFeed({
        content: postContent,
        images: postImages,
        location: postLocation || undefined,
      })
      
      setShowPostModal(false)
      setPostContent('')
      setPostImages([])
      setPostLocation('')
      loadFeeds()
    } catch (e: any) {
      console.error('Post error:', e)
      alert('发布失败: ' + (e?.detail || e?.message || '未知错误'))
    }
  }

  const handleImageUpload = async () => {
    // 模拟图片上传（实际项目中应该使用真实文件上传）
    const mockImage = `https://neeko-copilot.bytedance.net/api/text_to_image?prompt=beautiful%20nature%20scenery&image_size=square&rand=${Math.random()}`
    if (postImages.length < 9) {
      setPostImages(prev => [...prev, mockImage])
    }
  }

  const removeImage = (index: number) => {
    setPostImages(prev => prev.filter((_, i) => i !== index))
  }

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp)
    return date.toLocaleString('zh-CN', { 
      month: '2-digit', 
      day: '2-digit', 
      hour: '2-digit', 
      minute: '2-digit' 
    })
  }

  if (loading) {
    return (
      <div className="flex min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
        <Sidebar />
        <main className="ml-16 flex-1 flex items-center justify-center">
          <div className="text-gray-500">加载中...</div>
        </main>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <Sidebar />
      
      <main className="ml-16 flex-1 max-w-2xl mx-auto p-6">
        {/* 发布按钮 */}
        <div className="mb-6 rounded-2xl bg-white shadow-lg p-4">
          <button
            onClick={() => setShowPostModal(true)}
            className="w-full flex items-center gap-4 rounded-xl border-2 border-dashed border-gray-200 p-4 hover:border-purple-300 hover:bg-purple-50/50 transition-all"
          >
            <div className="h-12 w-12 rounded-full bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center">
              <Camera className="h-6 w-6 text-white" />
            </div>
            <span className="text-left">
              <p className="text-gray-700 font-medium">分享新鲜事...</p>
              <p className="text-xs text-gray-400">发布图片、视频或心情</p>
            </span>
          </button>
        </div>

        {/* 动态列表 */}
        <div className="space-y-6">
          {feeds.length > 0 ? (
            feeds.map((feed) => (
              <div key={feed.id} className="rounded-2xl bg-white shadow-lg overflow-hidden">
                {/* 用户信息 */}
                <div className="flex items-center gap-4 p-4">
                  <div className="h-12 w-12 rounded-full bg-gradient-to-br from-gray-600 to-gray-800 flex items-center justify-center text-white font-bold">
                    {feed.avatar ? (
                      <img src={feed.avatar} alt="" className="h-full w-full rounded-full object-cover" />
                    ) : (
                      feed.nickname.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="flex-1">
                    <h3 className="font-bold text-gray-900">{feed.nickname}</h3>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <Clock className="h-3 w-3" />
                      {formatTime(feed.createdAt)}
                      {feed.location && (
                        <>
                          <span>·</span>
                          <MapPin className="h-3 w-3" />
                          {feed.location}
                        </>
                      )}
                    </div>
                  </div>
                  <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
                    <MoreHorizontal className="h-5 w-5 text-gray-500" />
                  </button>
                </div>

                {/* 内容 */}
                {feed.content && (
                  <div className="px-4 pb-4">
                    <p className="text-gray-700 leading-relaxed">{feed.content}</p>
                  </div>
                )}

                {/* 图片/视频 */}
                {feed.images.length > 0 && (
                  <div className={cn(
                    'grid gap-1 px-4 pb-4',
                    feed.images.length === 1 && 'grid-cols-1',
                    feed.images.length === 2 && 'grid-cols-2',
                    feed.images.length >= 3 && 'grid-cols-3'
                  )}>
                    {feed.images.map((img, idx) => (
                      <div key={idx} className="relative aspect-square rounded-xl overflow-hidden">
                        <img
                          src={img}
                          alt={`图片${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {feed.video && (
                  <div className="px-4 pb-4">
                    <div className="relative aspect-video rounded-xl overflow-hidden bg-gray-900">
                      <video
                        src={feed.video}
                        controls
                        className="w-full h-full"
                      />
                    </div>
                  </div>
                )}

                {/* 互动栏 */}
                <div className="px-4 py-3 border-t border-gray-100">
                  <div className="flex items-center justify-between">
                    <button
                      onClick={() => handleLike(feed.id)}
                      className={cn(
                        'flex items-center gap-2 px-4 py-2 rounded-full transition-all',
                        feed.liked
                          ? 'bg-red-50 text-red-500'
                          : 'hover:bg-gray-100 text-gray-600'
                      )}
                    >
                      <Heart className={cn(
                        'h-5 w-5',
                        feed.liked && 'fill-current'
                      )} />
                      <span className="text-sm font-medium">{feed.likes}</span>
                    </button>
                    <button className="flex items-center gap-2 px-4 py-2 rounded-full hover:bg-gray-100 text-gray-600 transition-all">
                      <MessageCircle className="h-5 w-5" />
                      <span className="text-sm font-medium">{feed.comments.length} 评论</span>
                    </button>
                    <button className="flex items-center gap-2 px-4 py-2 rounded-full hover:bg-gray-100 text-gray-600 transition-all">
                      <Share2 className="h-5 w-5" />
                      <span className="text-sm font-medium">分享</span>
                    </button>
                  </div>
                </div>

                {/* 评论区 */}
                {feed.comments.length > 0 && (
                  <div className="px-4 pb-4">
                    <div className="space-y-3">
                      {feed.comments.map((comment) => (
                        <div key={comment.id} className="flex gap-2">
                          <div className="h-6 w-6 rounded-full bg-gradient-to-br from-gray-500 to-gray-700 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                            {comment.nickname.charAt(0).toUpperCase()}
                          </div>
                          <div className="flex-1">
                            <span className="font-semibold text-gray-900 mr-1">{comment.nickname}</span>
                            <span className="text-gray-700">{comment.content}</span>
                            <span className="text-xs text-gray-400 ml-2">
                              {formatTime(comment.createdAt)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 评论输入 */}
                <div className="px-4 pb-4">
                  <div className="flex items-center gap-3">
                    <input
                      type="text"
                      value={commentInput[feed.id] || ''}
                      onChange={(e) => setCommentInput(prev => ({ ...prev, [feed.id]: e.target.value }))}
                      onKeyDown={(e) => e.key === 'Enter' && handleComment(feed.id)}
                      placeholder="写下你的评论..."
                      className="flex-1 rounded-full bg-gray-100 px-4 py-2 text-sm outline-none focus:bg-gray-200 transition-colors"
                    />
                    <button
                      onClick={() => handleComment(feed.id)}
                      className="rounded-full bg-purple-600 px-4 py-2 text-white hover:bg-purple-700 transition-colors"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-16">
              <Camera className="h-16 w-16 mx-auto mb-4 text-gray-300" />
              <p className="text-gray-500">还没有动态，发布第一条吧！</p>
            </div>
          )}
        </div>

        {/* 发布动态弹窗 */}
        {showPostModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white overflow-hidden shadow-2xl">
              {/* 标题栏 */}
              <div className="flex items-center justify-between p-4 border-b">
                <h2 className="text-lg font-bold text-gray-900">发布动态</h2>
                <button onClick={() => setShowPostModal(false)} className="p-2 hover:bg-gray-100 rounded-lg">
                  <X className="h-5 w-5 text-gray-500" />
                </button>
              </div>

              {/* 用户信息 */}
              <div className="flex items-center gap-3 p-4">
                <div className="h-10 w-10 rounded-full bg-gradient-to-br from-gray-600 to-gray-800 flex items-center justify-center text-white font-bold">
                  {user?.avatar ? (
                    <img src={user.avatar} alt="" className="h-full w-full rounded-full object-cover" />
                  ) : (
                    (user?.nickname || user?.username || 'U').charAt(0).toUpperCase()
                  )}
                </div>
                <span className="font-semibold text-gray-900">{user?.nickname || user?.username}</span>
              </div>

              {/* 内容输入 */}
              <div className="p-4">
                <textarea
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  placeholder="分享你的心情..."
                  rows={4}
                  className="w-full resize-none outline-none text-gray-700 placeholder-gray-400"
                />
              </div>

              {/* 图片上传 */}
              <div className="px-4 pb-4">
                <div className="grid grid-cols-3 gap-2">
                  {postImages.map((img, idx) => (
                    <div key={idx} className="relative aspect-square rounded-xl overflow-hidden">
                      <img src={img} alt="" className="w-full h-full object-cover" />
                      <button
                        onClick={() => removeImage(idx)}
                        className="absolute top-1 right-1 h-6 w-6 rounded-full bg-black/50 flex items-center justify-center"
                      >
                        <X className="h-4 w-4 text-white" />
                      </button>
                    </div>
                  ))}
                  {postImages.length < 9 && (
                    <button
                      onClick={handleImageUpload}
                      className="aspect-square rounded-xl border-2 border-dashed border-gray-300 flex items-center justify-center hover:border-purple-400 hover:bg-purple-50/50 transition-all"
                    >
                      <Image className="h-8 w-8 text-gray-400" />
                    </button>
                  )}
                </div>
              </div>

              {/* 位置 */}
              <div className="px-4 pb-4">
                <div className="flex items-center gap-2 rounded-full bg-gray-100 px-4 py-2">
                  <MapPin className="h-4 w-4 text-gray-500" />
                  <input
                    type="text"
                    value={postLocation}
                    onChange={(e) => setPostLocation(e.target.value)}
                    placeholder="添加位置..."
                    className="flex-1 bg-transparent outline-none text-sm text-gray-700 placeholder-gray-400"
                  />
                </div>
              </div>

              {/* 工具栏 */}
              <div className="flex items-center gap-4 px-4 pb-4">
                <button className="flex items-center gap-2 text-gray-500 hover:text-purple-500 transition-colors">
                  <Image className="h-5 w-5" />
                  <span className="text-sm">图片</span>
                </button>
                <button className="flex items-center gap-2 text-gray-500 hover:text-purple-500 transition-colors">
                  <Video className="h-5 w-5" />
                  <span className="text-sm">视频</span>
                </button>
                <button className="flex items-center gap-2 text-gray-500 hover:text-purple-500 transition-colors">
                  <Smile className="h-5 w-5" />
                  <span className="text-sm">表情</span>
                </button>
              </div>

              {/* 发布按钮 */}
              <div className="px-4 pb-4">
                <button
                  onClick={handlePost}
                  disabled={!postContent.trim() && postImages.length === 0}
                  className="w-full rounded-xl bg-gradient-to-r from-purple-500 to-pink-600 py-3 text-white font-bold shadow-lg hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  发布
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
