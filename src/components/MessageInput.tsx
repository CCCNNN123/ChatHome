import { Send, Loader2, Paperclip, X, Reply } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useState, useRef, useEffect } from 'react'
import type { Message } from '@/types'

interface MessageInputProps {
  value: string
  onChange: (v: string) => void
  onSend: () => void
  onFileSend?: (file: File) => void
  onTyping?: () => void
  disabled?: boolean
  placeholder?: string
  replyTo?: Message | null
  onClearReply?: () => void
}

export function MessageInput({
  value,
  onChange,
  onSend,
  onFileSend,
  onTyping,
  disabled,
  placeholder = '输入消息...',
  replyTo,
  onClearReply,
}: MessageInputProps) {
  const [file, setFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!file) return
    if (onFileSend) {
      onFileSend(file)
      setFile(null)
    }
  }, [file, onFileSend])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (value.trim() && !disabled) onSend()
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value)
    if (onTyping) onTyping()
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) {
      setFile(f)
    }
  }

  const displayName = replyTo?.nickname || replyTo?.username || ''
  const replyPreview = replyTo?.file_name || (replyTo?.content || '').slice(0, 60)

  return (
    <div className="border-t border-gray-200/50 bg-white/60 backdrop-blur-xl p-3">
      {replyTo && (
        <div className="mb-2 flex items-center gap-2 rounded-xl border border-primary-200/60 bg-primary-50/70 px-3 py-2 text-sm">
          <Reply className="h-3.5 w-3.5 text-primary-500 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <span className="font-medium text-primary-700">回复 {displayName}</span>
            <p className="text-xs text-gray-500 truncate">{replyPreview}</p>
          </div>
          <button
            onClick={onClearReply}
            className="flex-shrink-0 text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <div className="flex items-center gap-2 rounded-2xl border border-gray-200/60 bg-white/80 px-4 py-2.5 focus-within:border-gray-400 focus-within:shadow-[0_0_15px_rgba(0,0,0,0.05)] transition-all duration-300">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-lg transition-all duration-200',
            disabled
              ? 'text-gray-300'
              : 'text-gray-500 hover:bg-gray-100 hover:text-gray-700'
          )}
        >
          <Paperclip className="h-4 w-4" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileSelect}
          style={{ display: 'none' }}
          accept="image/*,.pdf,.doc,.docx,.txt"
        />
        <input
          type="text"
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={placeholder}
          className="flex-1 bg-transparent text-sm text-gray-900 placeholder-gray-400 outline-none"
        />
        <button
          onClick={onSend}
          disabled={disabled || !value.trim()}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-lg transition-all duration-300',
            value.trim() && !disabled
              ? 'bg-gradient-to-r from-gray-800 to-gray-900 text-white shadow-[0_2px_8px_rgba(0,0,0,0.3)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.4)] hover:-translate-y-0.5'
              : 'bg-gray-200 text-gray-400 cursor-not-allowed'
          )}
        >
          {disabled ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  )
}
