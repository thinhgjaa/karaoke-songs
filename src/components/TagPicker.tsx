import { useState } from 'react'
import type { Tag } from '../lib/types'
import { capitalizeWords, matchesSearch, normalizeVietnamese } from '../lib/text'

interface TagPickerProps {
  label: string
  tags: Tag[]
  selectedIds: string[]
  onToggle: (id: string) => void
  onCreate: (name: string) => Promise<Tag>
  accent: 'violet' | 'pink' | 'sky'
}

const accentClasses = {
  violet: {
    active: 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-brand-200',
    ring: 'focus:border-brand-500 focus:ring-brand-500/20',
  },
  pink: {
    active: 'border-pink-500 bg-pink-50 text-pink-700 dark:bg-pink-500/20 dark:text-pink-200',
    ring: 'focus:border-pink-500 focus:ring-pink-500/20',
  },
  sky: {
    active: 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200',
    ring: 'focus:border-sky-500 focus:ring-sky-500/20',
  },
}

const fieldClass = 'border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900/60'

export default function TagPicker({ label, tags, selectedIds, onToggle, onCreate, accent }: TagPickerProps) {
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [filter, setFilter] = useState('')
  const [error, setError] = useState<string | null>(null)
  const classes = accentClasses[accent]

  // Tag đã chọn luôn hiện để còn bỏ chọn được, dù không khớp từ khóa lọc
  const visibleTags = tags.filter((tag) => selectedIds.includes(tag.id) || matchesSearch(tag.name, filter))

  async function handleCreate() {
    const name = capitalizeWords(newName)
    if (!name) return
    setError(null)

    // Nếu tag đã tồn tại sẵn thì chọn luôn thay vì gọi API tạo trùng
    const existing = tags.find(
      (t) =>
        t.name.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi') ||
        normalizeVietnamese(t.name) === normalizeVietnamese(name),
    )
    if (existing) {
      if (!selectedIds.includes(existing.id)) onToggle(existing.id)
      setNewName('')
      return
    }

    setCreating(true)
    try {
      const tag = await onCreate(name)
      setNewName('')
      if (!selectedIds.includes(tag.id)) onToggle(tag.id)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thêm được.'
      setError(msg.includes('duplicate key') ? 'Tên này đã tồn tại.' : msg)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
      {tags.length > 6 && (
        <div className="relative mb-2">
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Gõ để lọc nhanh (không cần dấu)…"
            className={`w-full rounded-lg border px-3 py-1.5 pr-8 text-xs shadow-sm outline-none transition focus:ring-2 ${fieldClass} ${classes.ring}`}
          />
          {filter && (
            <button
              type="button"
              onClick={() => setFilter('')}
              aria-label="Xóa lọc"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-100"
            >
              <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {visibleTags.map((tag) => {
          const active = selectedIds.includes(tag.id)
          return (
            <button
              key={tag.id}
              type="button"
              onClick={() => onToggle(tag.id)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                active
                  ? classes.active
                  : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {tag.name}
            </button>
          )
        })}
        {tags.length === 0 && <span className="text-xs text-slate-400">Chưa có, thêm mới bên dưới.</span>}
        {tags.length > 0 && visibleTags.length === 0 && (
          <span className="text-xs text-slate-400">Không có tag nào khớp "{filter}".</span>
        )}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          value={newName}
          onChange={(e) => {
            setNewName(e.target.value)
            if (error) setError(null)
          }}
          onBlur={() => setNewName((prev) => capitalizeWords(prev))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void handleCreate()
            }
          }}
          placeholder="Thêm mới nhanh…"
          className={`w-full rounded-lg border px-3 py-1.5 text-xs shadow-sm outline-none transition focus:ring-2 ${fieldClass} ${classes.ring}`}
        />
        <button
          type="button"
          onClick={() => void handleCreate()}
          disabled={creating || !newName.trim()}
          className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
        >
          + Thêm
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-rose-500">{error}</p>}
    </div>
  )
}
