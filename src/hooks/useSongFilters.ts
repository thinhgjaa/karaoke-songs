import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { sortSongs, type SongSort } from '../lib/songs'
import { matchesSearch } from '../lib/text'
import type { Song } from '../lib/types'

export const SORT_OPTIONS: { value: SongSort; label: string }[] = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'oldest', label: 'Cũ nhất' },
  { value: 'most-sung', label: '🔥 Hát nhiều nhất' },
  { value: 'least-recently-sung', label: '🕰️ Lâu rồi chưa hát' },
  { value: 'recently-sung', label: '🕒 Mới hát gần đây' },
  { value: 'title-asc', label: 'Tên A → Z' },
  { value: 'title-desc', label: 'Tên Z → A' },
  { value: 'rating-desc', label: 'Sao cao → thấp' },
  { value: 'rating-asc', label: 'Sao thấp → cao' },
]

export type FilterKey = 'q' | 'artist' | 'genre' | 'mood' | 'duet' | 'rating' | 'sort'

export interface SongFilterValues {
  search: string
  artist: string
  genre: string
  mood: string
  duet: string
  minRating: number
  sort: SongSort
}

/** Bộ lọc + sắp xếp danh sách bài hát, lưu trên URL (bookmark/chia sẻ được). */
export function useSongFilters(songs: Song[]) {
  const [searchParams, setSearchParams] = useSearchParams()

  const rawSort = searchParams.get('sort') ?? 'newest'
  const filters: SongFilterValues = {
    search: searchParams.get('q') ?? '',
    artist: searchParams.get('artist') ?? '',
    genre: searchParams.get('genre') ?? '',
    mood: searchParams.get('mood') ?? '',
    duet: searchParams.get('duet') ?? '',
    minRating: Number(searchParams.get('rating') ?? '0') || 0,
    sort: SORT_OPTIONS.some((o) => o.value === rawSort) ? (rawSort as SongSort) : 'newest',
  }

  const setFilter = useCallback(
    (key: FilterKey, value: string | number) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          const str = String(value)
          if (!str || str === '0') next.delete(key)
          else next.set(key, str)
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  /** Bấm vào tag trên card: bật lọc theo tag đó, bấm lần nữa thì tắt. */
  const toggleFilter = useCallback(
    (key: FilterKey, value: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (prev.get(key) === value) next.delete(key)
          else next.set(key, value)
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const clearFilters = useCallback(() => setSearchParams({}, { replace: true }), [setSearchParams])

  const hasActiveFilters = Boolean(
    filters.search || filters.artist || filters.genre || filters.mood || filters.duet || filters.minRating > 0,
  )

  const { search, artist, genre, mood, duet, minRating, sort } = filters
  const filtered = useMemo(() => {
    const list = songs.filter((song) => {
      const artistNames = song.artists.map((a) => a.name).join(' ')
      if (!matchesSearch(`${song.title} ${artistNames}`, search)) return false
      if (artist && !song.artists.some((a) => a.id === artist)) return false
      if (genre && !song.genres.some((g) => g.id === genre)) return false
      if (mood && !song.moods.some((m) => m.id === mood)) return false
      if (duet === 'duet' && !song.is_duet) return false
      if (duet === 'solo' && song.is_duet) return false
      if (minRating > 0 && song.rating < minRating) return false
      return true
    })
    return sortSongs(list, sort)
  }, [songs, search, artist, genre, mood, duet, minRating, sort])

  return { filters, filtered, setFilter, toggleFilter, clearFilters, hasActiveFilters }
}
