/**
 * Trình nạp & kiểu dữ liệu tối giản cho YouTube IFrame Player API
 * (https://developers.google.com/youtube/iframe_api_reference) — không cần API key.
 */

export const YTPlayerState = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const

export type YTPlayerStateValue = (typeof YTPlayerState)[keyof typeof YTPlayerState]

export interface YTPlayer {
  destroy: () => void
  playVideo: () => void
  pauseVideo: () => void
  getDuration: () => number
  getCurrentTime: () => number
  getPlayerState: () => YTPlayerStateValue
}

export interface YTPlayerOptions {
  videoId: string
  width?: string | number
  height?: string | number
  playerVars?: {
    autoplay?: 0 | 1
    rel?: 0 | 1
    playsinline?: 0 | 1
    iv_load_policy?: 1 | 3
    origin?: string
  }
  events?: {
    onReady?: (event: { target: YTPlayer }) => void
    onStateChange?: (event: { target: YTPlayer; data: YTPlayerStateValue }) => void
    onError?: (event: { target: YTPlayer; data: number }) => void
  }
}

export interface YTNamespace {
  Player: new (element: HTMLElement, options: YTPlayerOptions) => YTPlayer
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

let apiPromise: Promise<YTNamespace> | null = null

export function loadYoutubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube API chỉ chạy trên trình duyệt.'))
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT)
  }
  if (apiPromise) return apiPromise

  apiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.()
      if (window.YT?.Player) {
        resolve(window.YT)
      } else {
        apiPromise = null
        reject(new Error('Không khởi tạo được trình phát YouTube.'))
      }
    }

    const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]')
    if (!existingScript) {
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      script.async = true
      script.onerror = () => {
        apiPromise = null
        reject(new Error('Không tải được YouTube IFrame API. Kiểm tra kết nối mạng.'))
      }
      document.head.appendChild(script)
    }
  })

  return apiPromise
}
