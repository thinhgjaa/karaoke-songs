import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { Outlet } from 'react-router-dom'
import { useMidnightPing } from '../hooks/useMidnightPing'
import { createTag, deleteTag, fetchTags, renameTag, type TagTable } from '../lib/api'
import { capitalizeWords } from '../lib/text'
import type { Tag } from '../lib/types'
import { useAuth } from './AuthContext'

interface TagsContextValue {
  artists: Tag[]
  genres: Tag[]
  moods: Tag[]
  loading: boolean
  refreshTags: () => Promise<void>
  createTagAndCache: (table: TagTable, name: string) => Promise<Tag>
  renameTagAndCache: (table: TagTable, id: string, name: string) => Promise<void>
  deleteTagAndCache: (table: TagTable, id: string) => Promise<void>
  tagsFor: (table: TagTable) => Tag[]
}

const TagsContext = createContext<TagsContextValue | null>(null)
const EMPTY_TAGS: Tag[] = []

function setTableTags(
  table: TagTable,
  setArtists: Dispatch<SetStateAction<Tag[]>>,
  setGenres: Dispatch<SetStateAction<Tag[]>>,
  setMoods: Dispatch<SetStateAction<Tag[]>>,
  updater: (prev: Tag[]) => Tag[],
) {
  if (table === 'artists') setArtists((prev) => updater(prev))
  else if (table === 'genres') setGenres((prev) => updater(prev))
  else setMoods((prev) => updater(prev))
}

export function TagsProvider() {
  const { session } = useAuth()
  const userId = session?.user.id ?? null
  const [artists, setArtists] = useState<Tag[]>([])
  const [genres, setGenres] = useState<Tag[]>([])
  const [moods, setMoods] = useState<Tag[]>([])
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null)

  const refreshTags = useCallback(async () => {
    const [artistData, genreData, moodData] = await Promise.all([
      fetchTags('artists'),
      fetchTags('genres'),
      fetchTags('moods'),
    ])
    setArtists(artistData)
    setGenres(genreData)
    setMoods(moodData)
  }, [])

  useEffect(() => {
    if (!userId) return
    let cancelled = false

    Promise.all([fetchTags('artists'), fetchTags('genres'), fetchTags('moods')])
      .then(([artistData, genreData, moodData]) => {
        if (cancelled) return
        setArtists(artistData)
        setGenres(genreData)
        setMoods(moodData)
      })
      .catch(() => {
        /* lỗi do trang con xử lý khi cần */
      })
    .finally(() => {
      if (!cancelled) setLoadedUserId(userId)
    })

  return () => {
    cancelled = true
  }
}, [userId])

useMidnightPing(() => {
if (userId) void refreshTags()
  }, Boolean(userId))

const activeArtists = userId ? artists : EMPTY_TAGS
const activeGenres = userId ? genres : EMPTY_TAGS
const activeMoods = userId ? moods : EMPTY_TAGS
const loading = Boolean(userId) && loadedUserId !== userId

const tagsFor = useCallback(
  (table: TagTable) => {
    if (table === 'artists') return activeArtists
    if (table === 'genres') return activeGenres
    return activeMoods
  },
  [activeArtists, activeGenres, activeMoods],
)

const createTagAndCache = useCallback(async (table: TagTable, name: string) => {
  const tag = await createTag(table, capitalizeWords(name))
  setTableTags(table, setArtists, setGenres, setMoods, (prev) =>
    [...prev, tag].sort((a, b) => a.name.localeCompare(b.name, 'vi')),
  )
  return tag
}, [])

const renameTagAndCache = useCallback(async (table: TagTable, id: string, name: string) => {
  const formatted = capitalizeWords(name)
  await renameTag(table, id, formatted)
  setTableTags(table, setArtists, setGenres, setMoods, (prev) =>
    prev.map((t) => (t.id === id ? { ...t, name: formatted } : t)),
  )
}, [])

const deleteTagAndCache = useCallback(async (table: TagTable, id: string) => {
  await deleteTag(table, id)
  setTableTags(table, setArtists, setGenres, setMoods, (prev) => prev.filter((t) => t.id !== id))
}, [])

const value = useMemo<TagsContextValue>(
  () => ({
    artists: activeArtists,
    genres: activeGenres,
    moods: activeMoods,
    loading,
    refreshTags,
    createTagAndCache,
    renameTagAndCache,
    deleteTagAndCache,
    tagsFor,
  }),
  [
    activeArtists,
    activeGenres,
    activeMoods,
    loading,
    refreshTags,
    createTagAndCache,
    renameTagAndCache,
    deleteTagAndCache,
    tagsFor,
  ],
)

return (
    <TagsContext.Provider value={value}>
      <Outlet />
    </TagsContext.Provider>
    )
}

    export function useTags(): TagsContextValue {
  const ctx = useContext(TagsContext)
    if (!ctx) throw new Error('useTags must be used within TagsProvider')
    return ctx
}
