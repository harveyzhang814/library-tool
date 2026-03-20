import { OpenAPIHono } from '@hono/zod-openapi'
import { swaggerUI } from '@hono/swagger-ui'
import { serve } from '@hono/node-server'
import fs from 'fs'
import { createDb } from './db.js'
import { createBooksRouter } from './routes/books.js'
import { createTagsRouter } from './routes/tags.js'
import { createListsRouter } from './routes/lists.js'
import { createFilesRouter } from './routes/files.js'
import { assertNasDirectoryStandardized } from './nas-bootstrap.js'

// ── 环境校验 ────────────────────────────────────────────────────────────────
const NAS_ROOT = process.env.NAS_ROOT
if (!NAS_ROOT) {
  console.error('❌  NAS_ROOT 环境变量未设置，服务拒绝启动。')
  process.exit(1)
}
if (!fs.existsSync(NAS_ROOT)) {
  console.error(`❌  NAS_ROOT 目录不存在：${NAS_ROOT}`)
  process.exit(1)
}

const DB_PATH = process.env.DATABASE_PATH ?? './data/librarian.db'
const PORT = Number(process.env.PORT ?? 3000)

// ── 数据库 ──────────────────────────────────────────────────────────────────
const db = createDb(DB_PATH)

// 启动时仅校验 NAS 目录结构，不做迁移
try {
  assertNasDirectoryStandardized(NAS_ROOT)
} catch (err) {
  console.error(`❌  NAS 目录未标准化：${(err as Error).message}`)
  console.error('👉  请先执行：npm run bootstrap:nas --workspace backend')
  process.exit(1)
}

// ── 应用 ────────────────────────────────────────────────────────────────────
const app = new OpenAPIHono()

app.route('/', createBooksRouter(db))
app.route('/', createTagsRouter(db))
app.route('/', createListsRouter(db))
app.route('/', createFilesRouter(db))

// OpenAPI spec
app.doc('/openapi.json', {
  openapi: '3.1.0',
  info: { title: 'Librarian Agent API', version: '1.0.0', description: 'eBook 管理 API' },
})

// Swagger UI
app.get('/docs', swaggerUI({ url: '/openapi.json' }))

// ── 启动 ────────────────────────────────────────────────────────────────────
serve({ fetch: app.fetch, port: PORT }, () => {
  console.log(`✅  Librarian API running on http://localhost:${PORT}`)
  console.log(`📚  Swagger UI: http://localhost:${PORT}/docs`)
})
