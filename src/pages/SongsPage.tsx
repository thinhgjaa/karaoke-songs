import { useCallback, useEffect, useMemo, useState } from 'react'
import LyricsFullscreen from '../components/LyricsFullscreen'
import QueuePanel from '../components/QueuePanel'
import RandomSongModal from '../components/RandomSongModal'
import SongFilters from '../components/SongFilters'
import SongFormModal from '../components/SongFormModal'
import SongGrid from '../components/SongGrid'
import { useConfirm } from '../context/ConfirmContext'
import { useTags } from '../context/TagsContext'
import { useToast } from '../context/ToastContext'
import { useMidnightPing } from '../hooks/useMidnightPing'
import { useSongFilters } from '../hooks/useSongFilters'
import { useSongQueue } from '../hooks/useSongQueue'
import { deleteSong, fetchSongs, saveSong, updateSongRating } from '../lib/api'
import { songFromInput, syncSongTags } from '../lib/songs'
import type { Song, SongInput } from '../lib/types'

type ModalState = { open: false } | { open: true; song: Song | null }

export default function SongsPage() {
  const { artists, genres, moods, loading: tagsLoading, createTagAndCache, refreshTags } = useTags()
  const toast = useToast()
  const { confirm } = useConfirm()
  const [rawSongs, setSongs] = useState<Song[]>([])
  const [songsLoading, setSongsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modal, setModal] = useState<ModalState>({ open: false })
  const [randomSong, setRandomSong] = useState<Song | null>(null)
  // Nơi DUY NHẤT mở màn hình lời bài hát full màn hình
  const [lyricsSong, setLyricsSong] = useState<Song | null>(null)

  // Đồng bộ tag trên card với cache tag: cập nhật tên mới, gỡ tag đã xóa
  const songs = useMemo(
    () => rawSongs.map((song) => syncSongTags(song, artists, genres, moods)),
    [rawSongs, artists, genres, moods],
  )

  const { queueIdSet, queuedSongs, toggleQueue, removeFromQueue, clearQueue } = useSongQueue(songs)
  const { filters, filtered, setFilter, toggleFilter, clearFilters, hasActiveFilters } = useSongFilters(songs)

  const loading = songsLoading || tagsLoading

  const reloadSongs = useCallback(async () => {
    try {
      setSongs(await fetchSongs())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được dữ liệu.')
    } finally {
      setSongsLoading(false)
    }
  }, [])

  useEffect(() => {
    void reloadSongs()
  }, [reloadSongs])

  useMidnightPing(() => {
    void reloadSongs()
  })

  const pickRandom = useCallback(() => {
    if (filtered.length === 0) {
      toast.error('Không có bài nào để chọn ngẫu nhiên.')
      return
    }
    setRandomSong(filtered[Math.floor(Math.random() * filtered.length)] ?? null)
  }, [filtered, toast])

  async function handleSave(id: string, input: SongInput) {
    const isEdit = modal.open && modal.song !== null
    const saved = await saveSong(id, input)
    setSongs((prev) => {
      const existing = prev.find((s) => s.id === id)
      const next = songFromInput(id, existing?.created_at ?? saved.created_at, input, artists, genres, moods)
      return existing ? prev.map((s) => (s.id === id ? next : s)) : [next, ...prev]
    })
    toast.success(`${isEdit ? 'Đã cập nhật' : 'Đã thêm'} "${input.title.trim()}"`)
    void refreshTags()
  }

  const handleRate = useCallback(
    async (song: Song, rating: number) => {
      const prevRating = song.rating
      setSongs((prev) => prev.map((s) => (s.id === song.id ? { ...s, rating } : s)))
      try {
        await updateSongRating(song.id, rating)
      } catch (err) {
        setSongs((prev) => prev.map((s) => (s.id === song.id ? { ...s, rating: prevRating } : s)))
        toast.error(err instanceof Error ? err.message : 'Không cập nhật được đánh giá.')
      }
    },
    [toast],
  )

  const handleDelete = useCallback(
    async (song: Song) => {
      const ok = await confirm({
        title: 'Xóa bài hát',
        message: `Xóa "${song.title}"? Hành động này không hoàn tác được.`,
        confirmLabel: 'Xóa',
        danger: true,
      })
      if (!ok) return
      try {
        await deleteSong(song.id)
        setSongs((prev) => prev.filter((s) => s.id !== song.id))
        removeFromQueue(song.id)
        toast.success(`Đã xóa "${song.title}"`)
        void refreshTags()
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Không xóa được bài hát.')
      }
    },
    [confirm, removeFromQueue, toast, refreshTags],
  )

  const handleRateCard = useCallback((song: Song, rating: number) => void handleRate(song, rating), [handleRate])
  const handleDeleteCard = useCallback((song: Song) => void handleDelete(song), [handleDelete])
  const openEdit = useCallback((song: Song) => setModal({ open: true, song }), [])

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Bài hát <span className="text-gradient">của tôi</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {songs.length} bài{filtered.length !== songs.length ? ` · đang hiện ${filtered.length}` : ''}
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <button
            type="button"
            onClick={pickRandom}
            disabled={loading || filtered.length === 0}
            className="w-full rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
          >
            🎲 Random
          </button>
          <button
            type="button"
            onClick={() => setModal({ open: true, song: null })}
            className="w-full rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-brand-500/30 transition hover:bg-brand-600 sm:w-auto"
          >
            + Thêm bài hát
          </button>
        </div>
      </div>

      <QueuePanel songs={queuedSongs} onOpenLyrics={setLyricsSong} onDone={removeFromQueue} onClear={clearQueue} />

      <SongFilters
        filters={filters}
        artists={artists}
        genres={genres}
        moods={moods}
        hasActiveFilters={hasActiveFilters}
        onChange={setFilter}
        onClear={clearFilters}
      />

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      <SongGrid
        songs={filtered}
        totalCount={songs.length}
        loading={loading}
        queueIdSet={queueIdSet}
        onToggleQueue={toggleQueue}
        onRate={handleRateCard}
        onToggleFilter={toggleFilter}
        onOpenLyrics={setLyricsSong}
        onEdit={openEdit}
        onDelete={handleDeleteCard}
      />

      {modal.open && (
        <SongFormModal
          song={modal.song}
          existingSongs={songs}
          artists={artists}
          genres={genres}
          moods={moods}
          onCreateArtist={(name) => createTagAndCache('artists', name)}
          onCreateGenre={(name) => createTagAndCache('genres', name)}
          onCreateMood={(name) => createTagAndCache('moods', name)}
          onSave={handleSave}
          onClose={() => setModal({ open: false })}
        />
      )}

      {randomSong && (
        <RandomSongModal
          key={randomSong.id}
          song={randomSong}
          poolSize={filtered.length}
          inQueue={queueIdSet.has(randomSong.id)}
          onToggleQueue={() => toggleQueue(randomSong.id)}
          onReroll={pickRandom}
          onOpenLyrics={() => {
            setLyricsSong(randomSong)
            setRandomSong(null)
          }}
          onClose={() => setRandomSong(null)}
        />
      )}

      {lyricsSong && <LyricsFullscreen song={lyricsSong} onClose={() => setLyricsSong(null)} />}
    </div>
  )
}
