import { useEffect, useState, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { lists as listsApi, books as booksApi } from '../api/client'
import type { Book, BookList } from '../api/client'
import BookCard from '../components/BookCard'

export default function ListDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [list, setList] = useState<(BookList & { books: (Book & { position: number })[] }) | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Panel state
  const [panelOpen, setPanelOpen] = useState(false)
  const [panelBooks, setPanelBooks] = useState<Book[]>([])
  const [panelLoading, setPanelLoading] = useState(false)
  const [panelError, setPanelError] = useState<string | null>(null)
  const [searchQ, setSearchQ] = useState('')
  const [adding, setAdding] = useState<string | null>(null) // book_id currently being added

  useEffect(() => {
    if (id) listsApi.get(id).then(setList).catch(() => setError('书单加载失败'))
  }, [id])

  const fetchPanelBooks = useCallback(async (q: string) => {
    setPanelLoading(true)
    setPanelError(null)
    try {
      const result = await booksApi.list(q ? { q, limit: 100 } : { limit: 100 })
      setPanelBooks(result.data)
    } catch {
      setPanelError('加载失败')
    } finally {
      setPanelLoading(false)
    }
  }, [])

  // Open panel and load books
  const openPanel = () => {
    setPanelOpen(true)
    setSearchQ('')
  }

  // Debounced search
  useEffect(() => {
    if (!panelOpen) return
    const delay = searchQ === '' ? 0 : 300
    const timer = setTimeout(() => fetchPanelBooks(searchQ), delay)
    return () => clearTimeout(timer)
  }, [searchQ, panelOpen, fetchPanelBooks])

  const handleAdd = async (bookId: string) => {
    if (!id || adding) return
    setAdding(bookId)
    try {
      await listsApi.addBook(id, bookId)
      const updated = await listsApi.get(id)
      setList(updated)
    } catch (err: any) {
      if (err?.status !== 409) {
        setPanelError('添加失败')
      }
    } finally {
      setAdding(null)
    }
  }

  const handleDelete = async () => {
    if (!id || !confirm('确认删除书单？')) return
    try {
      await listsApi.delete(id)
      navigate('/lists')
    } catch {
      setError('删除失败')
    }
  }

  if (error) return <p className="text-red-500 text-sm">{error}</p>
  if (!list || !id) return <p className="text-[var(--muted)]">加载中…</p>

  const addedIds = new Set(list.books.map(b => b.id))

  return (
    <div className="space-y-6">
      <button onClick={() => navigate(-1)} className="text-sm text-[var(--muted)] hover:text-[var(--ink)] mb-2 block cursor-pointer">← 返回</button>
      <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-4 border-b border-[var(--line)] pb-6">
        <div>
          <p className="swiss-label mb-2">List Detail</p>
          <h1 className="swiss-section-title mb-2">{list.name}</h1>
          {list.description && <p className="text-[var(--muted)] text-sm">{list.description}</p>}
        </div>
        <div className="flex gap-2">
          <button
            onClick={panelOpen ? () => setPanelOpen(false) : openPanel}
            className="ui-btn px-3 py-1.5 text-sm cursor-pointer"
          >
            {panelOpen ? '收起' : '添加书目'}
          </button>
          <button onClick={handleDelete} className="ui-btn-danger px-3 py-1.5 text-sm cursor-pointer">删除书单</button>
        </div>
      </div>

      {/* Add-book panel */}
      {panelOpen && (
        <div className="ui-card p-4 space-y-3">
          <input
            type="text"
            value={searchQ}
            onChange={e => setSearchQ(e.target.value)}
            placeholder="搜索书名…"
            className="ui-input w-full px-3 py-1.5 text-sm"
            autoFocus
          />
          <div className="max-h-[300px] overflow-y-auto space-y-1">
            {panelLoading && <p className="text-[var(--muted)] text-sm py-2">加载中…</p>}
            {panelError && <p className="text-red-500 text-sm py-2">{panelError}</p>}
            {!panelLoading && !panelError && panelBooks.length === 0 && (
              <p className="text-[var(--muted)] text-sm py-2">暂无书籍</p>
            )}
            {!panelLoading && !panelError && panelBooks.map(book => {
              const isAdded = addedIds.has(book.id)
              return (
                <div key={book.id} className="flex items-center justify-between gap-3 py-1.5 px-2">
                  <div className={`flex-1 min-w-0 ${isAdded ? 'text-[var(--muted)]' : ''}`}>
                    <p className="text-sm font-medium truncate">{book.title}</p>
                    {book.author && <p className="text-xs text-[var(--muted)] truncate">{book.author}</p>}
                  </div>
                  {isAdded ? (
                    <span className="text-xs text-[var(--muted)] shrink-0">已添加</span>
                  ) : (
                    <button
                      onClick={() => handleAdd(book.id)}
                      disabled={adding === book.id}
                      className="ui-btn px-2 py-1 text-xs shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      +
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {list.books.length === 0 ? (
        <p className="text-[var(--muted)] text-sm">书单暂无书籍</p>
      ) : (
        <div className="space-y-4">
          {list.books.map(book => (
            <div key={book.id} className="flex items-center gap-3">
              <div className="flex-1">
                <BookCard book={book} />
              </div>
              <div className="ui-card p-3 flex items-center gap-1 shrink-0">
                <span className="text-xs text-[var(--muted)]">位置</span>
                <input
                  type="number"
                  defaultValue={book.position}
                  min={0}
                  onBlur={async e => {
                    const newPos = Number(e.target.value)
                    if (newPos === book.position) return
                    await listsApi.updateBookPosition(id, book.id, newPos)
                    const updated = await listsApi.get(id)
                    setList(updated)
                  }}
                  className="ui-input w-16 px-2 py-1 text-xs text-center"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
