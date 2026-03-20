const BASE = '/api'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    throw Object.assign(new Error(err.error ?? 'Request failed'), { status: res.status })
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

// ── Types ─────────────────────────────────────────────────────────────────
export type BookStatus = 'unread' | 'reading' | 'finished'

export interface Book {
  id: string; title: string; author: string | null; description: string | null
  status: BookStatus; progress: number
  file_name: string | null; file_size: number | null; mime_type: string | null
  created_at: string; updated_at: string
  tags?: Tag[]; lists?: { id: string; name: string }[]
}

export interface Tag { id: number; name: string; book_count?: number }
export interface BookList { id: string; name: string; description: string | null; created_at: string; book_count?: number }

// ── Books ─────────────────────────────────────────────────────────────────
export const books = {
  list: (params?: Record<string, string | number>) => {
    const q = params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''
    return request<{ data: Book[]; total: number; page: number; limit: number }>(`/books${q}`)
  },
  get: (id: string) => request<Book>(`/books/${id}`),
  create: (data: Partial<Book>) => request<Book>('/books', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<Book>) => request<Book>(`/books/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => request<void>(`/books/${id}`, { method: 'DELETE' }),
  setTags: (id: string, tag_ids: number[]) => request<Tag[]>(`/books/${id}/tags`, { method: 'PUT', body: JSON.stringify({ tag_ids }) }),
  uploadFile: (id: string, file: File) => {
    const fd = new FormData(); fd.append('file', file)
    return fetch(`${BASE}/books/${id}/file`, { method: 'POST', body: fd }).then(r => r.json())
  },
  downloadFileUrl: (id: string) => `${BASE}/books/${id}/file`,
  deleteFile: (id: string) => request<void>(`/books/${id}/file`, { method: 'DELETE' }),
}

// ── Tags ─────────────────────────────────────────────────────────────────
export const tags = {
  list: () => request<Tag[]>('/tags'),
  create: (name: string) => request<Tag>('/tags', { method: 'POST', body: JSON.stringify({ name }) }),
  delete: (id: number) => request<void>(`/tags/${id}`, { method: 'DELETE' }),
}

// ── Lists ─────────────────────────────────────────────────────────────────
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
    request<{ book_id: string; list_id: string; position: number }>(`/lists/${listId}/books`, { method: 'POST', body: JSON.stringify({ book_id: bookId }) }),
}
