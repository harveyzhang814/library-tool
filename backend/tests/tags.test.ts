import { describe, it, expect, beforeEach } from 'vitest'
import { createTestDb } from './setup.js'
import { createTagsRouter } from '../src/routes/tags.js'
import type Database from 'better-sqlite3'

let db: Database.Database
let app: ReturnType<typeof createTagsRouter>

beforeEach(() => {
  db = createTestDb()
  app = createTagsRouter(db)
})

describe('GET /api/tags', () => {
  it('returns empty list initially', async () => {
    const res = await app.request('/api/tags')
    expect(res.status).toBe(200)
    const tags = await res.json()
    expect(tags).toEqual([])
  })

  it('returns tags with book_count', async () => {
    db.prepare('INSERT INTO tags (name) VALUES (?)').run('fiction')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book')
    const tagId = (db.prepare('SELECT id FROM tags WHERE name = ?').get('fiction') as { id: number }).id
    db.prepare('INSERT INTO book_tags (book_id, tag_id) VALUES (?, ?)').run('b1', tagId)

    const res = await app.request('/api/tags')
    const tags = await res.json()
    expect(tags[0].name).toBe('fiction')
    expect(tags[0].book_count).toBe(1)
  })
})

describe('POST /api/tags', () => {
  it('creates a tag', async () => {
    const res = await app.request('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'sci-fi' }),
    })
    expect(res.status).toBe(201)
    const tag = await res.json()
    expect(tag.name).toBe('sci-fi')
    expect(tag.id).toBeTruthy()
  })

  it('rejects duplicate tag names with 409', async () => {
    db.prepare('INSERT INTO tags (name) VALUES (?)').run('fiction')
    const res = await app.request('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'fiction' }),
    })
    expect(res.status).toBe(409)
  })

  it('rejects empty name with 400', async () => {
    const res = await app.request('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '' }),
    })
    expect(res.status).toBe(400)
  })
})

describe('DELETE /api/tags/:id', () => {
  it('deletes tag and cascades book_tags', async () => {
    db.prepare('INSERT INTO tags (name) VALUES (?)').run('fiction')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book')
    const tagId = (db.prepare('SELECT id FROM tags WHERE name = ?').get('fiction') as { id: number }).id
    db.prepare('INSERT INTO book_tags (book_id, tag_id) VALUES (?, ?)').run('b1', tagId)

    const res = await app.request(`/api/tags/${tagId}`, { method: 'DELETE' })
    expect(res.status).toBe(204)

    const remaining = db.prepare('SELECT * FROM book_tags WHERE tag_id = ?').all(tagId)
    expect(remaining).toHaveLength(0)
  })

  it('returns 404 for nonexistent tag', async () => {
    const res = await app.request('/api/tags/9999', { method: 'DELETE' })
    expect(res.status).toBe(404)
  })
})
