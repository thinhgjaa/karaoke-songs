import { useState } from 'react'
import type { Song } from '../lib/types'

interface QueuePanelProps {
  songs: Song[]
  onOpenLyrics: (song: Song) => void
  onDone: (songId: string) => void
  onClear: () => void
}

/** Khung "Danh sách chờ hát hôm nay" phía trên danh sách bài hát. */
export default function QueuePanel({ songs, onOpenLyrics, onDone, onClear }: QueuePanelProps) {
  const [expanded, setExpanded] = useState(true)

  if (songs.length === 0) return null

  return (
    <section className="mb-5 rounded-xl border border-brand-200 bg-brand-50/50 p-4 dark:border-brand-500/30 dark:bg-brand-500/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex items-center gap-2 text-sm font-bold text-brand-700 dark:text-brand-200"
        >
          <span>🎤 Danh sách chờ hát hôm nay ({songs.length} bài)</span>
          <span className="text-xs font-normal text-brand-500">{expanded ? '▲ Thu gọn' : '▼ Mở ra'}</span>
        </button>
        <button
          type="button"
          onClick={onClear}
          className="text-xs font-medium text-slate-500 transition hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-300"
        >
          Xóa danh sách chờ
        </button>
      </div>

      {expanded && (
        <ul className="mt-3 divide-y divide-brand-200/60 dark:divide-white/10">
          {songs.map((song, idx) => (
            <li key={song.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <span className="mr-2 inline-block text-xs font-bold text-brand-600 dark:text-brand-400">
                  #{idx + 1}
                </span>
                <span className="font-medium text-slate-900 dark:text-white">{song.title}</span>
                {song.artists.length > 0 && (
                  <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                    · {song.artists.map((a) => a.name).join(', ')}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenLyrics(song)}
                  className="rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-brand-700 shadow-sm transition hover:bg-brand-100 dark:bg-white/10 dark:text-brand-200 dark:hover:bg-white/20"
                >
                  Lời hát
                </button>
                {song.youtube_url && (
                  <a
                    href={song.youtube_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-red-500"
                  >
                    ▶ YouTube
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => onDone(song.id)}
                  title="Đánh dấu đã hát xong"
                  className="rounded-lg px-2 py-1 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                >
                  ✓ Đã hát
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
