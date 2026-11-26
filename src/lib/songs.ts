import { capitalizeWords } from './text'
import type { Song, SongInput, Tag } from './types'

export type SongSort =
  | 'newest'
  | 'oldest'
  | 'most-sung'
  | 'least-recently-sung'
  | 'recently-sung'
  | 'title-asc'
  | 'title-desc'
  | 'rating-desc'
  | 'rating-asc'

const titleCollator = new Intl.Collator('vi', { sensitivity: 'base' })

export function sortSongs(songs: Song[], sort: SongSort): Song[] {
  const copy = [...songs]

  switch (sort) {
    case 'oldest':
      return copy.sort((a, b) => a.created_at.localeCompare(b.created_at))
    case 'most-sung':
      return copy.sort(
        (a, b) =>
          b.sung_count - a.sung_count ||
          (b.last_sung_at ?? '').localeCompare(a.last_sung_at ?? '') ||
          titleCollator.compare(a.title, b.title),
      )
    case 'least-recently-sung':
      // Ưu tiên bài chưa hát lần nào (cũ hơn đứng trước), sau đó tới bài hát cách đây lâu nhất
      return copy.sort((a, b) => {
        if (a.last_sung_at === null && b.last_sung_at === null) {
          return a.created_at.localeCompare(b.created_at)
        }
        if (a.last_sung_at === null) return -1
        if (b.last_sung_at === null) return 1
        return a.last_sung_at.localeCompare(b.last_sung_at) || titleCollator.compare(a.title, b.title)
      })
    case 'recently-sung':
      // Bài mới hát gần đây đứng đầu, bài chưa hát bao giờ xếp cuối
      return copy.sort((a, b) => {
        if (a.last_sung_at === null && b.last_sung_at === null) {
          return b.created_at.localeCompare(a.created_at)
        }
        if (a.last_sung_at === null) return 1
        if (b.last_sung_at === null) return -1
        return b.last_sung_at.localeCompare(a.last_sung_at) || titleCollator.compare(a.title, b.title)
      })
    case 'title-asc':
      return copy.sort((a, b) => titleCollator.compare(a.title, b.title))
    case 'title-desc':
      return copy.sort((a, b) => titleCollator.compare(b.title, a.title))
    case 'rating-desc':
      return copy.sort((a, b) => b.rating - a.rating || titleCollator.compare(a.title, b.title))
    case 'rating-asc':
      return copy.sort((a, b) => a.rating - b.rating || titleCollator.compare(a.title, b.title))
    case 'newest':
    default:
      return copy.sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
}

/** Định dạng thời điểm hát gần nhất thành chuỗi tiếng Việt ngắn gọn ("Vừa hát", "3 ngày trước"…). */
export function formatRelativeSungTime(iso: string | null): string {
  if (!iso) return 'Chưa hát lần nào'
  const diffMs = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'Vừa hát xong'

  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 60) return `${minutes} phút trước`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} giờ trước`

  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} ngày trước`

  const months = Math.floor(days / 30)
  if (months < 12) return `${months} tháng trước`

  const years = Math.floor(days / 365)
  return `${years} năm trước`
}

function pickTags(tags: Tag[], ids: string[]): Tag[] {
  return tags.filter((t) => ids.includes(t.id))
}

/** Dựng object bài hát cho list từ input + cache tag, giữ nguyên thống kê lịch sử hát nếu có. */
export function songFromInput(
  id: string,
  created_at: string,
  input: SongInput,
  artists: Tag[],
  genres: Tag[],
  moods: Tag[],
  prevStats?: Pick<Song, 'sung_count' | 'last_sung_at'>,
): Song {
  return {
    id,
    created_at,
    title: capitalizeWords(input.title),
    youtube_url: input.youtube_url.trim(),
    lyrics: input.lyrics,
    notes: input.notes,
    rating: input.rating,
    is_duet: input.is_duet,
    sung_count: prevStats?.sung_count ?? 0,
    last_sung_at: prevStats?.last_sung_at ?? null,
    artists: pickTags(artists, input.artistIds),
    genres: pickTags(genres, input.genreIds),
    moods: pickTags(moods, input.moodIds),
  }
}

/** Đồng bộ tag trên bài hát với cache — gỡ tag đã xóa, cập nhật tên mới. */
export function syncSongTags(song: Song, artists: Tag[], genres: Tag[], moods: Tag[]): Song {
  const mapTags = (current: Tag[], pool: Tag[]) =>
    current.flatMap((t) => {
      const fresh = pool.find((x) => x.id === t.id)
      return fresh ? [fresh] : []
    })

  return {
    ...song,
    artists: mapTags(song.artists, artists),
    genres: mapTags(song.genres, genres),
    moods: mapTags(song.moods, moods),
  }
}
