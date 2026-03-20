import { describe, it, expect } from 'vitest'
import { createTestDb } from './setup.js'

describe('createDb', () => {
  it('creates all required tables', () => {
    const db = createTestDb()
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((r: { name: string }) => r.name)

    expect(tables).toContain('books')
    expect(tables).toContain('tags')
    expect(tables).toContain('book_tags')
    expect(tables).toContain('lists')
    expect(tables).toContain('book_lists')
  })

  it('enforces foreign keys on insert', () => {
    const db = createTestDb()
    expect(() => {
      db.prepare('INSERT INTO book_tags (book_id, tag_id) VALUES (?, ?)').run('nonexistent', 1)
    }).toThrow(/FOREIGN KEY/)
  })

  it('cascades deletion from books to book_tags', () => {
    const db = createTestDb()
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Test Book')
    db.prepare('INSERT INTO tags (name) VALUES (?)').run('fiction')
    const tag = db.prepare('SELECT id FROM tags WHERE name = ?').get('fiction') as { id: number }
    db.prepare('INSERT INTO book_tags (book_id, tag_id) VALUES (?, ?)').run('b1', tag.id)

    db.prepare('DELETE FROM books WHERE id = ?').run('b1')

    const remaining = db.prepare('SELECT * FROM book_tags WHERE book_id = ?').all('b1')
    expect(remaining).toHaveLength(0)
  })

  it('cascades deletion from books to book_lists', () => {
    const db = createTestDb()
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Test Book')
    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('l1', 'Test List')
    db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)').run('b1', 'l1', 0)

    db.prepare('DELETE FROM books WHERE id = ?').run('b1')

    const remaining = db.prepare('SELECT * FROM book_lists WHERE book_id = ?').all('b1')
    expect(remaining).toHaveLength(0)
  })
})
