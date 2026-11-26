import { useState } from 'react'
import { useDragReorder } from '../hooks/useDragReorder'
import type { Song } from '../lib/types'

interface QueuePanelProps {
  songs: Song[]
  onStartParty: () => void
  onOpenLyrics: (song: Song) => void
  onMarkSung: (song: Song) => void
  onRemove: (songId: string) => void
  onMove: (songId: string, delta: -1 | 1) => void
  onMoveToIndex: (songId: string, targetIndex: number) => void
  onClear: () => void
}

function GripIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <circle cx="5.5" cy="3.5" r="1.3" />
      <circle cx="10.5" cy="3.5" r="1.3" />
      <circle cx="5.5" cy="8" r="1.3" />
      <circle cx="10.5" cy="8" r="1.3" />
      <circle cx="5.5" cy="12.5" r="1.3" />
      <circle cx="10.5" cy="12.5" r="1.3" />
    </svg>
  )
}

/** Khung "Danh sách chờ hát hôm nay" phía trên danh sách bài hát (hỗ trợ kéo thả + ưu tiên lên đầu). */
export default function QueuePanel({
  songs,
  onStartParty,
  onOpenLyrics,
  onMarkSung,
  onRemove,
  onMove,
  onMoveToIndex,
  onClear,
}: QueuePanelProps) {
  const [expanded, setExpanded] = useState(true)
  const { draggingId, listRef, startDrag, startMouseRowDrag } = useDragReorder({ onMoveToIndex })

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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onStartParty}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-brand-500 to-fuchsia-500 px-3 py-1.5 text-xs font-bold text-white shadow-md shadow-brand-500/25 transition hover:brightness-110"
            title="Mở giao diện TV: phát video & lời bài hát song song, hết bài tự chuyển"
          >
            📺 Party Mode (TV)
          </button>
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-medium text-slate-500 transition hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-300"
          >
            Xóa danh sách chờ
          </button>
        </div>
      </div>

      {expanded && (
              <>
                {songs.length > 1 && (
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    💡 Giữ biểu tượng <span className="font-semibold">⋮⋮</span> để kéo thả đổi vị trí hoặc bấm{' '}
                    <span className="font-semibold">⏫</span> để ưu tiên hát đầu tiên.
                  </p>
                )}
                <ul ref={listRef} className="mt-2.5 divide-y divide-brand-200/60 dark:divide-white/10">
                  {songs.map((song, idx) => {
                    const isDragging = draggingId === song.id
                    return (
                      <li
                        key={song.id}
                        data-queue-id={song.id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg py-2 transition first:pt-1 last:pb-1 ${isDragging ? 'relative z-10 bg-white px-2 shadow-lg ring-2 ring-brand-500 dark:bg-slate-800' : ''
                          }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          {songs.length > 1 && (
                            <button
                              type="button"
                              onPointerDown={(e) => startDrag(song.id, e)}
                              aria-label={`Kéo để đổi vị trí bài ${song.title}`}
                              title="Giữ và kéo để đổi thứ tự"
                              className="-ml-1 flex shrink-0 cursor-grab touch-none items-center justify-center rounded p-1 text-slate-400 transition hover:bg-brand-100/70 hover:text-brand-600 active:cursor-grabbing dark:text-slate-500 dark:hover:bg-white/10 dark:hover:text-brand-300"
                            >
                              <GripIcon />
                            </button>
                          )}
                          <div
                            onPointerDown={songs.length > 1 ? (e) => startMouseRowDrag(song.id, e) : undefined}
                            className={`min-w-0 flex-1 ${songs.length > 1 ? 'sm:cursor-grab sm:active:cursor-grabbing' : ''}`}
                          >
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
                        </div>

                              <div className="flex shrink-0 items-center gap-1">
                                {songs.length > 1 && (
                                  <div className="mr-1 flex items-center rounded-md border border-brand-200/70 bg-white/70 dark:border-white/10 dark:bg-white/5">
                                    {idx > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => onMoveToIndex(song.id, 0)}
                                        aria-label="Ưu tiên lên đầu danh sách"
                                        title="Ưu tiên đẩy thẳng lên #1"
                                        className="border-r border-brand-200/60 px-1.5 py-0.5 text-[11px] font-bold text-brand-600 transition hover:bg-brand-100/70 dark:border-white/10 dark:text-brand-300 dark:hover:bg-white/10"
                                      >
                                        ⏫
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onMove(song.id, -1)}
                                      disabled={idx === 0}
                                      aria-label="Đẩy lên trước"
                                      title="Đẩy lên 1 bậc"
                                      className="px-1.5 py-0.5 text-xs text-slate-600 transition hover:text-brand-600 disabled:opacity-30 dark:text-slate-300"
                                    >
                                      ↑
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onMove(song.id, 1)}
                                      disabled={idx === songs.length - 1}
                                      aria-label="Đẩy xuống sau"
                                      title="Đẩy xuống 1 bậc"
                                      className="px-1.5 py-0.5 text-xs text-slate-600 transition hover:text-brand-600 disabled:opacity-30 dark:text-slate-300"
                                    >
                                      ↓
                                    </button>
                                  </div>
                                )}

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
                                  onClick={() => onMarkSung(song)}
                                  title="Ghi nhận vào lịch sử hát và bỏ khỏi hàng chờ"
                                  className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                                >
                                  ✓ Đã hát
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRemove(song.id)}
                                  aria-label="Bỏ khỏi hàng chờ"
                                  title="Bỏ khỏi hàng chờ (không ghi vào lịch sử hát)"
                                  className="rounded-lg px-1.5 py-1 text-xs text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                                >
                                  ✕
                                </button>
                              </div>
              </li>
              )
            })}
            </ul>
        </>
      )}
    </section>
  )
}
