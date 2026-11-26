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

  const clearQueue = useCallback(() => setQueueIds([]), [])

  const queueIdSet = useMemo(() => new Set(queueIds), [queueIds])

  const queuedSongs = useMemo(() => {
    const byId = new Map(songs.map((s) => [s.id, s]))
    return queueIds.flatMap((id) => {
      const found = byId.get(id)
      return found ? [found] : []
    })
  }, [queueIds, songs])

  return { queueIdSet, queuedSongs, toggleQueue, removeFromQueue, clearQueue }
}
