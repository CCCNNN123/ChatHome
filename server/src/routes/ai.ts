import express from 'express'
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth'

const router = express.Router()

// Rate limiting map (in production, use Redis)
const rateLimitMap = new Map<string, { count: number; resetTime: number }>()
const RATE_LIMIT = 20 // requests per minute
const RATE_WINDOW = 60000 // 1 minute in ms

function checkRateLimit(userId: string): boolean {
  const now = Date.now()
  const userLimit = rateLimitMap.get(userId)
  
  if (!userLimit || now > userLimit.resetTime) {
    rateLimitMap.set(userId, { count: 1, resetTime: now + RATE_WINDOW })
    return true
  }
  
  if (userLimit.count >= RATE_LIMIT) {
    return false
  }
  
  userLimit.count++
  return true
}

// Sensitive words filter
const sensitiveWords = ['spam', 'advertisement', 'xxx']

function containsSensitiveWords(text: string): string | null {
  const lower = text.toLowerCase()
  for (const word of sensitiveWords) {
    if (lower.includes(word)) {
      return word
    }
  }
  return null
}

router.post('/chat', authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const { message, knowledge_ids } = req.body
    const userId = req.user?.id

    if (!message) {
      return res.status(400).json({ detail: 'Message is required' })
    }

    // Rate limiting check
    if (!checkRateLimit(String(userId) || 'anonymous')) {
      return res.status(429).json({ detail: 'Too many requests. Please try again later.' })
    }

    // Sensitive words filter
    const matchedWord = containsSensitiveWords(message)
    if (matchedWord) {
      return res.status(400).json({ detail: `Message contains sensitive content: ${matchedWord}` })
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    })

    const deepseekResponse = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'user',
            content: message,
          },
        ],
        stream: true,
      }),
    })

    if (!deepseekResponse.ok) {
      const errorData = await deepseekResponse.json().catch(() => ({ error: 'AI API error' })) as { error?: string }
      res.write(`data: ${JSON.stringify({ error: errorData.error || 'AI chat failed' })}\n\n`)
      res.end()
      return
    }

    const reader = deepseekResponse.body?.getReader()
    if (!reader) {
      res.write(`data: ${JSON.stringify({ error: 'No response from AI' })}\n\n`)
      res.end()
      return
    }

    const decoder = new TextDecoder('utf-8')
    
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      const chunk = decoder.decode(value, { stream: true })
      const lines = chunk.split('\n')

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6)
          if (data === '[DONE]') continue
          try {
            const json = JSON.parse(data)
            const content = json.choices?.[0]?.delta?.content
            if (content) {
              res.write(`data: ${content}\n\n`)
            }
          } catch {
            continue
          }
        }
      }
    }

    res.write('data: [DONE]\n\n')
    res.end()
  } catch (error: any) {
    console.error('AI chat error:', error)
    res.status(500).json({ detail: 'AI chat failed' })
  }
})

export default router
