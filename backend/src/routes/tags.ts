import { OpenAPIHono, createRoute } from '@hono/zod-openapi'
import { z } from 'zod'
import type Database from 'better-sqlite3'
import { TagSchema, CreateTagSchema, ErrorSchema } from '../schemas.js'

export function createTagsRouter(db: Database.Database) {
  const router = new OpenAPIHono()

  // GET /api/tags
  router.openapi(
    createRoute({
      method: 'get', path: '/api/tags',
      tags: ['Tags'], summary: '获取所有标签',
      responses: {
        200: {
          content: { 'application/json': { schema: z.array(TagSchema) } },
          description: '标签列表',
        },
      },
    }),
    (c) => {
      const tags = db.prepare(`
        SELECT t.id, t.name, COUNT(bt.book_id) as book_count
        FROM tags t LEFT JOIN book_tags bt ON bt.tag_id = t.id
        GROUP BY t.id ORDER BY t.name
      `).all()
      return c.json(tags)
    }
  )

  // POST /api/tags
  router.openapi(
    createRoute({
      method: 'post', path: '/api/tags',
      tags: ['Tags'], summary: '创建标签',
      request: { body: { content: { 'application/json': { schema: CreateTagSchema } } } },
      responses: {
        201: { content: { 'application/json': { schema: TagSchema } }, description: '创建成功' },
        409: { content: { 'application/json': { schema: ErrorSchema } }, description: '标签已存在' },
      },
    }),
    (c) => {
      const { name } = c.req.valid('json')
      try {
        const result = db.prepare('INSERT INTO tags (name) VALUES (?)').run(name)
        const tag = db.prepare('SELECT id, name, 0 as book_count FROM tags WHERE id = ?').get(result.lastInsertRowid)
        return c.json(tag, 201)
      } catch {
        return c.json({ error: 'Tag already exists', code: 'DUPLICATE_TAG' }, 409)
      }
    }
  )

  // DELETE /api/tags/:id
  router.openapi(
    createRoute({
      method: 'delete', path: '/api/tags/{id}',
      tags: ['Tags'], summary: '删除标签',
      request: { params: z.object({ id: z.coerce.number() }) },
      responses: {
        204: { description: '删除成功' },
        404: { content: { 'application/json': { schema: ErrorSchema } }, description: '未找到' },
      },
    }),
    (c) => {
      const { id } = c.req.valid('param')
      const existing = db.prepare('SELECT id FROM tags WHERE id = ?').get(id)
      if (!existing) return c.json({ error: 'Tag not found' }, 404)
      db.prepare('DELETE FROM tags WHERE id = ?').run(id)
      return new Response(null, { status: 204 })
    }
  )

  return router
}
