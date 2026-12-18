import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import type { Room } from '@lunchsync/contracts'

export function useRealtime(roomId: string) {
  const [live, setLive] = useState(false)
  const [revision, setRevision] = useState(0)
  const [reminder, setReminder] = useState<string>()
  const refresh = useCallback(() => setRevision((v) => v + 1), [])

  useEffect(() => {
    const socket = io({ withCredentials: true, forceNew: true })
    let subscribed = false
    let timer: ReturnType<typeof setTimeout> | undefined
    function invalidate() {
      if (!timer)
        timer = setTimeout(() => {
          refresh()
          timer = undefined
        }, 80)
    }
    socket.on('connect', () => {
      const current = socket.id
      socket.timeout(3000).emit('joinRoom', roomId, (error: Error | null, response?: { ok: boolean }) => {
        if (socket.id !== current) return
        subscribed = !error && !!response?.ok
        setLive(subscribed)
        invalidate()
      })
    })
    socket.on('disconnect', () => {
      subscribed = false
      setLive(false)
    })
    socket.on('payment.reminder', (notice: { roomId: string; amountDue: string }) => {
      if (notice.roomId === roomId) setReminder(notice.amountDue)
    })
    socket.on('payment.statusChanged', () => setReminder(undefined))
    socket.onAny(invalidate)
    const poll = setInterval(() => {
      if (!subscribed && !document.hidden) invalidate()
    }, 1500)
    window.addEventListener('focus', invalidate)
    return () => {
      window.removeEventListener('focus', invalidate)
      clearInterval(poll)
      clearTimeout(timer)
      socket.offAny(invalidate)
      socket.removeAllListeners()
      socket.disconnect()
    }
  }, [roomId, refresh])

  return { live, revision, refresh, reminder, dismiss: () => setReminder(undefined) }
}

interface RoomModel {
  room: Room
  base: string
  now: number
  revision: number
  refresh: () => void
  nameOf: (participantId: string) => string
}

export const RoomContext = createContext<RoomModel | null>(null)
export function useRoom() {
  const value = useContext(RoomContext)
  if (!value) throw new Error('Phòng chưa sẵn sàng')
  return value
}
