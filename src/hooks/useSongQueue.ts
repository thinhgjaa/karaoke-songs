import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Song } from '../lib/types'

const QUEUE_STORAGE_KEY = 'karaoke_song_queue'

function loadQueue(): string[] {
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** Danh sách chờ hát (lưu localStorage), trả về cả danh sách bài đã map sẵn. */
export function useSongQueue(songs: Song[]) {
  const [queueIds, setQueueIds] = useState<string[]>(loadQueue)

  useEffect(() => {
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queueIds))
    } catch {
      /* ignore quota errors */
    }
  }, [queueIds])

  const toggleQueue = useCallback((songId: string) => {
    setQueueIds((prev) => (prev.includes(songId) ? prev.filter((id) => id !== songId) : [...prev, songId]))
  }, [])

  const removeFromQueue = useCallback((songId: string) => {
    setQueueIds((prev) => prev.filter((id) => id !== songId))
  }, [])

  /** Đổi thứ tự bài trong hàng chờ (lên/xuống 1 bậc). */
  const moveInQueue = useCallback((songId: string, delta: -1 | 1) => {
    setQueueIds((prev) => {
      const idx = prev.indexOf(songId)
      const target = idx + delta
      if (idx < 0 || target < 0 || target >= prev.length) return prev
      const next = [...prev]
      const current = next[idx]!
      next[idx] = next[target]!
      next[target] = current
      return next
    })
  }, [])

  /** Di chuyển bài hát tới vị trí bất kỳ (dùng cho kéo thả và nút "Ưu tiên lên đầu"). */
  const moveToQueueIndex = useCallback((songId: string, targetIndex: number) => {
    setQueueIds((prev) => {
      const fromIndex = prev.indexOf(songId)
      const clamped = Math.max(0, Math.min(prev.length - 1, targetIndex))
      if (fromIndex < 0 || fromIndex === clamped) return prev
      const next = [...prev]
      const [moved] = next.splice(fromIndex, 1)
      if (moved === undefined) return prev
      next.splice(clamped, 0, moved)
      return next
    })
  }, [])

  const clearQueue = useCallback(() => setQueueIds([]), [])

  const replaceQueue = useCallback((ids: string[]) => setQueueIds(ids), [])

  const queueIdSet = useMemo(() => new Set(queueIds), [queueIds])

  const queuedSongs = useMemo(() => {
    const byId = new Map(songs.map((s) => [s.id, s]))
    return queueIds.flatMap((id) => {
      const found = byId.get(id)
      return found ? [found] : []
    })
  }, [queueIds, songs])

  return {
    queueIdSet,
    queuedSongs,
    toggleQueue,
    removeFromQueue,
    moveInQueue,
    moveToQueueIndex,
    replaceQueue,
    clearQueue,
  }
}
