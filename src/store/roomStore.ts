import { create } from 'zustand'
import type { Room } from '@/types'

interface RoomState {
  rooms: Room[]
  currentRoomId: number | null
  onlineUsers: string[]
  unreadCounts: Map<number, number>
  setRooms: (rooms: Room[]) => void
  addRoom: (room: Room) => void
  removeRoom: (id: number) => void
  setCurrentRoom: (id: number | null) => void
  setOnlineUsers: (users: string[]) => void
  addOnlineUser: (username: string) => void
  removeOnlineUser: (username: string) => void
  incrementUnread: (roomId: number) => void
  clearUnread: (roomId: number) => void
  getUnreadCount: (roomId: number) => number
}

export const useRoomStore = create<RoomState>((set, get) => ({
  rooms: [],
  currentRoomId: null,
  onlineUsers: [],
  unreadCounts: new Map(),
  setRooms: (rooms) => set({ rooms }),
  addRoom: (room) => set((s) => ({ rooms: [...s.rooms, room] })),
  removeRoom: (id) => set((s) => ({ rooms: s.rooms.filter((r) => r.id !== id) })),
  setCurrentRoom: (id) => {
    set({ currentRoomId: id })
    if (id !== null) {
      const newCounts = new Map(get().unreadCounts)
      newCounts.delete(id)
      set({ unreadCounts: newCounts })
    }
  },
  setOnlineUsers: (users) => set({ onlineUsers: users }),
  addOnlineUser: (username) => set((s) => ({ onlineUsers: [...s.onlineUsers, username] })),
  removeOnlineUser: (username) => set((s) => ({ onlineUsers: s.onlineUsers.filter((u) => u !== username) })),
  incrementUnread: (roomId) => {
    const newCounts = new Map(get().unreadCounts)
    newCounts.set(roomId, (newCounts.get(roomId) || 0) + 1)
    set({ unreadCounts: newCounts })
  },
  clearUnread: (roomId) => {
    const newCounts = new Map(get().unreadCounts)
    newCounts.delete(roomId)
    set({ unreadCounts: newCounts })
  },
  getUnreadCount: (roomId) => {
    return get().unreadCounts.get(roomId) || 0
  },
}))