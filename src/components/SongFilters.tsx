import { SORT_OPTIONS, type FilterKey, type SongFilterValues } from '../hooks/useSongFilters'
import type { Tag } from '../lib/types'

interface SongFiltersProps {
  filters: SongFilterValues
  artists: Tag[]
  genres: Tag[]
  moods: Tag[]
  hasActiveFilters: boolean
  onChange: (key: FilterKey, value: string | number) => void
  onClear: () => void
}

const selectClass =
  'w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm outline-none transition hover:border-slate-300 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-white/10 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:border-white/20'

function TagSelect({
  value,
  tags,
  placeholder,
  onChange,
}: {
  value: string
  tags: Tag[]
  placeholder: string
  onChange: (value: string) => void
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={placeholder} className={selectClass}>
      <option value="">{placeholder}</option>
      {tags.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
    </select>
  )
}

/** Ô tìm kiếm + các bộ lọc + sắp xếp. */
export default function SongFilters({
  filters,
  artists,
  genres,
  moods,
  hasActiveFilters,
  onChange,
  onClear,
}: SongFiltersProps) {
  return (
    <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <div className="relative w-full sm:flex-1">
        <input
          value={filters.search}
          onChange={(e) => onChange('q', e.target.value)}
          placeholder="Tìm tên bài hát, ca sĩ (không cần dấu)…"
          aria-label="Tìm kiếm bài hát"
          className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 pr-9 text-sm shadow-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-white/10 dark:bg-slate-900/60"
        />
        {filters.search && (
          <button
            type="button"
            onClick={() => onChange('q', '')}
            aria-label="Xóa tìm kiếm"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-100"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
        <TagSelect
          value={filters.artist}
          tags={artists}
          placeholder="Mọi ca sĩ"
          onChange={(v) => onChange('artist', v)}
        />
        <TagSelect
          value={filters.genre}
          tags={genres}
          placeholder="Mọi thể loại"
          onChange={(v) => onChange('genre', v)}
        />
        <TagSelect
          value={filters.mood}
          tags={moods}
          placeholder="Mọi tâm trạng"
          onChange={(v) => onChange('mood', v)}
        />
        <select
          value={filters.duet}
          onChange={(e) => onChange('duet', e.target.value)}
          aria-label="Lọc đơn ca / song ca"
          className={selectClass}
        >
          <option value="">Đơn ca &amp; song ca</option>
          <option value="duet">👥 Hát cặp được</option>
          <option value="solo">Chỉ hát đơn</option>
        </select>
        <select
          value={filters.minRating}
          onChange={(e) => onChange('rating', e.target.value)}
          aria-label="Lọc theo đánh giá"
          className={selectClass}
        >
          <option value={0}>Mọi đánh giá</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {'★'.repeat(n)} trở lên
            </option>
          ))}
        </select>
        <select
          value={filters.sort}
          onChange={(e) => onChange('sort', e.target.value)}
          aria-label="Sắp xếp danh sách"
          className={selectClass}
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClear}
            className="col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50 sm:col-auto dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5"
          >
            Xóa lọc
          </button>
        )}
      </div>
    </div>
  )
}
