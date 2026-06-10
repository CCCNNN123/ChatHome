import { createClient, type RedisClientType } from 'redis'

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379'

export const redisClient: RedisClientType = createClient({
  url: redisUrl,
})

redisClient.on('error', (err) => {
  console.error('Redis Client Error:', err)
})

export async function connectRedis() {
  try {
    await redisClient.connect()
    console.log('Redis connected successfully')
  } catch (error) {
    console.error('Failed to connect to Redis:', error)
    throw error
  }
}

const MESSAGE_DUPLICATE_PREFIX = 'msg:dup:'
const MESSAGE_DUPLICATE_TTL = 86400

export async function isMessageDuplicate(messageId: string): Promise<boolean> {
  const key = `${MESSAGE_DUPLICATE_PREFIX}${messageId}`
  const exists = await redisClient.exists(key)
  return exists === 1
}

export async function markMessageProcessed(messageId: string): Promise<void> {
  const key = `${MESSAGE_DUPLICATE_PREFIX}${messageId}`
  await redisClient.setEx(key, MESSAGE_DUPLICATE_TTL, '1')
}

export async function removeMessageDuplicate(messageId: string): Promise<void> {
  const key = `${MESSAGE_DUPLICATE_PREFIX}${messageId}`
  await redisClient.del(key)
}

// Room membership caching
const USER_ROOMS_PREFIX = 'user:rooms:'
const USER_ROOMS_TTL = 604800 // 7 days

export async function addUserToRoomCache(userId: number, roomId: number): Promise<void> {
  const key = `${USER_ROOMS_PREFIX}${userId}`
  await redisClient.sAdd(key, String(roomId))
  await redisClient.expire(key, USER_ROOMS_TTL)
}

export async function removeUserFromRoomCache(userId: number, roomId: number): Promise<void> {
  const key = `${USER_ROOMS_PREFIX}${userId}`
  await redisClient.sRem(key, String(roomId))
}

export async function getUserRoomsFromCache(userId: number): Promise<number[]> {
  const key = `${USER_ROOMS_PREFIX}${userId}`
  const roomIds = await redisClient.sMembers(key)
  return roomIds.map(id => parseInt(id))
}

export async function clearUserRoomsCache(userId: number): Promise<void> {
  const key = `${USER_ROOMS_PREFIX}${userId}`
  await redisClient.del(key)
}

// Typing indicator caching
const TYPING_PREFIX = 'typing:'
const TYPING_TTL = 5

export async function setUserTyping(roomId: number, userId: number, username: string): Promise<void> {
  const key = `${TYPING_PREFIX}${roomId}`
  await redisClient.hSet(key, String(userId), JSON.stringify({ username, timestamp: Date.now() }))
  await redisClient.expire(key, TYPING_TTL)
}

export async function clearUserTyping(roomId: number, userId: number): Promise<void> {
  const key = `${TYPING_PREFIX}${roomId}`
  await redisClient.hDel(key, String(userId))
}

export async function getTypingUsers(roomId: number): Promise<Array<{ userId: number; username: string; timestamp: number }>> {
  const key = `${TYPING_PREFIX}${roomId}`
  const result = await redisClient.hGetAll(key)
  const users: Array<{ userId: number; username: string; timestamp: number }> = []
  
  for (const [userId, data] of Object.entries(result)) {
    try {
      const parsed = JSON.parse(data)
      users.push({ userId: parseInt(userId), username: parsed.username, timestamp: parsed.timestamp })
    } catch {
      continue
    }
  }
  
  return users
}