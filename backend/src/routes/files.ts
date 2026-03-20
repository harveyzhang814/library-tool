import { OpenAPIHono, createRoute } from '@hono/zod-openapi'
import { z } from 'zod'
import fs from 'fs'
import path from 'path'
import type Database from 'better-sqlite3'
import { ErrorSchema } from '../schemas.js'

function getNasRoot(): string {
  const root = process.env.NAS_ROOT
  if (!root) throw new Error('NAS_ROOT not configured')
  return root
}

function getBookDir(nasRoot: string, bookId: string): string {
  return path.join(nasRoot, 'eBook', bookId)
}

export function createFilesRouter(db: Database.Database) {
  const router = new OpenAPIHono()

  // POST /api/books/:id/file
  router.openapi(
    createRoute({
      method: 'post', path: '/api/books/{id}/file', tags: ['Files'], summary: '上传电子书文件',
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: { content: { 'application/json': { schema: z.object({ file_name: z.string(), file_size: z.number(), mime_type: z.string() }) } }, description: '上传成功' },
        404: { content: { 'application/json': { schema: ErrorSchema } }, description: '书籍不存在' },
        503: { content: { 'application/json': { schema: ErrorSchema } }, description: 'NAS 不可用' },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param')
      const existing = db.prepare('SELECT id, file_name FROM books WHERE id = ?').get(id) as any
      if (!existing) return c.json({ error: 'Book not found' }, 404)

      let nasRoot: string
      try { nasRoot = getNasRoot() } catch { return c.json({ error: 'NAS not configured', code: 'NAS_UNAVAILABLE' }, 503) }

      const formData = await c.req.formData()
      const file = formData.get('file') as File | null
      if (!file) return c.json({ error: 'No file provided' }, 400)

      const safeFileName = path.basename(file.name)
      if (!safeFileName) return c.json({ error: 'Invalid file name' }, 400)

      const mimeType = file.type || 'application/octet-stream'
      const bookDir = getBookDir(nasRoot, id)

      try {
        // 若已有旧文件，删除
        if (existing.file_name) {
          const oldPath = path.join(bookDir, existing.file_name)
          if (fs.existsSync(oldPath)) fs.rmSync(oldPath)
        }

        fs.mkdirSync(bookDir, { recursive: true })
        const buffer = Buffer.from(await file.arrayBuffer())
        const filePath = path.join(bookDir, safeFileName)
        fs.writeFileSync(filePath, buffer)

        db.prepare('UPDATE books SET file_name = ?, file_size = ?, mime_type = ?, updated_at = ? WHERE id = ?').run(
          safeFileName, buffer.length, mimeType, new Date().toISOString(), id
        )

        return c.json({ file_name: safeFileName, file_size: buffer.length, mime_type: mimeType })
      } catch (err) {
        console.error('[files] Upload error:', err)
        return c.json({ error: 'Failed to write file to NAS', code: 'NAS_WRITE_ERROR' }, 503)
      }
    }
  )

  // GET /api/books/:id/file
  router.openapi(
    createRoute({
      method: 'get', path: '/api/books/{id}/file', tags: ['Files'], summary: '下载电子书文件',
      request: { params: z.object({ id: z.string() }) },
      responses: {
        200: { content: { 'application/octet-stream': { schema: z.any() } }, description: '文件内容' },
        404: { content: { 'application/json': { schema: ErrorSchema } }, description: '文件不存在' },
        503: { content: { 'application/json': { schema: ErrorSchema } }, description: 'NAS 不可用' },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param')
      const book = db.prepare('SELECT file_name, mime_type FROM books WHERE id = ?').get(id) as any
      if (!book || !book.file_name) return c.json({ error: 'No file for this book' }, 404)

      let nasRoot: string
      try { nasRoot = getNasRoot() } catch { return c.json({ error: 'NAS not configured', code: 'NAS_UNAVAILABLE' }, 503) }

      const safeFileName = path.basename(book.file_name)
      const filePath = path.join(getBookDir(nasRoot, id), safeFileName)
      if (!fs.existsSync(filePath)) return c.json({ error: 'File not found on NAS' }, 404)

      const stream = fs.createReadStream(filePath)
      return new Response(stream as any, {
        headers: {
          'Content-Type': book.mime_type ?? 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${safeFileName}"`,
        },
      })
    }
  )

  // DELETE /api/books/:id/file
  router.openapi(
    createRoute({
      method: 'delete', path: '/api/books/{id}/file', tags: ['Files'], summary: '删除电子书文件',
      request: { params: z.object({ id: z.string() }) },
      responses: {
        204: { description: '删除成功' },
        404: { content: { 'application/json': { schema: ErrorSchema } }, description: '不存在' },
        503: { content: { 'application/json': { schema: ErrorSchema } }, description: 'NAS 不可用' },
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param')
      const book = db.prepare('SELECT file_name FROM books WHERE id = ?').get(id) as any
      if (!book) return c.json({ error: 'Book not found' }, 404)
      if (!book.file_name) return c.json({ error: 'No file to delete' }, 404)

      let nasRoot: string
      try { nasRoot = getNasRoot() } catch { return c.json({ error: 'NAS not configured', code: 'NAS_UNAVAILABLE' }, 503) }

      const safeFileName = path.basename(book.file_name)
      const filePath = path.join(getBookDir(nasRoot, id), safeFileName)
      try {
        if (fs.existsSync(filePath)) fs.rmSync(filePath)
      } catch (err) {
        console.error('[files] Failed to delete file from NAS:', err)
        return c.json({ error: 'Failed to delete file from NAS', code: 'NAS_DELETE_ERROR' }, 503)
      }

      db.prepare('UPDATE books SET file_name = NULL, file_size = NULL, mime_type = NULL, updated_at = ? WHERE id = ?').run(new Date().toISOString(), id)
      return new Response(null, { status: 204 })
    }
  )

  return router
}
