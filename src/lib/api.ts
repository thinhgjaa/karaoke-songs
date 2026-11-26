import { supabase } from './supabase'
import { capitalizeWords } from './text'
import type { Song, SongInput, Tag } from './types'

export type TagTable = 'artists' | 'genres' | 'moods'

interface SongRow {
  id: string
  title: string
  youtube_url: string
  rating: number
  is_duet: boolean
  created_at: string
  artists: Tag[]
  genres: Tag[]
  moods: Tag[]
}

type SongDetails = { lyrics: string; notes: string }

const songListSelect =
  'id, title, youtube_url, rating, is_duet, created_at, artists(id, name), genres(id, name), moods(id, name)'

/** Bộ nhớ đệm chi tiết bài hát (lyrics & notes) để không phải tải lại nhiều lần */
const songDetailsCache = new Map<string, SongDetails>()

export function getCachedSongDetails(id: string): SongDetails | undefined {
  return songDetailsCache.get(id)
}

export async function fetchSongs(): Promise<Song[]> {
  const { data, error } = await supabase.from('songs').select(songListSelect).order('created_at', { ascending: false })
  if (error) throw error
  const rows = (data as SongRow[] | null) ?? []
  return rows.map((row) => {
    const cached = songDetailsCache.get(row.id)
    return cached ? { ...row, ...cached } : row
  })
}

export async function fetchSongDetails(id: string): Promise<SongDetails> {
  const cached = songDetailsCache.get(id)
  if (cached) return cached

  const { data, error } = await supabase.from('songs').select('lyrics, notes').eq('id', id).single()
  if (error) throw error
  const details = { lyrics: data.lyrics ?? '', notes: data.notes ?? '' }
  songDetailsCache.set(id, details)
  return details
}

const junctionByTable: Record<TagTable, 'song_artists' | 'song_genres' | 'song_moods'> = {
  artists: 'song_artists',
  genres: 'song_genres',
  moods: 'song_moods',
}

export async function fetchTags(table: TagTable): Promise<Tag[]> {
  const junction = junctionByTable[table]
  const { data, error } = await supabase.from(table).select(`id, name, created_at, ${junction}(count)`)
  if (error) {
    // Fallback nếu truy vấn count lỗi
    const fallback = await supabase.from(table).select('id, name, created_at')
    if (fallback.error) throw fallback.error
    return fallback.data ?? []
  }

  return (data ?? []).map((row: Record<string, unknown>) => {
    const relation = row[junction] as Array<{ count?: number }> | undefined
    const count = Array.isArray(relation) && typeof relation[0]?.count === 'number' ? relation[0].count : 0
    return {
      id: String(row.id),
      name: String(row.name),
      created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
      song_count: count,
    }
  })
}

export async function createTag(table: TagTable, name: string): Promise<Tag> {
  const { data, error } = await supabase
    .from(table)
    .insert({ name: capitalizeWords(name) })
    .select('id, name, created_at')
    .single()
  if (error) throw error
  return { ...data, song_count: 0 }
}

export async function renameTag(table: TagTable, id: string, name: string): Promise<void> {
  const { error } = await supabase
    .from(table)
    .update({ name: capitalizeWords(name) })
    .eq('id', id)
  if (error) throw error
}

export async function deleteTag(table: TagTable, id: string): Promise<void> {
  const { error } = await supabase.from(table).delete().eq('id', id)
  if (error) throw error
}

/** Sinh id cho bài hát mới ngay ở client để lưu lại nhiều lần không bị tạo bài trùng. */
export function newSongId(): string {
  return crypto.randomUUID()
}

/**
 * Thêm mới hoặc cập nhật bài hát kèm toàn bộ tag trong MỘT transaction
 * (hàm Postgres `save_song`, xem supabase/migrations/0004_save_song_rpc.sql).
 * Lỗi ở bất kỳ bước nào thì database không ghi gì cả.
 */
export async function saveSong(id: string, input: SongInput): Promise<{ id: string; created_at: string }> {
  const { data, error } = await supabase.rpc('save_song', {
    p_id: id,
    p_title: capitalizeWords(input.title),
    p_youtube_url: input.youtube_url.trim(),
    p_lyrics: input.lyrics,
    p_notes: input.notes,
    p_rating: input.rating,
    p_is_duet: input.is_duet,
    p_artist_ids: input.artistIds,
    p_genre_ids: input.genreIds,
    p_mood_ids: input.moodIds,
  })
  if (error) throw error
  songDetailsCache.set(id, { lyrics: input.lyrics, notes: input.notes })
  return data as { id: string; created_at: string }
}

export async function updateSongRating(id: string, rating: number): Promise<void> {
  const { error } = await supabase.from('songs').update({ rating }).eq('id', id)
  if (error) throw error
}

export async function deleteSong(id: string): Promise<void> {
  const { error } = await supabase.from('songs').delete().eq('id', id)
  if (error) throw error
  songDetailsCache.delete(id)
}
