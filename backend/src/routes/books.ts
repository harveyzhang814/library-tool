import { OpenAPIHono, createRoute } from '@hono/zod-openapi'
import { z } from 'zod'
import { v4 as uuidv4 } from 'uuid'
import * as fsModule from 'fs'
import * as pathModule from 'path'
import type Database from 'better-sqlite3'
import {
  BookSchema, CreateBookSchema, UpdateBookSchema,
  BookListQuerySchema, SetBookTagsSchema, ErrorSchema,
} from '../schemas.js'

// Schema for list responses (without tags and lists fields)
const BookListItemSchema = BookSchema.omit({ tags: true, lists: true })

export function createBooksRouter(db: Database.Database) {
  const router = new OpenAPIHono()

  // Prepare statements for book_tags operations
  const insertBookTag = db.prepare('INSERT INTO book_tags (book_id, tag_id) VALUES (?, ?)')
  const deleteBookTags = db.prepare('DELETE FROM book_tags WHERE book_id = ?')

  // GET /api/books
  router.openapi(
    createRoute({
      method: 'get', path: '/api/books',
      tags: ['Books'], summary: '获取书籍列表',
      request: { query: BookListQuerySchema },
      responses: {
        200: {
          content: { 'application/json': { schema: z.object({ data: z.array(BookListItemSchema), total: z.number(), page: z.number(), limit: z.number() }) } },
          description: '书籍列表',
        },
      },
    }),
    (c) => {
      const { q, status, tag_id, list_id, page, limit } = c.req.valid('query')
      const offset = (page - 1) * limit

      let where = '1=1'
      const params: unknown[] = []

      if (q) { where += ' AND (b.title LIKE ? OR b.author LIKE ?)'; params.push(`%${q}%`, `%${q}%`) }
      if (status) { where += ' AND b.status = ?'; params.push(status) }
      if (tag_id) { where += ' AND EXISTS (SELECT 1 FROM book_tags bt WHERE bt.book_id = b.id AND bt.tag_id = ?)'; params.push(tag_id) }
      if (list_id) { where += ' AND EXISTS (SELECT 1 FROM book_lists bl WHERE bl.book_id = b.id AND bl.list_id = ?)'; params.push(list_id) }

      const total = (db.prepare(`SELECT COUNT(*) as cnt FROM books b WHERE ${where}`).get(...params) as any).cnt
      const books = db.prepare(`SELECT * FROM books b WHERE ${where} ORDER BY b.created_at DESC LIMIT ? OFFSET ?`).all(...params, limit, offset)

      return c.json({ data: books, total, page, limit })
    }
  )

  // POST /api/books
  router.openapi(
    createRoute({
      method: 'post', path: '/api/books',
      tags: ['Books'], summary: '创建书籍',
      request: { body: { content: { 'application/json': { schema: CreateBookSchema } } } },
      responses: {
        201: { content: { 'application/json': { schema: BookSchema } }, description: '创建成功' },
        400: { content: { 'application/json': { schema: ErrorSchema } }, description: '参数错误' },
      },
    }),
    (c) => {
      const data = c.req.valid('json')
      const id = uuidv4()
      const now = new Date().toISOString()

      let { status = 'unread', progress = 0 } = data
      if (status === 'finished') progress = 100
      if (status === 'unread') progress = 0

      db.prepare(`
        INSERT INTO books (id, title, author, description, status, progress, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, data.title, data.author ?? null, data.description ?? null, status, progress, now, now)

      const book = db.prepare('SELECT * FROM books WHERE id = ?').get(id)
      return c.json(book, 201)
    }
  )

  // GET /api/books/:id
  router.openapi(
    createRoute({
      method: 'get', path: '/api/books/{id}',
      tags: ['Books'], summary: '获取单本书',
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: { content: { 'application/json': { schema: BookSchema } }, description: '书籍详情' },
        404: { content: { 'application/json': { schema: ErrorSchema } }, description: '未找到' },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param')
      const book = db.prepare('SELECT * FROM books WHERE id = ?').get(id) as any
      if (!book) return c.json({ error: 'Book not found' }, 404)

      const tags = db.prepare('SELECT t.id, t.name FROM tags t JOIN book_tags bt ON bt.tag_id = t.id WHERE bt.book_id = ?').all(id)
      const lists = db.prepare('SELECT l.id, l.name FROM lists l JOIN book_lists bl ON bl.list_id = l.id WHERE bl.book_id = ?').all(id)

      return c.json({ ...book, tags, lists })
    }
  )

  // PATCH /api/books/:id
  router.openapi(
    createRoute({
      method: 'patch', path: '/api/books/{id}',
      tags: ['Books'], summary: '更新书籍',
      request: {
        params: z.object({ id: z.string() }),
        body: { content: { 'application/json': { schema: UpdateBookSchema } } },
      },
      responses: {
        200: { content: { 'application/json': { schema: BookSchema } }, description: '更新成功' },
        404: { content: { 'application/json': { schema: ErrorSchema } }, description: '未找到' },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param')
      const existing = db.prepare('SELECT * FROM books WHERE id = ?').get(id) as any
      if (!existing) return c.json({ error: 'Book not found' }, 404)

      const data = c.req.valid('json')

      let { status, progress } = { ...existing, ...data }
      if (data.status === 'finished') progress = 100
      else if (data.status === 'unread') progress = 0
      else if (data.progress !== undefined) progress = data.progress

      const now = new Date().toISOString()
      db.prepare(`
        UPDATE books SET
          title = ?, author = ?, description = ?, status = ?, progress = ?, updated_at = ?
        WHERE id = ?
      `).run(
        data.title ?? existing.title,
        data.author !== undefined ? data.author : existing.author,
        data.description !== undefined ? data.description : existing.description,
        status, progress, now, id
      )

      return c.json(db.prepare('SELECT * FROM books WHERE id = ?').get(id))
    }
  )

  // DELETE /api/books/:id
  router.openapi(
    createRoute({
      method: 'delete', path: '/api/books/{id}',
      tags: ['Books'], summary: '删除书籍',
      request: { params: z.object({ id: z.string() }) },
      responses: {
        204: { description: '删除成功' },
        404: { content: { 'application/json': { schema: ErrorSchema } }, description: '未找到' },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param')
      const existing = db.prepare('SELECT * FROM books WHERE id = ?').get(id)
      if (!existing) return c.json({ error: 'Book not found' }, 404)

      // 先删数据库记录（ON DELETE CASCADE 会自动清理关联表）
      db.prepare('DELETE FROM books WHERE id = ?').run(id)

      // 再尝试清理 NAS 目录（失败只警告，不影响响应）
      const nasRoot = process.env.NAS_ROOT
      if (nasRoot && (existing as any).file_name) {
        try {
          const dir = pathModule.join(nasRoot, 'eBook', id)
          fsModule.rmSync(dir, { recursive: true, force: true })
        } catch (err) {
          console.warn(`[books] Failed to delete NAS dir for ${id}:`, err)
        }
      }

      return new Response(null, { status: 204 })
    }
  )

  // PUT /api/books/:id/tags
  router.openapi(
    createRoute({
      method: 'put', path: '/api/books/{id}/tags',
      tags: ['Books'], summary: '全量替换书籍标签',
      request: {
        params: z.object({ id: z.string() }),
        body: { content: { 'application/json': { schema: SetBookTagsSchema } } },
      },
      responses: {
        200: { content: { 'application/json': { schema: z.array(z.object({ id: z.number(), name: z.string() })) } }, description: '当前标签列表' },
        404: { content: { 'application/json': { schema: ErrorSchema } }, description: '未找到' },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param')
      const existing = db.prepare('SELECT id FROM books WHERE id = ?').get(id)
      if (!existing) return c.json({ error: 'Book not found' }, 404)

      const { tag_ids } = c.req.valid('json')

      const replaceTags = db.transaction((bookId: string, tagIds: number[]) => {
        deleteBookTags.run(bookId)
        for (const tagId of tagIds) {
          insertBookTag.run(bookId, tagId)
        }
      })
      replaceTags(id, tag_ids)

      const tags = db.prepare('SELECT t.id, t.name FROM tags t JOIN book_tags bt ON bt.tag_id = t.id WHERE bt.book_id = ?').all(id)
      return c.json(tags)
    }
  )

  return router
}
