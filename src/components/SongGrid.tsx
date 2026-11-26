import type { FilterKey } from '../hooks/useSongFilters'
import type { Song } from '../lib/types'
import SongCard from './SongCard'

interface SongGridProps {
  songs: Song[]
  totalCount: number
  loading: boolean
  queueIdSet: Set<string>
  onToggleQueue: (songId: string) => void
  onMarkSung: (song: Song) => void
  onRate: (song: Song, rating: number) => void
  onToggleFilter: (key: FilterKey, value: string) => void
  onOpenLyrics: (song: Song) => void
  onEdit: (song: Song) => void
  onDelete: (song: Song) => void
}

function SkeletonGrid() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-white/5"
        >
          <div className="skeleton h-36 w-full" />
          <div className="space-y-2.5 p-4">
            <div className="skeleton h-4 w-2/3 rounded-md" />
            <div className="skeleton h-3 w-1/3 rounded-md" />
            <div className="flex gap-1.5 pt-1">
              <div className="skeleton h-5 w-16 rounded-full" />
              <div className="skeleton h-5 w-14 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Lưới bài hát + trạng thái đang tải / trống. */
export default function SongGrid({ songs, totalCount, loading, queueIdSet, ...handlers }: SongGridProps) {
  if (loading) return <SkeletonGrid />

  if (songs.length === 0) {
    return (
      <div className="animate-fade-up rounded-xl border border-dashed border-slate-300 bg-white py-20 text-center dark:border-white/10 dark:bg-white/[0.02]">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-3xl dark:bg-brand-500/15">
          🎵
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {totalCount === 0
            ? 'Chưa có bài hát nào. Bấm "Thêm bài hát" để bắt đầu!'
            : 'Không tìm thấy bài nào khớp bộ lọc.'}
        </p>
      </div>
    )
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {songs.map((song, index) => (
        <SongCard key={song.id} song={song} index={index} inQueue={queueIdSet.has(song.id)} {...handlers} />
      ))}
    </div>
  )
}
