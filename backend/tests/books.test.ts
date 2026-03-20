import { describe, it, expect, beforeEach } from 'vitest'
import { createTestDb } from './setup.js'
import { createBooksRouter } from '../src/routes/books.js'
import type Database from 'better-sqlite3'

let db: Database.Database
let app: ReturnType<typeof createBooksRouter>

beforeEach(() => {
  db = createTestDb()
  app = createBooksRouter(db)
})

describe('GET /api/books', () => {
  it('returns empty list initially', async () => {
    const res = await app.request('/api/books')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data).toEqual([])
    expect(body.total).toBe(0)
  })

  it('returns books with pagination', async () => {
    db.prepare(`INSERT INTO books (id, title) VALUES (?, ?)`).run('id1', 'Book A')
    db.prepare(`INSERT INTO books (id, title) VALUES (?, ?)`).run('id2', 'Book B')
    db.prepare(`INSERT INTO books (id, title) VALUES (?, ?)`).run('id3', 'Book C')

    const res = await app.request('/api/books?page=1&limit=2')
    const body = await res.json()
    expect(body.data).toHaveLength(2)
    expect(body.total).toBe(3)
  })

  it('filters by status', async () => {
    db.prepare(`INSERT INTO books (id, title, status) VALUES (?, ?, ?)`).run('id1', 'A', 'reading')
    db.prepare(`INSERT INTO books (id, title, status) VALUES (?, ?, ?)`).run('id2', 'B', 'unread')

    const res = await app.request('/api/books?status=reading')
    const body = await res.json()
    expect(body.data).toHaveLength(1)
    expect(body.data[0].title).toBe('A')
  })
})

describe('POST /api/books', () => {
  it('creates a book', async () => {
    const res = await app.request('/api/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Test Book', author: 'Author' }),
    })
    expect(res.status).toBe(201)
    const book = await res.json()
    expect(book.title).toBe('Test Book')
    expect(book.id).toBeTruthy()
  })

  it('rejects missing title', async () => {
    const res = await app.request('/api/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ author: 'No Title' }),
    })
    expect(res.status).toBe(400)
  })

  it('auto-sets progress=100 when creating with status=finished', async () => {
    const res = await app.request('/api/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Done Book', status: 'finished' }),
    })
    expect(res.status).toBe(201)
    const book = await res.json()
    expect(book.progress).toBe(100)
  })
})

describe('PATCH /api/books/:id', () => {
  it('sets progress=100 when status=finished', async () => {
    db.prepare(`INSERT INTO books (id, title, progress) VALUES (?, ?, ?)`).run('id1', 'A', 50)

    const res = await app.request('/api/books/id1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'finished' }),
    })
    const book = await res.json()
    expect(book.progress).toBe(100)
    expect(book.status).toBe('finished')
  })

  it('sets progress=0 when status=unread', async () => {
    db.prepare(`INSERT INTO books (id, title, status, progress) VALUES (?, ?, ?, ?)`).run('id1', 'A', 'reading', 50)

    const res = await app.request('/api/books/id1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'unread' }),
    })
    const book = await res.json()
    expect(book.progress).toBe(0)
  })

  it('returns 404 for nonexistent book', async () => {
    const res = await app.request('/api/books/nonexistent', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'New Title' }),
    })
    expect(res.status).toBe(404)
  })
})

describe('GET /api/books/:id', () => {
  it('returns book with tags and lists', async () => {
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'My Book')
    db.prepare('INSERT INTO tags (name) VALUES (?)').run('fiction')
    const tag = db.prepare('SELECT id FROM tags WHERE name = ?').get('fiction') as { id: number }
    db.prepare('INSERT INTO book_tags (book_id, tag_id) VALUES (?, ?)').run('b1', tag.id)

    const res = await app.request('/api/books/b1')
    expect(res.status).toBe(200)
    const book = await res.json()
    expect(book.title).toBe('My Book')
    expect(book.tags).toHaveLength(1)
    expect(book.tags[0].name).toBe('fiction')
    expect(book.lists).toEqual([])
  })

  it('returns 404 for nonexistent book', async () => {
    const res = await app.request('/api/books/nonexistent')
    expect(res.status).toBe(404)
  })
})

describe('PUT /api/books/:id/tags', () => {
  it('replaces all tags for a book', async () => {
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book')
    db.prepare('INSERT INTO tags (name) VALUES (?)').run('fiction')
    db.prepare('INSERT INTO tags (name) VALUES (?)').run('sci-fi')
    const t1 = db.prepare('SELECT id FROM tags WHERE name = ?').get('fiction') as { id: number }
    const t2 = db.prepare('SELECT id FROM tags WHERE name = ?').get('sci-fi') as { id: number }

    // 先设置一个标签
    await app.request('/api/books/b1/tags', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag_ids: [t1.id] }),
    })

    // 全量替换
    const res = await app.request('/api/books/b1/tags', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag_ids: [t2.id] }),
    })
    expect(res.status).toBe(200)
    const tags = await res.json()
    expect(tags).toHaveLength(1)
    expect(tags[0].name).toBe('sci-fi')
  })

  it('clears all tags when tag_ids is empty array', async () => {
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book')
    db.prepare('INSERT INTO tags (name) VALUES (?)').run('fiction')
    const t1 = db.prepare('SELECT id FROM tags WHERE name = ?').get('fiction') as { id: number }
    db.prepare('INSERT INTO book_tags (book_id, tag_id) VALUES (?, ?)').run('b1', t1.id)

    const res = await app.request('/api/books/b1/tags', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag_ids: [] }),
    })
    expect(res.status).toBe(200)
    const tags = await res.json()
    expect(tags).toHaveLength(0)
  })
})

describe('DELETE /api/books/:id', () => {
  it('deletes a book', async () => {
    db.prepare(`INSERT INTO books (id, title) VALUES (?, ?)`).run('id1', 'A')

    const res = await app.request('/api/books/id1', { method: 'DELETE' })
    expect(res.status).toBe(204)

    const check = db.prepare('SELECT id FROM books WHERE id = ?').get('id1')
    expect(check).toBeUndefined()
  })

  it('returns 404 for nonexistent book', async () => {
    const res = await app.request('/api/books/nonexistent', { method: 'DELETE' })
    expect(res.status).toBe(404)
  })
})
