import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

interface UseDragReorderOptions {
  onMoveToIndex: (songId: string, targetIndex: number) => void
  /** Vị trí nhỏ nhất được phép kéo tới (ví dụ Party Mode giữ cố định bài #0 đang phát => minIndex = 1). */
  minIndex?: number
}

/**
 * Kéo thả sắp xếp lại danh sách mượt trên cả chuột máy tính lẫn màn hình cảm ứng điện thoại:
 * - `startDrag`: gắn vào nút tay nắm `⋮⋮` (kèm `touch-none`) để kéo ngay trên cả điện thoại & máy tính.
 * - `startMouseRowDrag`: gắn vào phần tên bài hát để trên máy tính có thể nắm kéo trực tiếp cả dòng.
 */
export function useDragReorder({ onMoveToIndex, minIndex = 0 }: UseDragReorderOptions) {
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const listRef = useRef<HTMLUListElement | null>(null)
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const onMoveRef = useRef(onMoveToIndex)

  useEffect(() => {
    onMoveRef.current = onMoveToIndex
  })

  const startDrag = useCallback((songId: string, e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.preventDefault()
    setDraggingId(songId)
  }, [])

  const startMouseRowDrag = useCallback((songId: string, e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    const startY = e.clientY

    function onMove(ev: PointerEvent) {
      if (Math.abs(ev.clientY - startY) > 4) {
        cleanup()
        setDraggingId(songId)
      }
    }

    function cleanup() {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', cleanup)
      window.removeEventListener('pointercancel', cleanup)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', cleanup)
    window.addEventListener('pointercancel', cleanup)
  }, [])

  useEffect(() => {
    if (!draggingId) return

    const prevUserSelect = document.body.style.userSelect
    document.body.style.userSelect = 'none'

    function onPointerMove(e: PointerEvent) {
      const listEl = listRef.current
      if (!listEl || !draggingId) return

      // Tự cuộn danh sách khi kéo sát mép trên / dưới màn hình
      const scrollBox = scrollContainerRef.current
      if (scrollBox) {
        const boxRect = scrollBox.getBoundingClientRect()
        if (e.clientY < boxRect.top + 36) scrollBox.scrollTop -= 10
        else if (e.clientY > boxRect.bottom - 36) scrollBox.scrollTop += 10
      } else {
        if (e.clientY < 72) window.scrollBy(0, -12)
        else if (e.clientY > window.innerHeight - 72) window.scrollBy(0, 12)
      }

      const items = Array.from(listEl.querySelectorAll<HTMLElement>('[data-queue-id]'))
      const fromIdx = items.findIndex((el) => el.dataset.queueId === draggingId)
      if (fromIdx < minIndex) return

      for (let i = minIndex; i < fromIdx; i++) {
        const rect = items[i]!.getBoundingClientRect()
        if (e.clientY < rect.top + rect.height * 0.5) {
          onMoveRef.current(draggingId, i)
          return
        }
      }

      for (let i = items.length - 1; i > fromIdx; i--) {
        const rect = items[i]!.getBoundingClientRect()
        if (e.clientY > rect.top + rect.height * 0.5) {
          onMoveRef.current(draggingId, i)
          return
        }
      }
    }

    function stopDrag() {
      setDraggingId(null)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', stopDrag)
    window.addEventListener('pointercancel', stopDrag)

    return () => {
      document.body.style.userSelect = prevUserSelect
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', stopDrag)
      window.removeEventListener('pointercancel', stopDrag)
    }
  }, [draggingId, minIndex])

  return { draggingId, listRef, scrollContainerRef, startDrag, startMouseRowDrag }
}
