import { describe, it, expect, beforeEach } from 'vitest'
import { createTestDb } from './setup.js'
import { createListsRouter } from '../src/routes/lists.js'
import type Database from 'better-sqlite3'

let db: Database.Database
let app: ReturnType<typeof createListsRouter>

beforeEach(() => {
  db = createTestDb()
  app = createListsRouter(db)
})

describe('GET /api/lists', () => {
  it('returns empty list initially', async () => {
    const res = await app.request('/api/lists')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([])
  })

  it('returns lists with book_count', async () => {
    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('l1', 'Favorites')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book')
    db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)').run('b1', 'l1', 0)

    const res = await app.request('/api/lists')
    const lists = await res.json()
    expect(lists[0].name).toBe('Favorites')
    expect(lists[0].book_count).toBe(1)
  })
})

describe('POST /api/lists', () => {
  it('creates a list', async () => {
    const res = await app.request('/api/lists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'My Favorites' }),
    })
    expect(res.status).toBe(201)
    const list = await res.json()
    expect(list.name).toBe('My Favorites')
    expect(list.id).toBeTruthy()
  })

  it('rejects missing name with 400', async () => {
    const res = await app.request('/api/lists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    expect(res.status).toBe(400)
  })
})

describe('GET /api/lists/:id', () => {
  it('returns list with books ordered by position', async () => {
    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('l1', 'List')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book B')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b2', 'Book A')
    db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)').run('b2', 'l1', 0)
    db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)').run('b1', 'l1', 10)

    const res = await app.request('/api/lists/l1')
    expect(res.status).toBe(200)
    const list = await res.json()
    expect(list.books).toHaveLength(2)
    expect(list.books[0].id).toBe('b2') // position=0 comes first
  })

  it('returns 404 for nonexistent list', async () => {
    const res = await app.request('/api/lists/nonexistent')
    expect(res.status).toBe(404)
  })
})

describe('PATCH /api/lists/:id', () => {
  it('updates list name', async () => {
    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('l1', 'Old Name')
    const res = await app.request('/api/lists/l1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'New Name' }),
    })
    expect(res.status).toBe(200)
    const list = await res.json()
    expect(list.name).toBe('New Name')
  })

  it('returns 404 for nonexistent list', async () => {
    const res = await app.request('/api/lists/nonexistent', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'X' }),
    })
    expect(res.status).toBe(404)
  })
})

describe('DELETE /api/lists/:id', () => {
  it('deletes list but not books', async () => {
    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('l1', 'List')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book')
    db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)').run('b1', 'l1', 0)

    const res = await app.request('/api/lists/l1', { method: 'DELETE' })
    expect(res.status).toBe(204)

    const book = db.prepare('SELECT id FROM books WHERE id = ?').get('b1')
    expect(book).toBeTruthy() // book still exists

    const list = db.prepare('SELECT id FROM lists WHERE id = ?').get('l1')
    expect(list).toBeUndefined()
  })

  it('returns 404 for nonexistent list', async () => {
    const res = await app.request('/api/lists/nonexistent', { method: 'DELETE' })
    expect(res.status).toBe(404)
  })
})

describe('PUT /api/lists/:id/books', () => {
  it('replaces books in list', async () => {
    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('l1', 'List')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book 1')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b2', 'Book 2')

    const res = await app.request('/api/lists/l1/books', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([{ book_id: 'b1', position: 0 }, { book_id: 'b2', position: 10 }]),
    })
    expect(res.status).toBe(200)
    const items = await res.json()
    expect(items).toHaveLength(2)
  })

  it('rejects duplicate positions with 400', async () => {
    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('l1', 'List')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book 1')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b2', 'Book 2')

    const res = await app.request('/api/lists/l1/books', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([{ book_id: 'b1', position: 5 }, { book_id: 'b2', position: 5 }]),
    })
    expect(res.status).toBe(400)
  })
})

describe('PATCH /api/lists/:id/books/:book_id', () => {
  it('updates position of a single book', async () => {
    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('l1', 'List')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book')
    db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)').run('b1', 'l1', 0)

    const res = await app.request('/api/lists/l1/books/b1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ position: 99 }),
    })
    expect(res.status).toBe(200)
    const updated = db.prepare('SELECT position FROM book_lists WHERE book_id = ? AND list_id = ?').get('b1', 'l1') as { position: number }
    expect(updated.position).toBe(99)
  })

  it('returns 400 when position conflicts', async () => {
    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('l1', 'List')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book 1')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b2', 'Book 2')
    db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)').run('b1', 'l1', 0)
    db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)').run('b2', 'l1', 10)

    const res = await app.request('/api/lists/l1/books/b1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ position: 10 }),
    })
    expect(res.status).toBe(400) // position 10 already taken by b2
  })
})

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
