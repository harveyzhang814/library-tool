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
  const [form, setForm] = useState({ name: '', description: '' })

  // Panel state
  const [panelOpen, setPanelOpen] = useState(false)
  const [panelBooks, setPanelBooks] = useState<Book[]>([])
  const [panelLoading, setPanelLoading] = useState(false)
  const [panelError, setPanelError] = useState<string | null>(null)
  const [searchQ, setSearchQ] = useState('')
  const [adding, setAdding] = useState<string | null>(null)

  useEffect(() => {
    if (id) listsApi.get(id).then(l => {
      setList(l)
      setForm({ name: l.name, description: l.description ?? '' })
    }).catch(() => setError('书单加载失败'))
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

  const openPanel = () => {
    setPanelOpen(true)
    setSearchQ('')
  }

  useEffect(() => {
    if (!panelOpen) return
    const delay = searchQ === '' ? 0 : 300
    const timer = setTimeout(() => fetchPanelBooks(searchQ), delay)
    return () => clearTimeout(timer)
  }, [searchQ, panelOpen, fetchPanelBooks])

  const saveField = async (fields: { name?: string; description?: string }) => {
    if (!id) return
    try {
      const updated = await listsApi.update(id, fields)
      setList(prev => prev ? { ...prev, ...updated } : prev)
    } catch {
      setError('保存失败')
    }
  }

  const handleBack = async () => {
    if (id) {
      try {
        await listsApi.update(id, { name: form.name || undefined, description: form.description || undefined })
      } catch {
        // best-effort
      }
    }
    navigate(-1)
  }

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
      <button onClick={handleBack} className="text-sm text-[var(--muted)] hover:text-[var(--ink)] mb-2 block cursor-pointer">← 返回</button>
      <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-4 border-b border-[var(--line)] pb-6">
        <div className="flex-1 mr-4">
          <p className="swiss-label mb-2">List Detail</p>
          <input
            value={form.name}
            onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
            onBlur={() => saveField({ name: form.name || undefined })}
            placeholder="书单名称"
            className="text-3xl font-bold border-b border-[var(--line-strong)] outline-none bg-transparent w-full"
            style={{ fontFamily: 'Syne, sans-serif' }}
          />
          <input
            value={form.description}
            onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
            onBlur={() => saveField({ description: form.description || undefined })}
            placeholder="添加简介…"
            className="text-sm text-[var(--muted)] border-b border-[var(--line)] outline-none bg-transparent w-full mt-2"
          />
        </div>
        <div className="flex gap-2 shrink-0">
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
