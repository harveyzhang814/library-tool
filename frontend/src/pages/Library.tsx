import { useEffect, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { books as booksApi, tags as tagsApi } from '../api/client'
import type { Book, Tag } from '../api/client'
import BookCard from '../components/BookCard'
import FilterBar from '../components/FilterBar'

export default function Library() {
  const [params] = useSearchParams()
  const [data, setData] = useState<{ data: Book[]; total: number } | null>(null)
  const [tagList, setTagList] = useState<Tag[]>([])
  const [loading, setLoading] = useState(true)

  const q = params.get('q') ?? undefined
  const status = params.get('status') ?? undefined
  const tag_id = params.get('tag_id') ?? undefined
  const page = Number(params.get('page') ?? 1)

  useEffect(() => {
    tagsApi.list().then(setTagList)
  }, [])

  useEffect(() => {
    setLoading(true)
    const query: Record<string, string> = { page: String(page), limit: '24' }
    if (q) query.q = q
    if (status) query.status = status
    if (tag_id) query.tag_id = tag_id
    booksApi.list(query).then(setData).finally(() => setLoading(false))
  }, [q, status, tag_id, page])

  return (
    <div className="space-y-7">
      <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-4 border-b border-[var(--line)] pb-6">
        <div>
          <p className="swiss-label mb-2">Library Index</p>
          <h1 className="swiss-section-title">书库</h1>
        </div>
        <Link
          to="/books/new"
          className="ui-btn-primary px-4 py-2 text-sm font-medium cursor-pointer"
        >
          + 添加书籍
        </Link>
      </div>

      <FilterBar tags={tagList} />

      {loading ? (
        <p className="text-[var(--muted)] text-sm">加载中…</p>
      ) : data?.data.length === 0 ? (
        <p className="text-[var(--muted)] text-sm">没有找到书籍</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {data?.data.map(book => <BookCard key={book.id} book={book} />)}
        </div>
      )}

      {data && data.total > 24 && (
        <div className="flex justify-center gap-2 mt-8">
          {Array.from({ length: Math.ceil(data.total / 24) }, (_, i) => i + 1).map(p => (
            <Link
              key={p}
              to={`?${new URLSearchParams({ ...Object.fromEntries(params), page: String(p) })}`}
              className={`px-3 py-1 border text-sm transition-colors ${p === page ? 'border-[var(--line-strong)] text-[var(--ink)] bg-white' : 'border-[var(--line)] text-[var(--muted)] hover:border-[var(--line-strong)]'}`}
            >
              {p}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
