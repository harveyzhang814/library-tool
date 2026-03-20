import { OpenAPIHono, createRoute } from '@hono/zod-openapi'
import { z } from 'zod'
import { v4 as uuidv4 } from 'uuid'
import type Database from 'better-sqlite3'
import {
  ListSchema, CreateListSchema, UpdateListSchema,
  SetListBooksSchema, UpdateBookInListSchema, ErrorSchema,
  AddBookToListSchema, BookListEntrySchema,
} from '../schemas.js'

export function createListsRouter(db: Database.Database) {
  const router = new OpenAPIHono()

  // Prepared statements (reused across requests)
  const insertBookList = db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)')
  const deleteBookLists = db.prepare('DELETE FROM book_lists WHERE list_id = ?')

  // GET /api/lists
  router.openapi(
    createRoute({
      method: 'get', path: '/api/lists',
      tags: ['Lists'], summary: '获取所有书单',
      responses: {
        200: { content: { 'application/json': { schema: z.array(ListSchema) } }, description: '书单列表' },
      },
    }),
    (c) => {
      const lists = db.prepare(`
        SELECT l.id, l.name, l.description, l.created_at, COUNT(bl.book_id) as book_count
        FROM lists l LEFT JOIN book_lists bl ON bl.list_id = l.id
        GROUP BY l.id ORDER BY l.created_at DESC
      `).all()
      return c.json(lists)
    }
  )

  // POST /api/lists
  router.openapi(
    createRoute({
      method: 'post', path: '/api/lists',
      tags: ['Lists'], summary: '创建书单',
      request: { body: { content: { 'application/json': { schema: CreateListSchema } } } },
      responses: {
        201: { content: { 'application/json': { schema: ListSchema } }, description: '创建成功' },
      },
    }),
    (c) => {
      const data = c.req.valid('json')
      const id = uuidv4()
      const now = new Date().toISOString()
      db.prepare('INSERT INTO lists (id, name, description, created_at) VALUES (?, ?, ?, ?)').run(
        id, data.name, data.description ?? null, now
      )
      return c.json(db.prepare('SELECT id, name, description, created_at, 0 as book_count FROM lists WHERE id = ?').get(id), 201)
    }
  )

  // GET /api/lists/:id
  router.openapi(
    createRoute({
      method: 'get', path: '/api/lists/{id}',
      tags: ['Lists'], summary: '获取书单详情',
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: { content: { 'application/json': { schema: ListSchema.extend({ books: z.array(z.any()) }) } }, description: '书单详情' },
        404: { content: { 'application/json': { schema: ErrorSchema } }, description: '未找到' },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param')
      const list = db.prepare('SELECT * FROM lists WHERE id = ?').get(id)
      if (!list) return c.json({ error: 'List not found' }, 404)
      const books = db.prepare(`
        SELECT b.*, bl.position FROM books b
        JOIN book_lists bl ON bl.book_id = b.id
        WHERE bl.list_id = ? ORDER BY bl.position ASC
      `).all(id)
      return c.json({ ...list, books })
    }
  )

  // PATCH /api/lists/:id
  router.openapi(
    createRoute({
      method: 'patch', path: '/api/lists/{id}',
      tags: ['Lists'], summary: '更新书单',
      request: {
        params: z.object({ id: z.string() }),
        body: { content: { 'application/json': { schema: UpdateListSchema } } },
      },
      responses: {
        200: { content: { 'application/json': { schema: ListSchema } }, description: '更新成功' },
        404: { content: { 'application/json': { schema: ErrorSchema } }, description: '未找到' },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param')
      const existing = db.prepare('SELECT * FROM lists WHERE id = ?').get(id) as any
      if (!existing) return c.json({ error: 'List not found' }, 404)
      const data = c.req.valid('json')
      db.prepare('UPDATE lists SET name = ?, description = ? WHERE id = ?').run(
        data.name ?? existing.name,
        data.description !== undefined ? data.description : existing.description,
        id
      )
      return c.json(db.prepare(`
        SELECT l.id, l.name, l.description, l.created_at, COUNT(bl.book_id) as book_count
        FROM lists l LEFT JOIN book_lists bl ON bl.list_id = l.id
        WHERE l.id = ?
        GROUP BY l.id
      `).get(id))
    }
  )

  // DELETE /api/lists/:id
  router.openapi(
    createRoute({
      method: 'delete', path: '/api/lists/{id}',
      tags: ['Lists'], summary: '删除书单（不删除书籍）',
      request: { params: z.object({ id: z.string() }) },
      responses: {
        204: { description: '删除成功' },
        404: { content: { 'application/json': { schema: ErrorSchema } }, description: '未找到' },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param')
      if (!db.prepare('SELECT id FROM lists WHERE id = ?').get(id)) return c.json({ error: 'List not found' }, 404)
      db.prepare('DELETE FROM lists WHERE id = ?').run(id)
      return new Response(null, { status: 204 })
    }
  )

  // PUT /api/lists/:id/books
  router.openapi(
    createRoute({
      method: 'put', path: '/api/lists/{id}/books',
      tags: ['Lists'], summary: '全量替换书单书籍',
      request: {
        params: z.object({ id: z.string() }),
        body: { content: { 'application/json': { schema: SetListBooksSchema } } },
      },
      responses: {
        200: { content: { 'application/json': { schema: z.array(z.any()) } }, description: '当前书单书籍' },
        400: { content: { 'application/json': { schema: ErrorSchema } }, description: 'position 重复' },
        404: { content: { 'application/json': { schema: ErrorSchema } }, description: '未找到' },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param')
      if (!db.prepare('SELECT id FROM lists WHERE id = ?').get(id)) return c.json({ error: 'List not found' }, 404)

      const items = c.req.valid('json')
      const positions = items.map((i) => i.position)
      if (new Set(positions).size !== positions.length) {
        return c.json({ error: 'Duplicate position values', code: 'DUPLICATE_POSITION' }, 400)
      }

      const replace = db.transaction(() => {
        deleteBookLists.run(id)
        for (const { book_id, position } of items) {
          insertBookList.run(book_id, id, position)
        }
      })
      replace()

      return c.json(db.prepare('SELECT * FROM book_lists WHERE list_id = ? ORDER BY position').all(id))
    }
  )

  // PATCH /api/lists/:id/books/:book_id
  router.openapi(
    createRoute({
      method: 'patch', path: '/api/lists/{id}/books/{book_id}',
      tags: ['Lists'], summary: '更新书在书单中的排序',
      request: {
        params: z.object({ id: z.string(), book_id: z.string() }),
        body: { content: { 'application/json': { schema: UpdateBookInListSchema } } },
      },
      responses: {
        200: { content: { 'application/json': { schema: z.any() } }, description: '更新成功' },
        400: { content: { 'application/json': { schema: ErrorSchema } }, description: 'position 冲突' },
        404: { content: { 'application/json': { schema: ErrorSchema } }, description: '未找到' },
      },
    }),
    (c) => {
      const { id, book_id } = c.req.valid('param')
      const existing = db.prepare('SELECT * FROM book_lists WHERE list_id = ? AND book_id = ?').get(id, book_id)
      if (!existing) return c.json({ error: 'Book not in list' }, 404)

      const { position } = c.req.valid('json')
      const conflict = db.prepare('SELECT 1 FROM book_lists WHERE list_id = ? AND position = ? AND book_id != ?').get(id, position, book_id)
      if (conflict) return c.json({ error: 'Position already taken', code: 'DUPLICATE_POSITION' }, 400)

      db.prepare('UPDATE book_lists SET position = ? WHERE list_id = ? AND book_id = ?').run(position, id, book_id)
      return c.json(db.prepare('SELECT * FROM book_lists WHERE list_id = ? AND book_id = ?').get(id, book_id))
    }
  )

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

      try {
        insertBookList.run(book_id, id, position)
      } catch {
        return c.json({ error: 'Position conflict, please retry', code: 'POSITION_CONFLICT' }, 409)
      }
      return c.json(
        db.prepare('SELECT book_id, list_id, position FROM book_lists WHERE list_id = ? AND book_id = ?').get(id, book_id),
        201
      )
    }
  )

  return router
}
