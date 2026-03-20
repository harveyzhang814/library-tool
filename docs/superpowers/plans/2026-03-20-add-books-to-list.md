# Add Books to List Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an inline book-selection panel to the list detail page so users can search and add books to the current reading list.

**Architecture:** New `POST /api/lists/:id/books` backend endpoint appends a single book to a list (auto-positioning). The frontend `ListDetail` page gains a toggleable panel that fetches books via the existing paginated search API (`?q=`) and renders them with disabled state for already-added books.

**Tech Stack:** Node.js/Hono + better-sqlite3 (sync), @hono/zod-openapi, Zod, React + Vite, Tailwind CSS v4

---

### Task 1: Add Zod schemas to schemas.ts

**Files:**
- Modify: `backend/src/schemas.ts`

- [ ] **Step 1: Add `AddBookToListSchema` and `BookListEntrySchema`**

Open `backend/src/schemas.ts`. After the `UpdateBookInListSchema` block (around line 100), add:

```ts
export const AddBookToListSchema = z.object({
  book_id: z.string().uuid(),
})

export const BookListEntrySchema = z.object({
  book_id: z.string().uuid(),
  list_id: z.string().uuid(),
  position: z.number().int(),
})
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd backend && npx tsc --noEmit
```

Expected: no errors.

---

### Task 2: Write failing tests for POST /api/lists/:id/books

**Files:**
- Modify: `backend/tests/lists.test.ts`

- [ ] **Step 1: Add test suite at the bottom of `backend/tests/lists.test.ts`**

```ts
describe('POST /api/lists/:id/books', () => {
  it('adds a book to a list and returns 201', async () => {
    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('l1', 'List')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book One')

    const res = await app.request('/api/lists/l1/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ book_id: 'b1' }),
    })
    expect(res.status).toBe(201)
    const entry = await res.json()
    expect(entry.book_id).toBe('b1')
    expect(entry.list_id).toBe('l1')
    expect(entry.position).toBe(0)
  })

  it('appends to end: position = max + 1', async () => {
    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('l1', 'List')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book 1')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b2', 'Book 2')
    db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)').run('b1', 'l1', 5)

    const res = await app.request('/api/lists/l1/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ book_id: 'b2' }),
    })
    expect(res.status).toBe(201)
    const entry = await res.json()
    expect(entry.position).toBe(6)
  })

  it('returns 404 when list does not exist', async () => {
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book')

    const res = await app.request('/api/lists/nonexistent/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ book_id: 'b1' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 404 when book does not exist', async () => {
    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('l1', 'List')

    const res = await app.request('/api/lists/l1/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ book_id: '00000000-0000-0000-0000-000000000000' }),
    })
    expect(res.status).toBe(404)
  })

  it('returns 409 when book is already in list', async () => {
    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('l1', 'List')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book')
    db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)').run('b1', 'l1', 0)

    const res = await app.request('/api/lists/l1/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ book_id: 'b1' }),
    })
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.code).toBe('ALREADY_IN_LIST')
  })
})
```

- [ ] **Step 2: Run tests — expect failures**

```bash
npm run test:backend
```

Expected: the new `POST /api/lists/:id/books` tests all fail (route doesn't exist yet). All other tests should still pass.

---

### Task 3: Implement POST /api/lists/:id/books

**Files:**
- Modify: `backend/src/routes/lists.ts`

- [ ] **Step 1: Import new schemas at the top of the router file**

In `backend/src/routes/lists.ts`, update the import from `../schemas.js` to include `AddBookToListSchema` and `BookListEntrySchema`:

```ts
import {
  ListSchema, CreateListSchema, UpdateListSchema,
  SetListBooksSchema, UpdateBookInListSchema, ErrorSchema,
  AddBookToListSchema, BookListEntrySchema,
} from '../schemas.js'
```

- [ ] **Step 2: Add the route inside `createListsRouter`, after the `PATCH /api/lists/:id/books/:book_id` route**

```ts
// POST /api/lists/:id/books
router.openapi(
  createRoute({
    method: 'post', path: '/api/lists/{id}/books',
    tags: ['Lists'], summary: '向书单添加单本书籍',
    request: {
      params: z.object({ id: z.string() }),
      body: { content: { 'application/json': { schema: AddBookToListSchema } } },
    },
    responses: {
      201: { content: { 'application/json': { schema: BookListEntrySchema } }, description: '添加成功' },
      404: { content: { 'application/json': { schema: ErrorSchema } }, description: '书单或书籍不存在' },
      409: { content: { 'application/json': { schema: ErrorSchema } }, description: '书籍已在书单中' },
    },
  }),
  (c) => {
    const { id } = c.req.valid('param')
    const { book_id } = c.req.valid('json')

    if (!db.prepare('SELECT id FROM lists WHERE id = ?').get(id)) {
      return c.json({ error: 'List not found' }, 404)
    }
    if (!db.prepare('SELECT id FROM books WHERE id = ?').get(book_id)) {
      return c.json({ error: 'Book not found' }, 404)
    }
    if (db.prepare('SELECT 1 FROM book_lists WHERE list_id = ? AND book_id = ?').get(id, book_id)) {
      return c.json({ error: 'Book already in list', code: 'ALREADY_IN_LIST' }, 409)
    }

    const maxRow = db.prepare('SELECT MAX(position) as max FROM book_lists WHERE list_id = ?').get(id) as { max: number | null }
    const position = maxRow.max !== null ? maxRow.max + 1 : 0

    db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)').run(book_id, id, position)
    return c.json(
      db.prepare('SELECT book_id, list_id, position FROM book_lists WHERE list_id = ? AND book_id = ?').get(id, book_id),
      201
    )
  }
)
```

- [ ] **Step 3: Run tests — all should pass**

```bash
npm run test:backend
```

Expected: all tests pass, including the 5 new ones.

---

### Task 4: Add `lists.addBook()` to the API client

**Files:**
- Modify: `frontend/src/api/client.ts`

- [ ] **Step 1: Add `addBook` to the `lists` object**

In `frontend/src/api/client.ts`, inside the `lists` export, add after `updateBookPosition`:

```ts
addBook: (listId: string, bookId: string) =>
  request<void>(`/lists/${listId}/books`, {
    method: 'POST',
    body: JSON.stringify({ book_id: bookId }),
  }),
```

The full `lists` export should now look like:

```ts
export const lists = {
  list: () => request<BookList[]>('/lists'),
  get: (id: string) => request<BookList & { books: (Book & { position: number })[] }>(`/lists/${id}`),
  create: (data: { name: string; description?: string }) => request<BookList>('/lists', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<BookList>) => request<BookList>(`/lists/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => request<void>(`/lists/${id}`, { method: 'DELETE' }),
  setBooks: (id: string, items: { book_id: string; position: number }[]) =>
    request<unknown>(`/lists/${id}/books`, { method: 'PUT', body: JSON.stringify(items) }),
  updateBookPosition: (listId: string, bookId: string, position: number) =>
    request<unknown>(`/lists/${listId}/books/${bookId}`, { method: 'PATCH', body: JSON.stringify({ position }) }),
  addBook: (listId: string, bookId: string) =>
    request<void>(`/lists/${listId}/books`, { method: 'POST', body: JSON.stringify({ book_id: bookId }) }),
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npm run build:frontend
```

Expected: no TypeScript errors.

---

### Task 5: Add book-selection panel to ListDetail

**Files:**
- Modify: `frontend/src/pages/ListDetail.tsx`

- [ ] **Step 1: Add state and search logic**

Replace the entire content of `frontend/src/pages/ListDetail.tsx` with:

```tsx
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
    fetchPanelBooks('')
  }

  // Debounced search
  useEffect(() => {
    if (!panelOpen) return
    const timer = setTimeout(() => fetchPanelBooks(searchQ), 300)
    return () => clearTimeout(timer)
  }, [searchQ, panelOpen, fetchPanelBooks])

  const handleAdd = async (bookId: string) => {
    if (!id || adding) return
    setAdding(bookId)
    try {
      await listsApi.addBook(id, bookId)
      const updated = await listsApi.get(id)
      setList(updated)
    } catch {
      // silently ignore (e.g. 409 already in list — button is disabled anyway)
    } finally {
      setAdding(null)
    }
  }

  const handleDelete = async () => {
    if (!confirm('确认删除书单？')) return
    await listsApi.delete(id!)
    navigate('/lists')
  }

  if (error) return <p className="text-red-500 text-sm">{error}</p>
  if (!list) return <p className="text-[var(--muted)]">加载中…</p>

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
                    await listsApi.updateBookPosition(id!, book.id, newPos)
                    const updated = await listsApi.get(id!)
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
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npm run build:frontend
```

Expected: no TypeScript errors.

- [ ] **Step 3: Manual smoke test**

Start both servers:
```bash
# Terminal 1
npm run dev:backend

# Terminal 2
npm run dev:frontend
```

Open `http://localhost:5173`, navigate to a reading list detail page. Verify:
1. "添加书目" button is visible next to "删除书单"
2. Clicking it opens the panel with a search box and book list
3. Books already in the list show "已添加" (grey, no button)
4. Typing in the search box filters results after ~300ms
5. Clicking "+" adds a book; it immediately shows as "已添加"
6. The main book list at the bottom updates to include the new book
7. Clicking "收起" (or "添加书目" again) closes the panel
8. Empty book library shows "暂无书籍"

---

### Task 6: Final verification

- [ ] **Step 1: Run full backend test suite**

```bash
npm run test:backend
```

Expected: all ~50 tests pass (45 existing + 5 new).

- [ ] **Step 2: Run frontend build**

```bash
npm run build:frontend
```

Expected: clean build, no TypeScript errors.
