import { cn } from '@/lib/utils'
import type { Message } from '@/types'
import { Paperclip, File, Image as ImageIcon, Reply, RotateCcw, User } from 'lucide-react'
import { Link } from 'react-router-dom'

interface ChatMessageProps {
  message: Message
  isOwn: boolean
  onReply?: (msg: Message) => void
  onRecall?: () => void
  children?: React.ReactNode
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso)
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

function FileBlock({ message }: { message: Message }) {
  const isImage = /\.(png|jpe?g|gif|webp|bmp)(\?.*)?$/i.test(message.file_url || '')
  const API_BASE = (import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:8000'
  const fileSrc = message.file_url?.startsWith('http')
    ? message.file_url
    : `${API_BASE}${message.file_url}`

  return (
    <div className="mt-2">
      {isImage ? (
        <img
          src={fileSrc}
          alt={message.file_name || 'image'}
          className="max-w-[240px] max-h-[280px] rounded-lg object-cover"
        />
      ) : (
        <a
          href={fileSrc}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 rounded-lg bg-black/10 dark:bg-white/10 px-3 py-2 text-sm hover:bg-black/20 transition-colors"
        >
          <File className="h-4 w-4 flex-shrink-0" />
          <span className="truncate max-w-[200px]">{message.file_name || '文件'}</span>
          <Paperclip className="h-3.5 w-3.5 opacity-60 flex-shrink-0" />
        </a>
      )}
    </div>
  )
}

const isRecalled = (msg: Message) => msg.message_type === 'recalled' || msg.content?.startsWith('(此消息已撤回)')

export function ChatMessage({ message, isOwn, onReply, onRecall, children }: ChatMessageProps) {
  const displayName = message.nickname || message.username
  const recalled = isRecalled(message)

  return (
    <div
      className={cn(
        'flex gap-3 animate-fade-in mb-4 group',
        isOwn ? 'flex-row-reverse' : 'flex-row'
      )}
    >
      {/* 头像 */}
      <Link
        to={`/profile/${message.user_id}`}
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-semibold transition-all hover:opacity-80',
          isOwn
            ? 'bg-gradient-to-br from-gray-700 to-gray-800 text-white shadow-[0_3px_10px_rgba(0,0,0,0.3)]'
            : 'bg-gradient-to-br from-gray-200 to-gray-300 text-gray-700'
        )}
        title={displayName}
      >
        {displayName.charAt(0).toUpperCase()}
      </Link>

      <div className={cn('flex flex-col max-w-[70%]', isOwn ? 'items-end' : 'items-start')}>
        {/* 用户名 & 时间 */}
        <div className="flex items-center gap-2 mb-1.5">
          <Link
            to={`/profile/${message.user_id}`}
            className="text-xs font-medium text-gray-700 hover:text-primary-600 transition-colors"
          >
            {displayName}
          </Link>
          <span className="text-xs text-gray-400">{formatTime(message.created_at)}</span>
        </div>

        <div className="relative flex items-end gap-1">
          {/* 回复/撤回按钮：悬停显示 */}
          {onReply && !recalled && (
            <button
              onClick={() => onReply(message)}
              className={cn(
                'opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 h-7 w-7 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600',
                isOwn ? 'order-first flex' : 'flex'
              )}
              title="回复"
            >
              <Reply className="h-3.5 w-3.5" />
            </button>
          )}

          {onRecall && !recalled && (
            <button
              onClick={onRecall}
              className={cn(
                'opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 h-7 w-7 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600',
                isOwn ? 'flex' : 'flex'
              )}
              title="撤回消息"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}

          {/* 消息气泡 */}
          <div
            className={cn(
              'rounded-2xl px-4 py-3 text-sm leading-relaxed min-w-[40px]',
              recalled
                ? 'bg-gray-100 text-gray-400 italic border border-gray-200'
                : isOwn
                  ? 'rounded-tr-md bg-gradient-to-br from-gray-700 to-gray-800 text-white shadow-[0_4px_14px_rgba(0,0,0,0.25)]'
                  : 'rounded-tl-md bg-white/95 backdrop-blur-sm border border-gray-200 text-gray-800 shadow-[0_2px_8px_rgba(0,0,0,0.03)]'
            )}
          >
            {message.reply_message && !recalled && (
              <div
                className={cn(
                  'mb-2 rounded-lg border-l-2 px-2.5 py-1.5 text-xs',
                  isOwn
                    ? 'border-white/40 bg-white/10 text-white/80'
                    : 'border-gray-300 bg-gray-50 text-gray-600'
                )}
              >
                <div className="font-medium mb-0.5">{message.reply_message.username}</div>
                <p className="truncate opacity-90">
                  {message.reply_message.content.slice(0, 80)}
                </p>
              </div>
            )}
            {recalled ? (
              <p className="whitespace-pre-wrap break-words italic">
                {message.content || '(此消息已撤回)'}
              </p>
            ) : (
              <>
                {message.content && <p className="whitespace-pre-wrap break-words">{message.content}</p>}
                {message.file_url && <FileBlock message={message} />}
              </>
            )}
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}
