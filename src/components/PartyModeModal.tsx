import { useCallback, useEffect, useRef, useState } from 'react'
import { useDragReorder } from '../hooks/useDragReorder'
import { fetchSongDetails, getCachedSongDetails } from '../lib/api'
import type { Song } from '../lib/types'
import { getYoutubeVideoId } from '../lib/youtube'
import { loadYoutubeIframeApi, YTPlayerState, type YTPlayer } from '../lib/youtubePlayer'

interface PartyModeModalProps {
  queue: Song[]
  onCompleteSong: (song: Song) => void
  onSkipSong: (songId: string) => void
  onMoveInQueue: (songId: string, delta: -1 | 1) => void
  onMoveToQueueIndex: (songId: string, targetIndex: number) => void
  onClose: () => void
}

type FontScale = 'md' | 'lg' | 'xl' | '2xl'
type ScrollSpeed = 0.5 | 0.75 | 1 | 1.25 | 1.5 | 2

const FONT_SCALES: FontScale[] = ['md', 'lg', 'xl', '2xl']
const FONT_CLASSES: Record<FontScale, string> = {
  md: 'text-lg leading-relaxed sm:text-xl sm:leading-loose',
  lg: 'text-xl leading-loose sm:text-2xl sm:leading-loose',
  xl: 'text-2xl leading-loose sm:text-3xl sm:leading-loose',
  '2xl': 'text-3xl leading-loose sm:text-4xl sm:leading-loose',
}
const PARTY_FONT_STORAGE_KEY = 'karaoke_party_font_scale'
const SPEEDS: ScrollSpeed[] = [0.5, 0.75, 1, 1.25, 1.5, 2]

interface PartyStageProps {
  song: Song
  nextSong: Song | null
  queueLength: number
  showLyrics: boolean
  fontScale: FontScale
  autoScroll: boolean
  speed: ScrollSpeed
  onAdvanceCompleted: () => void
  onSkip: () => void
}

/**
 * Sân khấu cho 1 bài hát (được gắn `key={song.id}` nên tự khởi tạo sạch sẽ mỗi khi qua bài mới).
 */
function PartyStage({
  song,
  nextSong,
  queueLength,
  showLyrics,
  fontScale,
  autoScroll,
  speed,
  onAdvanceCompleted,
  onSkip,
}: PartyStageProps) {
  const videoId = getYoutubeVideoId(song.youtube_url)
  const [fetchedDetails, setFetchedDetails] = useState<{ lyrics: string; notes: string } | null>(
    () => getCachedSongDetails(song.id) ?? null,
  )
  const [detailsError, setDetailsError] = useState<string | null>(null)
  const [isVideoPlaying, setIsVideoPlaying] = useState(false)
  const [videoDuration, setVideoDuration] = useState(0)
  const [playerError, setPlayerError] = useState<string | null>(null)
  const [countdown, setCountdown] = useState<number | null>(null)

  const playerHostRef = useRef<HTMLDivElement | null>(null)
  const lyricsContainerRef = useRef<HTMLDivElement | null>(null)
  const onAdvanceRef = useRef(onAdvanceCompleted)
  const hasNextRef = useRef(Boolean(nextSong))
  useEffect(() => {
    onAdvanceRef.current = onAdvanceCompleted
    hasNextRef.current = Boolean(nextSong)
  })

  const details =
    song.lyrics !== undefined || song.notes !== undefined
      ? { lyrics: song.lyrics ?? '', notes: song.notes ?? '' }
      : fetchedDetails
  const detailsLoading = details === null && detailsError === null

  // 1. Tải lời & ghi chú cho bài đang phát
  useEffect(() => {
    if (!detailsLoading) return
    let cancelled = false

    fetchSongDetails(song.id)
      .then((data) => {
        if (!cancelled) setFetchedDetails(data)
      })
      .catch((err: unknown) => {
        if (!cancelled) setDetailsError(err instanceof Error ? err.message : 'Không tải được lời bài hát.')
      })

    return () => {
      cancelled = true
    }
  }, [detailsLoading, song.id])

  // 2. Khởi tạo YouTube IFrame Player để bắt sự kiện phát / tạm dừng / kết thúc video
  useEffect(() => {
    const host = playerHostRef.current
    if (!videoId || !host) return

    let cancelled = false
    let player: YTPlayer | null = null

    // Tạo node con riêng để YT.Player thay bằng <iframe> mà không đụng tới DOM do React quản lý
    const mountEl = document.createElement('div')
    mountEl.className = 'h-full w-full'
    host.replaceChildren(mountEl)

    loadYoutubeIframeApi()
      .then((YT) => {
        if (cancelled || !playerHostRef.current) return
        player = new YT.Player(mountEl, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 1,
            rel: 0,
            playsinline: 1,
            iv_load_policy: 3,
            origin: window.location.origin,
          },
          events: {
            onReady: (e) => {
              if (cancelled) return
              const dur = e.target.getDuration()
              if (dur > 0) setVideoDuration(dur)
              e.target.playVideo()
            },
            onStateChange: (e) => {
              if (cancelled) return
              if (e.data === YTPlayerState.PLAYING) {
                setIsVideoPlaying(true)
                setCountdown(null)
                const dur = e.target.getDuration()
                if (dur > 0) setVideoDuration(dur)
              } else if (e.data === YTPlayerState.PAUSED || e.data === YTPlayerState.BUFFERING) {
                setIsVideoPlaying(false)
              } else if (e.data === YTPlayerState.ENDED) {
                setIsVideoPlaying(false)
                setCountdown(hasNextRef.current ? 5 : 3)
              }
            },
            onError: (e) => {
              if (cancelled) return
              setIsVideoPlaying(false)
              if (e.data === 101 || e.data === 150) {
                setPlayerError('Chủ kênh YouTube chặn phát nhúng video này. Hãy bấm mở YouTube ở tab ngoài.')
              } else {
                setPlayerError('Không phát được video YouTube này (mã lỗi ' + String(e.data) + ').')
              }
            },
          },
        })
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setPlayerError(err instanceof Error ? err.message : 'Không tải được trình phát YouTube.')
        }
      })

    return () => {
      cancelled = true
      try {
        player?.destroy()
      } catch {
        /* ignore player destroy error */
      }
      host.replaceChildren()
    }
  }, [videoId])

  // 3. Đếm ngược tự chuyển sang bài tiếp theo khi video kết thúc
  useEffect(() => {
    if (countdown === null) return
    const timer = window.setTimeout(() => {
      if (countdown <= 1) {
        onAdvanceRef.current()
      } else {
        setCountdown((prev) => (prev !== null ? prev - 1 : null))
      }
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [countdown])

  // 4. Tự cuộn lời bài hát đồng bộ khi video đang phát (hoặc cuộn liên tục nếu bài không có video nhúng)
  const hasWorkingVideo = Boolean(videoId && !playerError)
  const shouldScrollNow =
    showLyrics && autoScroll && Boolean(details?.lyrics?.trim()) && (hasWorkingVideo ? isVideoPlaying : true)

  useEffect(() => {
    if (!shouldScrollNow) return
    const el = lyricsContainerRef.current
    if (!el) return

    let rafId = 0
    let lastTime = performance.now()
    let remainder = 0

    function tick(now: number) {
      const container = lyricsContainerRef.current
      if (!container) return
      const dt = (now - lastTime) / 1000
      lastTime = now

      const maxScroll = container.scrollHeight - container.clientHeight
      if (maxScroll > 0 && container.scrollTop < maxScroll - 1) {
        // Tự ước lượng tốc độ gốc theo thời lượng video để hết bài cũng vừa hết lời
        const basePxPerSec = videoDuration > 30 ? Math.min(65, Math.max(14, maxScroll / (videoDuration * 0.82))) : 28
        const delta = basePxPerSec * speed * dt + remainder
        const wholePx = Math.trunc(delta)
        remainder = delta - wholePx
        if (wholePx >= 1) {
          container.scrollTop += wholePx
        }
      }
      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [shouldScrollNow, speed, videoDuration])

  const artistNames = song.artists.map((a) => a.name).join(', ')
  const hasLyrics = Boolean(details?.lyrics?.trim())
  const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`karaoke ${song.title} ${artistNames}`)}`

  return (
            <div className={`grid min-h-0 min-w-0 flex-1 grid-cols-1 ${showLyrics ? 'lg:grid-cols-12' : ''}`}>
              {/* CỘT VIDEO YOUTUBE + THÔNG TIN BÀI ĐANG HÁT */}
              <div
                className={`flex min-h-0 flex-col justify-between border-b border-white/10 bg-black/40 p-3 sm:p-4 lg:border-b-0 ${showLyrics ? 'lg:col-span-7 lg:border-r' : ''
                  }`}
              >
                {/* Khung chứa co giãn thông minh theo cả chiều ngang lẫn chiều dọc để không bao giờ tràn che mất nút bên dưới */}
                <div className="flex min-h-0 flex-1 items-center justify-center lg:[container-type:size]">
                  <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-2xl ring-1 ring-white/15 lg:w-[min(100cqw,calc(100cqh*16/9))]">
                    {videoId && !playerError ? (
                      <div ref={playerHostRef} className="h-full w-full" />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                        <span className="text-4xl">🎤</span>
                        <p className="max-w-md text-sm text-slate-300 sm:text-base">
                          {playerError ?? 'Bài hát này chưa gắn link beat YouTube.'}
                        </p>
                        <a
                          href={song.youtube_url || ytSearchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white shadow-lg transition hover:bg-red-500"
                        >
                          {song.youtube_url ? '▶ Mở beat trên YouTube' : '🔍 Tìm beat Karaoke trên YouTube'}
                        </a>
                      </div>
                    )}

                    {countdown !== null && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950/85 p-6 text-center backdrop-blur-sm">
                        <p className="text-sm font-semibold uppercase tracking-wider text-emerald-400">🎉 Đã hát xong!</p>
                        <p className="text-xl font-bold text-white sm:text-2xl">
                          {nextSong
                            ? `Chuyển sang "${nextSong.title}" sau ${countdown}s…`
                            : `Hoàn tất buổi hát sau ${countdown}s…`}
                        </p>
                        <div className="flex flex-wrap justify-center gap-3">
                          <button
                            type="button"
                            onClick={onAdvanceCompleted}
                            className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg transition hover:bg-emerald-400"
                          >
                            {nextSong ? '▶ Chuyển bài ngay' : '✓ Hoàn tất ngay'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setCountdown(null)}
                            className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                          >
                            Ở lại bài này
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Thanh thông tin bài đang phát & điều khiển chuyển bài */}
                    <div className="mt-3 shrink-0 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-brand-500/20 px-2 py-0.5 text-[11px] font-bold text-brand-300">
                                ĐANG HÁT
                              </span>
                              {song.is_duet && (
                  <span className="rounded-md bg-cyan-500/20 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                    👥 Song ca
                  </span>
                )}
                {song.sung_count > 0 && <span className="text-xs text-slate-400">· Đã hát {song.sung_count} lần</span>}
              </div>
                              <h2 className="mt-0.5 truncate text-lg font-extrabold text-white sm:text-xl">{song.title}</h2>
                              {artistNames && <p className="truncate text-xs text-slate-400 sm:text-sm">{artistNames}</p>}
                          </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={onAdvanceCompleted}
                                className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 sm:px-4 sm:text-sm"
                                title="Ghi nhận đã hát bài này và chuyển sang bài tiếp theo"
                              >
                                ✓ Đã hát {nextSong ? '· Bài tiếp ▶' : '· Hoàn tất'}
                              </button>
                              <button
                                type="button"
                                onClick={onSkip}
                                className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/10 hover:text-white sm:text-sm"
                                title="Bỏ qua bài này (không ghi vào lịch sử hát)"
                              >
                                ⏭ Bỏ qua
                              </button>
                            </div>
                          </div>

                          {details?.notes?.trim() && (
                              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200 sm:text-sm">
                                <span className="font-bold text-amber-300">💡 Ghi chú: </span>
                                {details.notes}
                              </div>
          )}

                                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs">
                                  {nextSong ? (
                                    <p className="truncate text-slate-300">
                                      <span className="font-semibold text-brand-300">Tiếp theo (#2/{queueLength}): </span>
                                      <span className="font-semibold text-white">{nextSong.title}</span>
                                      {nextSong.artists.length > 0 && (
                                        <span className="text-slate-400"> · {nextSong.artists.map((a) => a.name).join(', ')}</span>
                                      )}
                                    </p>
                                  ) : (
                                    <p className="text-slate-400">Đây là bài cuối cùng trong danh sách chờ hôm nay.</p>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* CỘT LỜI BÀI HÁT TELEPROMPTER (có thể ẩn đi nếu nhìn chữ trực tiếp trên video) */}
                            {showLyrics && (
                              <div className="flex min-h-[42vh] min-w-0 flex-col bg-slate-950 lg:col-span-5 lg:min-h-0">
                                <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs text-slate-400">
                                  <span className="font-semibold uppercase tracking-wider text-slate-300">📜 Lời bài hát</span>
                                  <span>
                                    {hasLyrics
                                      ? shouldScrollNow
                                        ? `Đang tự cuộn (${speed}x)`
                                        : autoScroll && hasWorkingVideo
                                          ? 'Tự cuộn khi video phát'
                                          : 'Cuộn thủ công'
                                      : ''}
                                  </span>
                                </div>

                                  <div ref={lyricsContainerRef} className="flex-1 overflow-y-auto px-5 py-6 sm:px-6 sm:py-8">
                                    {detailsLoading && <p className="text-center text-slate-400">Đang tải lời bài hát…</p>}
                                    {detailsError && <p className="text-center text-rose-400">{detailsError}</p>}
                                    {!detailsLoading && !detailsError && hasLyrics && (
                                      <p className={`whitespace-pre-wrap text-center font-medium text-slate-100 ${FONT_CLASSES[fontScale]}`}>
                                        {details?.lyrics}
                                      </p>
                                    )}
                                    {!detailsLoading && !detailsError && !hasLyrics && (
                                      <div className="flex h-full flex-col items-center justify-center py-12 text-center text-slate-400">
                                        <p className="text-base">
                                          Bài này chưa lưu lời văn bản — hãy nhìn lời trực tiếp trên video karaoke nhé!
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                            )}
                          </div>
                          )
}

                          /**
                           * Giao diện Party Mode cho TV: tự chạy lần lượt hết hàng chờ, video & lời song song,
                           * danh sách chờ mở dọc bên phải màn hình (không đè hay đẩy video xuống).
                           */
                          export default function PartyModeModal({
                            queue,
                            onCompleteSong,
                            onSkipSong,
                            onMoveInQueue,
                            onMoveToQueueIndex,
                            onClose,
}: PartyModeModalProps) {
  const {draggingId, listRef, scrollContainerRef, startDrag, startMouseRowDrag} = useDragReorder({
                            onMoveToIndex: onMoveToQueueIndex,
                          minIndex: 1,
  })
                          const [sungThisSession, setSungThisSession] = useState(0)
                          const [showLyrics, setShowLyrics] = useState(true)
                          const [autoScroll, setAutoScroll] = useState(true)
                          const [speed, setSpeed] = useState<ScrollSpeed>(1)
  const [showQueueSidebar, setShowQueueSidebar] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
                            )
                            const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
                            )
                            const [isWakeLocked, setIsWakeLocked] = useState(false)
                            const [fontScale, setFontScale] = useState<FontScale>(() => {
    const saved = localStorage.getItem(PARTY_FONT_STORAGE_KEY) as FontScale | null
                              return saved && FONT_SCALES.includes(saved) ? saved : 'lg'
  })

                              function changeFontScale(delta: -1 | 1) {
                                setFontScale((prev) => {
                                  const idx = FONT_SCALES.indexOf(prev)
                                  const next = FONT_SCALES[Math.min(FONT_SCALES.length - 1, Math.max(0, idx + delta))] ?? prev
                                  localStorage.setItem(PARTY_FONT_STORAGE_KEY, next)
                                  return next
                                })
                              }

  const toggleBrowserFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
                                await document.documentElement.requestFullscreen()
                              } else {
                                await document.exitFullscreen()
                              }
    } catch {
                                /* trình duyệt không cho phép fullscreen */
                              }
  }, [])

  useEffect(() => {
                                function onFsChange() {
                                  setIsFullscreen(Boolean(document.fullscreenElement))
                                }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  // Giữ màn hình TV / điện thoại luôn sáng
  useEffect(() => {
                                let sentinel: {release: () => Promise<void> } | null = null
                                  let active = true

                                  async function requestWakeLock() {
      if (
                                typeof navigator !== 'undefined' &&
                                'wakeLock' in navigator &&
                                active &&
                                document.visibilityState === 'visible'
                                ) {
        try {
                                  sentinel = await(
                                    navigator as unknown as {
                                      wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> }
                                    }
                                  ).wakeLock.request('screen')
          if (active) setIsWakeLocked(true)
        } catch {
          if (active) setIsWakeLocked(false)
        }
      }
    }

                                void requestWakeLock()
                                function onVisibilityChange() {
      if (document.visibilityState === 'visible') void requestWakeLock()
                                else setIsWakeLocked(false)
    }
                                document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
                                  active = false
      document.removeEventListener('visibilitychange', onVisibilityChange)
      void sentinel?.release().catch(() => { })
    }
  }, [])

  // Khóa cuộn nền + phím tắt TV / bàn phím
  useEffect(() => {
    const prevOverflow = document.body.style.overflow
                                document.body.style.overflow = 'hidden'

                                function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.fullscreenElement) {
                                  onClose()
                                } else if ((e.key === 'f' || e.key === 'F') && e.target === document.body) {
                                  e.preventDefault()
        void toggleBrowserFullscreen()
      } else if (e.key === ' ' && e.target === document.body) {
                                  e.preventDefault()
        setAutoScroll((v) => !v)
      }
    }

                                window.addEventListener('keydown', onKeyDown)
    return () => {
                                  document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose, toggleBrowserFullscreen])

                                function handleExit() {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => { })
    }
                                onClose()
  }

                                const currentSong = queue[0] ?? null
                                const nextSong = queue[1] ?? null

                                return (
                                <div
                                  role="dialog"
                                  aria-modal="true"
                                  aria-label="Party Mode cho TV"
                                  className="fixed inset-0 z-[110] flex flex-col overflow-y-auto bg-slate-950 text-slate-100 lg:overflow-hidden"
                                >
                                  {/* THANH TIÊU ĐỀ PARTY MODE */}
                                  <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-900/90 px-4 py-2.5 backdrop-blur">
                                    <div className="flex items-center gap-2.5">
                                      <span className="rounded-lg bg-gradient-to-r from-brand-500 to-fuchsia-500 px-2.5 py-1 text-xs font-extrabold tracking-wide text-white shadow">
                                        📺 PARTY MODE
                                      </span>
                                      <span className="text-xs text-slate-300 sm:text-sm">
                                        Còn <strong className="text-white">{queue.length}</strong> bài chờ
                                        {sungThisSession > 0 ? ` · Đã hát ${sungThisSession} bài` : ''}
                                      </span>
                                      {isWakeLocked && (
                                        <span
                                          className="hidden rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300 sm:inline-block"
                                          title="Màn hình luôn được giữ sáng"
                                        >
                                          🔆 Luôn sáng
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {showLyrics && (
                                        <>
                                          <div className="flex items-center rounded-lg border border-white/10 bg-white/5 p-0.5">
                                            <button
                                              type="button"
                                              onClick={() => changeFontScale(-1)}
                                              disabled={fontScale === 'md'}
                                              title="Giảm cỡ chữ lời bài hát"
                                              className="rounded-md px-2 py-1 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-35"
                                            >
                                              A-
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => changeFontScale(1)}
                                              disabled={fontScale === '2xl'}
                                              title="Tăng cỡ chữ lời bài hát"
                                              className="rounded-md px-2 py-1 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-35"
                                            >
                                              A+
                                            </button>
                                          </div>

                                          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 p-0.5">
                                            <button
                                              type="button"
                                              onClick={() => setAutoScroll((v) => !v)}
                                              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${autoScroll ? 'bg-brand-500 text-white' : 'text-slate-300 hover:bg-white/10'
                                                }`}
                                            >
                                              {autoScroll ? '🔄 Tự cuộn: Bật' : '⏸ Tự cuộn: Tắt'}
                                            </button>
                                            <select
                                              value={speed}
                                              onChange={(e) => setSpeed(Number(e.target.value) as ScrollSpeed)}
                                              aria-label="Tốc độ cuộn lời"
                                              className="rounded-md bg-transparent px-1.5 py-1 text-xs font-medium text-slate-200 outline-none"
                                            >
                                              {SPEEDS.map((s) => (
                                                <option key={s} value={s} className="bg-slate-900 text-slate-100">
                                                  {s}x
                                                </option>
                                              ))}
                                            </select>
                                          </div>
                                        </>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() => setShowLyrics((v) => !v)}
                                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${showLyrics
                                            ? 'border-brand-400/60 bg-brand-500/15 text-brand-200'
                                            : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                                          }`}
                                        title="Ẩn/hiện cột lời bài hát văn bản"
                                      >
                                        📜 Lời hát
                                      </button>

                                      {queue.length > 0 && (
                                        <button
                                          type="button"
              onClick={() => setShowQueueSidebar((v) => !v)}
                                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${showQueueSidebar
                                              ? 'border-brand-400 bg-brand-500/20 text-brand-200'
                                              : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
                                      title="Ẩn/hiện cột danh sách bài chờ bên phải"
            >
                                      📋 Hàng chờ ({queue.length})
                                    </button>
          )}

                                    <button
                                      type="button"
                                      onClick={() => void toggleBrowserFullscreen()}
                                      className="hidden rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 sm:inline-block"
                                      title="Phóng toàn màn hình TV (phím F)"
                                    >
                                      {isFullscreen ? '🗗 Thu nhỏ' : '⛶ Toàn màn hình'}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={handleExit}
                                      className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-rose-500/20 hover:text-rose-200"
                                    >
                                      ✕ Thoát
                                    </button>
                                </div>
                              </header>

                                    {/* KHUNG CHÍNH: SÂN KHẤU BÊN TRÁI + CỘT DANH SÁCH CHỜ DỌC BÊN PHẢI */}
                                    <div className="relative flex min-h-0 flex-1 overflow-hidden">
                                      {currentSong ? (
                                        <PartyStage
                                          key={currentSong.id}
                                          song={currentSong}
                                          nextSong={nextSong}
                                          queueLength={queue.length}
                                          showLyrics={showLyrics}
                                          fontScale={fontScale}
                                          autoScroll={autoScroll}
                                          speed={speed}
                                          onAdvanceCompleted={() => {
                                            setSungThisSession((n) => n + 1)
                                            onCompleteSong(currentSong)
                                          }}
                                          onSkip={() => onSkipSong(currentSong.id)}
                                        />
                                      ) : (
                                        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
                                          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-emerald-500/15 text-5xl">🎉</div>
                                          <h2 className="text-2xl font-extrabold text-white sm:text-3xl">Đã hát hết danh sách chờ!</h2>
                                          <p className="max-w-md text-slate-400">
                                            {sungThisSession > 0
                                              ? `Tuyệt vời! Buổi Party hôm nay bạn đã hoàn thành ${sungThisSession} bài hát và toàn bộ đã được lưu vào lịch sử hát.`
                                              : 'Hiện không còn bài nào trong danh sách chờ hát.'}
                                          </p>
            <button
              type="button"
              onClick={handleExit}
              className="mt-2 rounded-xl bg-brand-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-brand-500/30 transition hover:bg-brand-600"
            >
              Quay về kho bài hát
            </button>
          </div>
                                      )}

                                      {/* CỘT DANH SÁCH BÀI CHỜ BÊN PHẢI (trên mobile mở trượt từ cạnh phải, trên PC/TV ghim thành cột dọc bên phải) */}
                                      {showQueueSidebar && queue.length > 0 && (
                                        <>
                                          <button
                                            type="button"
                                            aria-label="Đóng danh sách chờ"
                                            onClick={() => setShowQueueSidebar(false)}
                                            className="fixed inset-0 z-20 bg-black/60 backdrop-blur-xs lg:hidden"
                                          />
                                          <aside
                                            aria-label="Danh sách bài chờ hát"
                                            className="fixed inset-y-0 right-0 z-30 flex w-[min(22rem,88vw)] shrink-0 flex-col border-l border-white/10 bg-slate-900/95 shadow-2xl backdrop-blur lg:static lg:z-auto lg:w-80 lg:shadow-none xl:w-96"
                                          >
                                            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5">
                                              <div>
                                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                                                  📋 Danh sách bài chờ ({queue.length})
                                                </h3>
                                                {queue.length > 2 && (
                                                  <p className="mt-0.5 text-[11px] text-slate-400">
                                                    Kéo thả <span className="font-semibold text-slate-300">⋮⋮</span> hoặc bấm{' '}
                                                    <span className="font-semibold text-brand-300">⏫</span> để ưu tiên hát kế tiếp
                                                  </p>
                                                )}
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() => setShowQueueSidebar(false)}
                                                aria-label="Ẩn cột hàng chờ"
                                                title="Ẩn cột hàng chờ"
                                                className="rounded-lg p-1 text-xs text-slate-400 transition hover:bg-white/10 hover:text-white"
                                              >
                  ✕
                                              </button>
                                            </div>

                                            <div ref={scrollContainerRef} className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
                                              <ul ref={listRef} className="space-y-1">
                                                {queue.map((qSong, idx) => {
                                                  const isCurrent = idx === 0
                                                  const isDragging = draggingId === qSong.id
                                                  const canDrag = idx > 0 && queue.length > 2
                                                  return (
                                                    <li
                                                      key={qSong.id}
                                                      data-queue-id={qSong.id}
                                                      className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-sm transition ${isDragging
                                                          ? 'relative z-10 bg-slate-800 shadow-lg ring-2 ring-brand-400'
                                                          : isCurrent
                                                            ? 'border border-brand-500/40 bg-brand-500/15'
                                                            : 'hover:bg-white/5'
                                                        }`}
                                                    >
                        <div
                          onPointerDown={canDrag ? (e) => startMouseRowDrag(qSong.id, e) : undefined}
                          className={`flex min-w-0 flex-1 items-center gap-2 ${
                            canDrag ? 'sm:cursor-grab sm:active:cursor-grabbing' : ''
                          }`}
                        >
                                    {isCurrent ? (
                                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-brand-500 text-xs font-bold text-white">
                                        ▶
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onPointerDown={canDrag ? (e) => startDrag(qSong.id, e) : undefined}
                                        aria-label={`Kéo để đổi vị trí bài ${qSong.title}`}
                                        title={canDrag ? 'Giữ và kéo để đổi thứ tự' : `Bài #${idx + 1}`}
                                        className={`flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md bg-white/5 px-1 text-xs font-bold text-slate-400 ${canDrag
                                            ? 'cursor-grab touch-none hover:bg-white/15 hover:text-white active:cursor-grabbing'
                                            : ''
                                          }`}
                                      >
                                        {canDrag ? '⋮⋮' : `#${idx + 1}`}
                                      </button>
                                    )}

                              <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold text-white">
                                  {!isCurrent && canDrag && (
                                    <span className="mr-1.5 text-xs font-bold text-brand-400">#{idx + 1}</span>
                                  )}
                                  {qSong.title}
                                </p>
                                <p className="truncate text-xs text-slate-400">
                                  {isCurrent ? <span className="font-medium text-brand-300">Đang hát</span> : null}
                                  {isCurrent && qSong.artists.length > 0 ? ' · ' : null}
                                  {qSong.artists.map((a) => a.name).join(', ')}
                                </p>
                              </div>
                            </div>

                            {!isCurrent && (
                              <div className="flex shrink-0 items-center gap-1">
                                {idx > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => onMoveToQueueIndex(qSong.id, 1)}
                                    title="Ưu tiên hát ngay kế tiếp (#2)"
                                    className="rounded-md bg-brand-500/20 px-1.5 py-1 text-xs font-bold text-brand-300 transition hover:bg-brand-500/35"
                                  >
                                    ⏫
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onMoveInQueue(qSong.id, -1)}
                                  disabled={idx === 1}
                                  title="Đẩy lên hát sớm hơn"
                                  className="rounded-md bg-white/5 px-1.5 py-1 text-xs text-slate-300 transition hover:bg-white/15 disabled:opacity-30"
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onMoveInQueue(qSong.id, 1)}
                                  disabled={idx === queue.length - 1}
                                  title="Đẩy lùi về sau"
                                  className="rounded-md bg-white/5 px-1.5 py-1 text-xs text-slate-300 transition hover:bg-white/15 disabled:opacity-30"
                                >
                                  ↓
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSkipSong(qSong.id)}
                                  title="Bỏ khỏi hàng chờ"
                                  className="rounded-md bg-white/5 px-1.5 py-1 text-xs text-rose-300 transition hover:bg-rose-500/20"
                                >
                                  ✕
                                </button>
                              </div>
                            )}
                          </li>
                          )
                  })}
                        </ul>
                      </div>
                    </aside>
                  </>
        )}
                </div>
              </div>
              )
}
