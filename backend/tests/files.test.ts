import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createTestDb } from './setup.js'
import { createFilesRouter } from '../src/routes/files.js'
import fs from 'fs'
import path from 'path'
import os from 'os'
import type Database from 'better-sqlite3'

let db: Database.Database
let app: ReturnType<typeof createFilesRouter>
let tmpDir: string

beforeEach(() => {
  db = createTestDb()
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'librarian-test-'))
  process.env.NAS_ROOT = tmpDir
  app = createFilesRouter(db)
  // 插入测试书籍
  db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('book1', 'Test Book')
})

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
  delete process.env.NAS_ROOT
})

describe('POST /api/books/:id/file', () => {
  it('uploads file and updates book metadata', async () => {
    const formData = new FormData()
    formData.append('file', new Blob(['hello epub'], { type: 'application/epub+zip' }), 'test.epub')

    const res = await app.request('/api/books/book1/file', {
      method: 'POST',
      body: formData,
    })
    expect(res.status).toBe(200)

    const book = db.prepare('SELECT file_name, mime_type FROM books WHERE id = ?').get('book1') as any
    expect(book.file_name).toBe('test.epub')
    expect(book.mime_type).toBe('application/epub+zip')

    const filePath = path.join(tmpDir, 'eBook', 'book1', 'test.epub')
    expect(fs.existsSync(filePath)).toBe(true)
  })

  it('overwrites existing file when re-uploading', async () => {
    // 先手动写入旧文件
    const dir = path.join(tmpDir, 'eBook', 'book1')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'old.epub'), 'old content')
    db.prepare('UPDATE books SET file_name = ?, mime_type = ?, file_size = ? WHERE id = ?').run('old.epub', 'application/epub+zip', 11, 'book1')

    // 上传新文件
    const formData = new FormData()
    formData.append('file', new Blob(['new content'], { type: 'application/epub+zip' }), 'new.epub')
    const res = await app.request('/api/books/book1/file', { method: 'POST', body: formData })
    expect(res.status).toBe(200)

    // 旧文件应被删除
    expect(fs.existsSync(path.join(dir, 'old.epub'))).toBe(false)
    // 新文件应存在
    expect(fs.existsSync(path.join(dir, 'new.epub'))).toBe(true)
    // 元数据应更新
    const book = db.prepare('SELECT file_name FROM books WHERE id = ?').get('book1') as any
    expect(book.file_name).toBe('new.epub')
  })
})

describe('GET /api/books/:id/file', () => {
  it('downloads file with correct headers', async () => {
    const dir = path.join(tmpDir, 'eBook', 'book1')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'test.epub'), 'epub content')
    db.prepare('UPDATE books SET file_name = ?, mime_type = ?, file_size = ? WHERE id = ?')
      .run('test.epub', 'application/epub+zip', 12, 'book1')

    const res = await app.request('/api/books/book1/file')
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="test.epub"')
    expect(res.headers.get('Content-Type')).toContain('application/epub+zip')
    const body = await res.text()
    expect(body).toBe('epub content')
  })

  it('returns 404 when book has no file', async () => {
    const res = await app.request('/api/books/book1/file')
    expect(res.status).toBe(404)
  })
})

describe('DELETE /api/books/:id/file', () => {
  it('deletes file and clears metadata', async () => {
    // 先上传一个文件
    const dir = path.join(tmpDir, 'eBook', 'book1')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'test.epub'), 'content')
    db.prepare('UPDATE books SET file_name = ?, mime_type = ?, file_size = ? WHERE id = ?').run('test.epub', 'application/epub+zip', 7, 'book1')

    const res = await app.request('/api/books/book1/file', { method: 'DELETE' })
    expect(res.status).toBe(204)

    const book = db.prepare('SELECT file_name, file_size, mime_type FROM books WHERE id = ?').get('book1') as any
    expect(book.file_name).toBeNull()
    expect(book.file_size).toBeNull()
    expect(book.mime_type).toBeNull()
    expect(fs.existsSync(path.join(dir, 'test.epub'))).toBe(false)
  })
})
