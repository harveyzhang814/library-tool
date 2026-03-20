# eBook Manager 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个前后端分离的电子书管理 Web 应用，后端提供完整 REST API，前端使用 React。

**Architecture:** Monorepo（npm workspaces），后端 Hono + SQLite，前端 React + Vite + Tailwind。后端通过环境变量 NAS_ROOT 访问 SMB 挂载目录，数据库本地存储。所有路由使用 @hono/zod-openapi 自动生成 OpenAPI 3.1 规格，Swagger UI 挂载于 /docs。

**Tech Stack:** Node.js 20+, Hono, @hono/zod-openapi, @hono/swagger-ui, better-sqlite3, tsx, vitest (backend); React 18, react-router-dom v6, Vite, Tailwind CSS v4, vitest + @testing-library/react (frontend)

---

## 文件结构

```
librarian-agent/
├── package.json                        # npm workspaces 根配置
├── .gitignore
├── .env.example
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── src/
│   │   ├── index.ts                    # 应用入口：挂载路由、OpenAPI、Swagger UI、环境校验
│   │   ├── db.ts                       # SQLite 工厂函数（支持 :memory: 用于测试）
│   │   ├── schemas.ts                  # 全局 Zod schema 定义
│   │   └── routes/
│   │       ├── books.ts                # 书籍 CRUD（接收 db 依赖注入）
│   │       ├── tags.ts                 # 标签管理
│   │       ├── lists.ts                # 书单管理
│   │       └── files.ts                # 文件上传/下载/删除
│   ├── tests/
│   │   ├── setup.ts                    # 测试共用：创建内存 SQLite
│   │   ├── books.test.ts
│   │   ├── tags.test.ts
│   │   ├── lists.test.ts
│   │   └── files.test.ts
│   └── data/                           # librarian.db（gitignored）
└── frontend/
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx                     # react-router-dom 路由配置
        ├── index.css                   # Tailwind + Google Fonts 导入
        ├── api/
        │   └── client.ts              # 类型化 API 客户端
        ├── components/
        │   ├── BookCard.tsx
        │   ├── ListCard.tsx
        │   ├── TagBadge.tsx
        │   ├── ProgressBar.tsx
        │   ├── FilterBar.tsx
        │   └── FileUpload.tsx
        └── pages/
            ├── Library.tsx
            ├── BookDetail.tsx
            ├── Lists.tsx
            ├── ListDetail.tsx
            └── Tags.tsx
```

---

## Task 1: Monorepo 脚手架

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `.env.example`

- [ ] **Step 1: 初始化 git 仓库**

```bash
git init
```

- [ ] **Step 2: 创建根 package.json**

```json
{
  "name": "librarian-agent",
  "private": true,
  "workspaces": ["backend", "frontend"],
  "scripts": {
    "dev:backend": "npm run dev -w backend",
    "dev:frontend": "npm run dev -w frontend",
    "test:backend": "npm run test -w backend",
    "build:frontend": "npm run build -w frontend"
  }
}
```

- [ ] **Step 3: 创建 .gitignore**

```
node_modules/
dist/
backend/data/
.env
*.db
```

- [ ] **Step 4: 创建 .env.example**

```
NAS_ROOT=/Volumes/NAS
PORT=3000
DATABASE_PATH=./data/librarian.db
```

- [ ] **Step 5: 提交**

```bash
git add package.json .gitignore .env.example
git commit -m "chore: init monorepo structure"
```

---

## Task 2: 后端基础配置

**Files:**
- Create: `backend/package.json`
- Create: `backend/tsconfig.json`
- Create: `backend/src/db.ts`
- Create: `backend/tests/setup.ts`

- [ ] **Step 1: 创建 backend/package.json**

```json
{
  "name": "librarian-backend",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "start": "tsx src/index.ts",
    "test": "vitest run"
  },
  "dependencies": {
    "hono": "^4.6.0",
    "@hono/zod-openapi": "^0.18.0",
    "@hono/swagger-ui": "^0.4.0",
    "better-sqlite3": "^11.5.0",
    "uuid": "^11.0.3",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/better-sqlite3": "^7.6.11",
    "@types/uuid": "^10.0.0",
    "tsx": "^4.19.2",
    "typescript": "^5.6.3",
    "vitest": "^2.1.8"
  }
}
```

- [ ] **Step 2: 安装依赖**

```bash
cd backend && npm install
```

- [ ] **Step 3: 创建 backend/tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "outDir": "./dist",
    "esModuleInterop": true
  },
  "include": ["src", "tests"]
}
```

- [ ] **Step 4: 创建 backend/src/db.ts**

```typescript
import Database from 'better-sqlite3'
import fs from 'fs'
import path from 'path'

export function createDb(dbPath: string): Database.Database {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  }

  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'unread'
        CHECK (status IN ('unread', 'reading', 'finished')),
      progress INTEGER NOT NULL DEFAULT 0
        CHECK (progress >= 0 AND progress <= 100),
      file_name TEXT,
      file_size INTEGER,
      mime_type TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS book_tags (
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      tag_id  INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (book_id, tag_id)
    );

    CREATE TABLE IF NOT EXISTS lists (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS book_lists (
      book_id  TEXT    NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      list_id  TEXT    NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
      position INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (book_id, list_id)
    );
  `)

  return db
}
```

- [ ] **Step 5: 创建 backend/tests/setup.ts**

```typescript
import { createDb } from '../src/db.js'
import type Database from 'better-sqlite3'

export function createTestDb(): Database.Database {
  return createDb(':memory:')
}
```

- [ ] **Step 6: 写失败测试（数据库初始化）**

创建 `backend/tests/db.test.ts`：

```typescript
import { describe, it, expect } from 'vitest'
import { createTestDb } from './setup.js'

describe('createDb', () => {
  it('creates all required tables', () => {
    const db = createTestDb()
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((r: any) => r.name)

    expect(tables).toContain('books')
    expect(tables).toContain('tags')
    expect(tables).toContain('book_tags')
    expect(tables).toContain('lists')
    expect(tables).toContain('book_lists')
  })

  it('enforces foreign keys', () => {
    const db = createTestDb()
    expect(() => {
      db.prepare('INSERT INTO book_tags (book_id, tag_id) VALUES (?, ?)').run('nonexistent', 1)
    }).toThrow()
  })
})
```

- [ ] **Step 7: 运行测试，确认失败（db.ts 尚未存在时），然后运行通过**

```bash
cd backend && npm test -- tests/db.test.ts
```

期望：PASS

- [ ] **Step 8: 提交**

```bash
git add backend/
git commit -m "feat(backend): add SQLite initialization with schema"
```

---

## Task 3: Zod Schemas

**Files:**
- Create: `backend/src/schemas.ts`

- [ ] **Step 1: 创建 backend/src/schemas.ts**

```typescript
import { z } from '@hono/zod-openapi'

// ── Books ─────────────────────────────────────────────────────────────────
export const BookStatusSchema = z.enum(['unread', 'reading', 'finished'])

export const BookSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  author: z.string().nullable(),
  description: z.string().nullable(),
  status: BookStatusSchema,
  progress: z.number().int().min(0).max(100),
  file_name: z.string().nullable(),
  file_size: z.number().int().nullable(),
  mime_type: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  tags: z.array(z.object({ id: z.number(), name: z.string() })).optional(),
  lists: z.array(z.object({ id: z.string(), name: z.string() })).optional(),
})

export const CreateBookSchema = z.object({
  title: z.string().min(1),
  author: z.string().optional(),
  description: z.string().optional(),
  status: BookStatusSchema.optional(),
  progress: z.number().int().min(0).max(100).optional(),
})

export const UpdateBookSchema = z.object({
  title: z.string().min(1).optional(),
  author: z.string().optional(),
  description: z.string().optional(),
  status: BookStatusSchema.optional(),
  progress: z.number().int().min(0).max(100).optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: 'At least one field required' }
).refine(
  (data) => !(data.status === 'finished' && data.progress !== undefined && data.progress !== 100),
  { message: 'progress is auto-set to 100 when status=finished; do not pass progress' }
).refine(
  (data) => !(data.status === 'unread' && data.progress !== undefined && data.progress !== 0),
  { message: 'progress is auto-set to 0 when status=unread; do not pass progress' }
)

export const BookListQuerySchema = z.object({
  q: z.string().optional(),
  status: BookStatusSchema.optional(),
  tag_id: z.coerce.number().int().optional(),
  list_id: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

// ── Tags ──────────────────────────────────────────────────────────────────
export const TagSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  book_count: z.number().int().optional(),
})

export const CreateTagSchema = z.object({
  name: z.string().min(1),
})

export const SetBookTagsSchema = z.object({
  tag_ids: z.array(z.number().int()),
})

// ── Lists ─────────────────────────────────────────────────────────────────
export const ListSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  created_at: z.string(),
  book_count: z.number().int().optional(),
})

export const CreateListSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
})

export const UpdateListSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: 'At least one field required' }
)

export const SetListBooksSchema = z.array(
  z.object({
    book_id: z.string().uuid(),
    position: z.number().int().min(0),
  })
)

export const UpdateBookInListSchema = z.object({
  position: z.number().int().min(0),
})

// ── Errors ────────────────────────────────────────────────────────────────
export const ErrorSchema = z.object({
  error: z.string(),
  code: z.string().optional(),
})
```

- [ ] **Step 2: 提交**

```bash
git add backend/src/schemas.ts
git commit -m "feat(backend): add Zod schemas for all entities"
```

---

## Task 4: Books API

**Files:**
- Create: `backend/src/routes/books.ts`
- Create: `backend/tests/books.test.ts`

- [ ] **Step 1: 写失败测试**

创建 `backend/tests/books.test.ts`：

```typescript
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
    // insert 3 books directly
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
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
cd backend && npm test -- tests/books.test.ts
```

期望：FAIL（路由文件不存在）

- [ ] **Step 3: 实现 backend/src/routes/books.ts**

```typescript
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

export function createBooksRouter(db: Database.Database) {
  const router = new OpenAPIHono()

  // GET /api/books
  router.openapi(
    createRoute({
      method: 'get', path: '/api/books',
      tags: ['Books'], summary: '获取书籍列表',
      request: { query: BookListQuerySchema },
      responses: {
        200: {
          content: { 'application/json': { schema: z.object({ data: z.array(BookSchema), total: z.number(), page: z.number(), limit: z.number() }) } },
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

      // status/progress 联动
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

      // status/progress 联动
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
    (c) => {
      const { id } = c.req.valid('param')
      const existing = db.prepare('SELECT * FROM books WHERE id = ?').get(id)
      if (!existing) return c.json({ error: 'Book not found' }, 404)

      // 若有文件，尝试删除 NAS 目录（警告失败，不阻断）
      const nasRoot = process.env.NAS_ROOT
      if (nasRoot && (existing as any).file_name) {
        try {
          const dir = pathModule.join(nasRoot, 'eBook', id)
          fsModule.rmSync(dir, { recursive: true, force: true })
        } catch (err) {
          console.warn(`[books] Failed to delete NAS dir for ${id}:`, err)
        }
      }

      db.prepare('DELETE FROM books WHERE id = ?').run(id)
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
        db.prepare('DELETE FROM book_tags WHERE book_id = ?').run(bookId)
        for (const tagId of tagIds) {
          db.prepare('INSERT INTO book_tags (book_id, tag_id) VALUES (?, ?)').run(bookId, tagId)
        }
      })
      replaceTags(id, tag_ids)

      const tags = db.prepare('SELECT t.id, t.name FROM tags t JOIN book_tags bt ON bt.tag_id = t.id WHERE bt.book_id = ?').all(id)
      return c.json(tags)
    }
  )

  return router
}
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
cd backend && npm test -- tests/books.test.ts
```

期望：所有测试 PASS

- [ ] **Step 5: 提交**

```bash
git add backend/src/routes/books.ts backend/tests/books.test.ts
git commit -m "feat(backend): add books API with TDD"
```

---

## Task 5: Tags API

**Files:**
- Create: `backend/src/routes/tags.ts`
- Create: `backend/tests/tags.test.ts`

- [ ] **Step 1: 写失败测试 — backend/tests/tags.test.ts**

```typescript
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
  it('returns tags with book_count', async () => {
    db.prepare('INSERT INTO tags (name) VALUES (?)').run('fiction')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book')
    const tagId = (db.prepare('SELECT id FROM tags WHERE name = ?').get('fiction') as any).id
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
  })

  it('rejects duplicate tag names', async () => {
    db.prepare('INSERT INTO tags (name) VALUES (?)').run('fiction')
    const res = await app.request('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'fiction' }),
    })
    expect(res.status).toBe(409)
  })
})

describe('DELETE /api/tags/:id', () => {
  it('deletes tag and cascades book_tags', async () => {
    db.prepare('INSERT INTO tags (name) VALUES (?)').run('fiction')
    db.prepare('INSERT INTO books (id, title) VALUES (?, ?)').run('b1', 'Book')
    const tagId = (db.prepare('SELECT id FROM tags WHERE name = ?').get('fiction') as any).id
    db.prepare('INSERT INTO book_tags (book_id, tag_id) VALUES (?, ?)').run('b1', tagId)

    const res = await app.request(`/api/tags/${tagId}`, { method: 'DELETE' })
    expect(res.status).toBe(204)

    const remaining = db.prepare('SELECT * FROM book_tags WHERE tag_id = ?').all(tagId)
    expect(remaining).toHaveLength(0)
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
cd backend && npm test -- tests/tags.test.ts
```

- [ ] **Step 3: 实现 backend/src/routes/tags.ts**

```typescript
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
      responses: { 200: { content: { 'application/json': { schema: z.array(TagSchema) } }, description: '标签列表' } },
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
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
cd backend && npm test -- tests/tags.test.ts
```

- [ ] **Step 5: 提交**

```bash
git add backend/src/routes/tags.ts backend/tests/tags.test.ts
git commit -m "feat(backend): add tags API with TDD"
```

---

## Task 6: Lists API

**Files:**
- Create: `backend/src/routes/lists.ts`
- Create: `backend/tests/lists.test.ts`

- [ ] **Step 1: 写失败测试 — backend/tests/lists.test.ts**

```typescript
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
    const books = await res.json()
    expect(books).toHaveLength(2)
    expect(books[0].book_id).toBe('b1')
  })

  it('rejects duplicate positions', async () => {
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
    const updated = db.prepare('SELECT position FROM book_lists WHERE book_id = ? AND list_id = ?').get('b1', 'l1') as any
    expect(updated.position).toBe(99)
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
cd backend && npm test -- tests/lists.test.ts
```

- [ ] **Step 3: 实现 backend/src/routes/lists.ts**

```typescript
import { OpenAPIHono, createRoute } from '@hono/zod-openapi'
import { z } from 'zod'
import { v4 as uuidv4 } from 'uuid'
import type Database from 'better-sqlite3'
import {
  ListSchema, CreateListSchema, UpdateListSchema,
  SetListBooksSchema, UpdateBookInListSchema, ErrorSchema,
} from '../schemas.js'

export function createListsRouter(db: Database.Database) {
  const router = new OpenAPIHono()

  // GET /api/lists
  router.openapi(
    createRoute({
      method: 'get', path: '/api/lists', tags: ['Lists'], summary: '获取所有书单',
      responses: { 200: { content: { 'application/json': { schema: z.array(ListSchema) } }, description: '书单列表' } },
    }),
    (c) => {
      const lists = db.prepare(`
        SELECT l.*, COUNT(bl.book_id) as book_count
        FROM lists l LEFT JOIN book_lists bl ON bl.list_id = l.id
        GROUP BY l.id ORDER BY l.created_at DESC
      `).all()
      return c.json(lists)
    }
  )

  // POST /api/lists
  router.openapi(
    createRoute({
      method: 'post', path: '/api/lists', tags: ['Lists'], summary: '创建书单',
      request: { body: { content: { 'application/json': { schema: CreateListSchema } } } },
      responses: {
        201: { content: { 'application/json': { schema: ListSchema } }, description: '创建成功' },
      },
    }),
    (c) => {
      const data = c.req.valid('json')
      const id = uuidv4()
      const now = new Date().toISOString()
      db.prepare('INSERT INTO lists (id, name, description, created_at) VALUES (?, ?, ?, ?)').run(id, data.name, data.description ?? null, now)
      return c.json(db.prepare('SELECT *, 0 as book_count FROM lists WHERE id = ?').get(id), 201)
    }
  )

  // GET /api/lists/:id
  router.openapi(
    createRoute({
      method: 'get', path: '/api/lists/{id}', tags: ['Lists'], summary: '获取书单详情',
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
      method: 'patch', path: '/api/lists/{id}', tags: ['Lists'], summary: '更新书单',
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
      return c.json(db.prepare('SELECT * FROM lists WHERE id = ?').get(id))
    }
  )

  // DELETE /api/lists/:id
  router.openapi(
    createRoute({
      method: 'delete', path: '/api/lists/{id}', tags: ['Lists'], summary: '删除书单',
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
      method: 'put', path: '/api/lists/{id}/books', tags: ['Lists'], summary: '全量替换书单书籍',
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
      if (new Set(positions).size !== positions.length) return c.json({ error: 'Duplicate position values', code: 'DUPLICATE_POSITION' }, 400)

      const replace = db.transaction(() => {
        db.prepare('DELETE FROM book_lists WHERE list_id = ?').run(id)
        for (const { book_id, position } of items) {
          db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)').run(book_id, id, position)
        }
      })
      replace()

      return c.json(db.prepare('SELECT * FROM book_lists WHERE list_id = ? ORDER BY position').all(id))
    }
  )

  // PATCH /api/lists/:id/books/:book_id
  router.openapi(
    createRoute({
      method: 'patch', path: '/api/lists/{id}/books/{book_id}', tags: ['Lists'], summary: '更新书在书单中的排序',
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

  return router
}
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
cd backend && npm test -- tests/lists.test.ts
```

- [ ] **Step 5: 提交**

```bash
git add backend/src/routes/lists.ts backend/tests/lists.test.ts
git commit -m "feat(backend): add lists API with TDD"
```

---

## Task 7: Files API

**Files:**
- Create: `backend/src/routes/files.ts`
- Create: `backend/tests/files.test.ts`

- [ ] **Step 1: 写失败测试 — backend/tests/files.test.ts**

```typescript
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

    const book = db.prepare('SELECT file_name FROM books WHERE id = ?').get('book1') as any
    expect(book.file_name).toBeNull()
    expect(fs.existsSync(path.join(dir, 'test.epub'))).toBe(false)
  })
})
```

- [ ] **Step 2: 运行测试，确认失败**

```bash
cd backend && npm test -- tests/files.test.ts
```

- [ ] **Step 3: 实现 backend/src/routes/files.ts**

```typescript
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

      const bookDir = getBookDir(nasRoot, id)

      try {
        // 若已有旧文件，删除
        if (existing.file_name) {
          const oldPath = path.join(bookDir, existing.file_name)
          if (fs.existsSync(oldPath)) fs.rmSync(oldPath)
        }

        fs.mkdirSync(bookDir, { recursive: true })
        const buffer = Buffer.from(await file.arrayBuffer())
        const filePath = path.join(bookDir, file.name)
        fs.writeFileSync(filePath, buffer)

        db.prepare('UPDATE books SET file_name = ?, file_size = ?, mime_type = ?, updated_at = ? WHERE id = ?').run(
          file.name, buffer.length, file.type || 'application/octet-stream', new Date().toISOString(), id
        )

        return c.json({ file_name: file.name, file_size: buffer.length, mime_type: file.type })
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
      try { nasRoot = getNasRoot() } catch { return c.json({ error: 'NAS not configured' }, 503) }

      const filePath = path.join(getBookDir(nasRoot, id), book.file_name)
      if (!fs.existsSync(filePath)) return c.json({ error: 'File not found on NAS' }, 404)

      const stream = fs.createReadStream(filePath)
      return new Response(stream as any, {
        headers: {
          'Content-Type': book.mime_type ?? 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${book.file_name}"`,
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
      },
    }),
    async (c) => {
      const { id } = c.req.valid('param')
      const book = db.prepare('SELECT file_name FROM books WHERE id = ?').get(id) as any
      if (!book) return c.json({ error: 'Book not found' }, 404)
      if (!book.file_name) return c.json({ error: 'No file to delete' }, 404)

      let nasRoot: string
      try { nasRoot = getNasRoot() } catch { return c.json({ error: 'NAS not configured' }, 503) }

      const filePath = path.join(getBookDir(nasRoot, id), book.file_name)
      try {
        if (fs.existsSync(filePath)) fs.rmSync(filePath)
      } catch (err) {
        console.warn('[files] Failed to delete file from NAS:', err)
      }

      db.prepare('UPDATE books SET file_name = NULL, file_size = NULL, mime_type = NULL, updated_at = ? WHERE id = ?').run(new Date().toISOString(), id)
      return new Response(null, { status: 204 })
    }
  )

  return router
}
```

- [ ] **Step 4: 运行测试，确认通过**

```bash
cd backend && npm test -- tests/files.test.ts
```

- [ ] **Step 5: 提交**

```bash
git add backend/src/routes/files.ts backend/tests/files.test.ts
git commit -m "feat(backend): add file upload/download API with TDD"
```

---

## Task 8: 应用入口与 OpenAPI

**Files:**
- Create: `backend/src/index.ts`
- Create: `backend/.env`

- [ ] **Step 1: 创建 backend/.env（本地开发用，gitignored）**

```
NAS_ROOT=/Volumes/NAS
PORT=3000
DATABASE_PATH=./data/librarian.db
```

- [ ] **Step 2: 创建 backend/src/index.ts**

```typescript
import { OpenAPIHono } from '@hono/zod-openapi'
import { swaggerUI } from '@hono/swagger-ui'
import { serve } from '@hono/node-server'
import fs from 'fs'
import { createDb } from './db.js'
import { createBooksRouter } from './routes/books.js'
import { createTagsRouter } from './routes/tags.js'
import { createListsRouter } from './routes/lists.js'
import { createFilesRouter } from './routes/files.js'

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
```

- [ ] **Step 3: 添加 @hono/node-server 依赖**

```bash
cd backend && npm install @hono/node-server
```

- [ ] **Step 4: 运行所有后端测试确认全部通过**

```bash
cd backend && npm test
```

期望：所有测试 PASS

- [ ] **Step 5: 手动启动验证（可选，需要 NAS 挂载）**

```bash
cd backend && npm run dev
# 访问 http://localhost:3000/docs 确认 Swagger UI 正常
```

- [ ] **Step 6: 提交**

```bash
git add backend/src/index.ts backend/package.json
git commit -m "feat(backend): wire up app entry with OpenAPI and env validation"
```

---

## Task 9: 前端脚手架

**Files:**
- Create: `frontend/package.json`
- Create: `frontend/tsconfig.json`
- Create: `frontend/vite.config.ts`
- Create: `frontend/index.html`
- Create: `frontend/src/main.tsx`
- Create: `frontend/src/App.tsx`
- Create: `frontend/src/index.css`

- [ ] **Step 1: 创建 frontend/package.json**

```json
{
  "name": "librarian-frontend",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "test": "vitest run",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-router-dom": "^6.28.0"
  },
  "devDependencies": {
    "@types/react": "^18.3.12",
    "@types/react-dom": "^18.3.1",
    "@vitejs/plugin-react": "^4.3.3",
    "@testing-library/react": "^16.1.0",
    "@testing-library/jest-dom": "^6.6.3",
    "@testing-library/user-event": "^14.5.2",
    "jsdom": "^25.0.1",
    "typescript": "^5.6.3",
    "vite": "^6.0.3",
    "vitest": "^2.1.8",
    "tailwindcss": "^4.0.0",
    "@tailwindcss/vite": "^4.0.0"
  }
}
```

- [ ] **Step 2: 安装依赖**

```bash
cd frontend && npm install
```

- [ ] **Step 3: 创建 frontend/vite.config.ts**

```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
      '/docs': 'http://localhost:3000',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test-setup.ts',
  },
})
```

- [ ] **Step 4: 创建 frontend/tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noEmit": true
  },
  "include": ["src"]
}
```

- [ ] **Step 5: 创建 frontend/index.html**

```html
<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Librarian</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=Space+Grotesk:wght@300;400;500;600&display=swap" rel="stylesheet" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 6: 创建 frontend/src/index.css**

```css
@import "tailwindcss";

:root {
  --accent: #00C06A;
  --accent-dark: #00A359;
}

body {
  font-family: 'Space Grotesk', sans-serif;
  background-color: #FAFAFA;
  color: #111111;
}

h1, h2, h3, h4 {
  font-family: 'Syne', sans-serif;
  font-weight: 700;
}
```

- [ ] **Step 7: 创建 frontend/src/main.tsx**

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.tsx'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
)
```

- [ ] **Step 8: 创建 frontend/src/App.tsx**

```tsx
import { Routes, Route, NavLink } from 'react-router-dom'
import Library from './pages/Library.tsx'
import BookDetail from './pages/BookDetail.tsx'
import Lists from './pages/Lists.tsx'
import ListDetail from './pages/ListDetail.tsx'
import Tags from './pages/Tags.tsx'

export default function App() {
  return (
    <div className="min-h-screen bg-[#FAFAFA]">
      <nav className="border-b border-[#E5E5E5] bg-white">
        <div className="max-w-[1280px] mx-auto px-6 flex items-center gap-8 h-14">
          <span style={{ fontFamily: 'Syne, sans-serif' }} className="text-xl font-bold tracking-tight">
            Librarian
          </span>
          <NavLink to="/" end className={({ isActive }) => isActive ? 'text-[#00C06A] font-medium' : 'text-gray-500 hover:text-black'}>
            书库
          </NavLink>
          <NavLink to="/lists" className={({ isActive }) => isActive ? 'text-[#00C06A] font-medium' : 'text-gray-500 hover:text-black'}>
            书单
          </NavLink>
          <NavLink to="/tags" className={({ isActive }) => isActive ? 'text-[#00C06A] font-medium' : 'text-gray-500 hover:text-black'}>
            标签
          </NavLink>
        </div>
      </nav>

      <main className="max-w-[1280px] mx-auto px-6 py-8">
        <Routes>
          <Route path="/" element={<Library />} />
          <Route path="/books/:id" element={<BookDetail />} />
          <Route path="/lists" element={<Lists />} />
          <Route path="/lists/:id" element={<ListDetail />} />
          <Route path="/tags" element={<Tags />} />
        </Routes>
      </main>
    </div>
  )
}
```

- [ ] **Step 9: 创建 frontend/src/test-setup.ts**

```typescript
import '@testing-library/jest-dom'
```

- [ ] **Step 10: 验证前端启动**

```bash
cd frontend && npm run dev
# 访问 http://localhost:5173 确认页面渲染
```

- [ ] **Step 11: 提交**

```bash
git add frontend/
git commit -m "feat(frontend): scaffold React + Vite + Tailwind with routing"
```

---

## Task 10: API 客户端

**Files:**
- Create: `frontend/src/api/client.ts`

- [ ] **Step 1: 创建 frontend/src/api/client.ts**

```typescript
const BASE = '/api'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    throw Object.assign(new Error(err.error ?? 'Request failed'), { status: res.status })
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

// ── Types ─────────────────────────────────────────────────────────────────
export type BookStatus = 'unread' | 'reading' | 'finished'

export interface Book {
  id: string; title: string; author: string | null; description: string | null
  status: BookStatus; progress: number
  file_name: string | null; file_size: number | null; mime_type: string | null
  created_at: string; updated_at: string
  tags?: Tag[]; lists?: { id: string; name: string }[]
}

export interface Tag { id: number; name: string; book_count?: number }
export interface BookList { id: string; name: string; description: string | null; created_at: string; book_count?: number }

// ── Books ─────────────────────────────────────────────────────────────────
export const books = {
  list: (params?: Record<string, string | number>) => {
    const q = params ? '?' + new URLSearchParams(params as Record<string, string>).toString() : ''
    return request<{ data: Book[]; total: number; page: number; limit: number }>(`/books${q}`)
  },
  get: (id: string) => request<Book>(`/books/${id}`),
  create: (data: Partial<Book>) => request<Book>('/books', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<Book>) => request<Book>(`/books/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => request<void>(`/books/${id}`, { method: 'DELETE' }),
  setTags: (id: string, tag_ids: number[]) => request<Tag[]>(`/books/${id}/tags`, { method: 'PUT', body: JSON.stringify({ tag_ids }) }),
  uploadFile: (id: string, file: File) => {
    const fd = new FormData(); fd.append('file', file)
    return fetch(`${BASE}/books/${id}/file`, { method: 'POST', body: fd }).then(r => r.json())
  },
  downloadFileUrl: (id: string) => `${BASE}/books/${id}/file`,
  deleteFile: (id: string) => request<void>(`/books/${id}/file`, { method: 'DELETE' }),
}

// ── Tags ─────────────────────────────────────────────────────────────────
export const tags = {
  list: () => request<Tag[]>('/tags'),
  create: (name: string) => request<Tag>('/tags', { method: 'POST', body: JSON.stringify({ name }) }),
  delete: (id: number) => request<void>(`/tags/${id}`, { method: 'DELETE' }),
}

// ── Lists ─────────────────────────────────────────────────────────────────
export const lists = {
  list: () => request<BookList[]>('/lists'),
  get: (id: string) => request<BookList & { books: (Book & { position: number })[] }>(`/lists/${id}`),
  create: (data: { name: string; description?: string }) => request<BookList>('/lists', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<BookList>) => request<BookList>(`/lists/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => request<void>(`/lists/${id}`, { method: 'DELETE' }),
  setBooks: (id: string, items: { book_id: string; position: number }[]) =>
    request<unknown>(`/lists/${id}/books`, { method: 'PUT', body: JSON.stringify(items) }),
}
```

- [ ] **Step 2: 提交**

```bash
git add frontend/src/api/client.ts
git commit -m "feat(frontend): add typed API client"
```

---

## Task 11: 核心 UI 组件

**Files:**
- Create: `frontend/src/components/BookCard.tsx`
- Create: `frontend/src/components/ListCard.tsx`
- Create: `frontend/src/components/TagBadge.tsx`
- Create: `frontend/src/components/ProgressBar.tsx`
- Create: `frontend/src/components/FilterBar.tsx`
- Create: `frontend/src/components/FileUpload.tsx`

- [ ] **Step 1: 创建 BookCard.tsx**

```tsx
import { Link } from 'react-router-dom'
import type { Book } from '../api/client'
import ProgressBar from './ProgressBar'
import TagBadge from './TagBadge'

const STATUS_LABEL: Record<string, string> = { unread: '未读', reading: '阅读中', finished: '已完成' }
const STATUS_COLOR: Record<string, string> = {
  unread: 'text-gray-400', reading: 'text-[#00C06A]', finished: 'text-gray-600'
}

export default function BookCard({ book }: { book: Book }) {
  return (
    <Link to={`/books/${book.id}`} className="block bg-white border border-[#E5E5E5] p-5 hover:border-[#00C06A] transition-colors">
      <div className="flex justify-between items-start mb-3">
        <div>
          <h3 className="text-base font-bold leading-tight line-clamp-2" style={{ fontFamily: 'Syne, sans-serif' }}>
            {book.title}
          </h3>
          {book.author && <p className="text-sm text-gray-500 mt-1">{book.author}</p>}
        </div>
        <span className={`text-xs font-medium ml-3 shrink-0 ${STATUS_COLOR[book.status]}`}>
          {STATUS_LABEL[book.status]}
        </span>
      </div>

      {book.status === 'reading' && (
        <div className="mb-3">
          <ProgressBar value={book.progress} />
        </div>
      )}

      {book.tags && book.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {book.tags.map(tag => <TagBadge key={tag.id} tag={tag} />)}
        </div>
      )}
    </Link>
  )
}
```

- [ ] **Step 2: 创建 ProgressBar.tsx**

```tsx
export default function ProgressBar({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1 bg-[#E5E5E5]">
        <div className="h-1 bg-[#00C06A] transition-all" style={{ width: `${value}%` }} />
      </div>
      <span className="text-xs text-gray-400 tabular-nums">{value}%</span>
    </div>
  )
}
```

- [ ] **Step 3: 创建 TagBadge.tsx**

```tsx
import { useNavigate } from 'react-router-dom'
import type { Tag } from '../api/client'

export default function TagBadge({ tag, onClick }: { tag: Tag; onClick?: () => void }) {
  const navigate = useNavigate()

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault()
    if (onClick) { onClick(); return }
    navigate(`/?tag_id=${tag.id}`)
  }

  return (
    <button
      onClick={handleClick}
      className="px-2 py-0.5 text-xs border border-[#E5E5E5] hover:border-[#00C06A] hover:text-[#00C06A] transition-colors"
    >
      {tag.name}
    </button>
  )
}
```

- [ ] **Step 4: 创建 ListCard.tsx**

```tsx
import { Link } from 'react-router-dom'
import type { BookList } from '../api/client'

export default function ListCard({ list }: { list: BookList }) {
  return (
    <Link to={`/lists/${list.id}`} className="block bg-white border border-[#E5E5E5] p-5 hover:border-[#00C06A] transition-colors">
      <h3 className="text-base font-bold" style={{ fontFamily: 'Syne, sans-serif' }}>{list.name}</h3>
      {list.description && <p className="text-sm text-gray-500 mt-1 line-clamp-2">{list.description}</p>}
      <p className="text-xs text-gray-400 mt-3">{list.book_count ?? 0} 本书</p>
    </Link>
  )
}
```

- [ ] **Step 5: 创建 FilterBar.tsx**

```tsx
import { useSearchParams } from 'react-router-dom'
import type { Tag } from '../api/client'

const STATUSES = [
  { value: '', label: '全部' },
  { value: 'unread', label: '未读' },
  { value: 'reading', label: '阅读中' },
  { value: 'finished', label: '已完成' },
]

export default function FilterBar({ tags }: { tags: Tag[] }) {
  const [params, setParams] = useSearchParams()
  const currentStatus = params.get('status') ?? ''
  const currentTagId = params.get('tag_id') ?? ''
  const currentQ = params.get('q') ?? ''

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    next.delete('page')
    setParams(next)
  }

  return (
    <div className="flex flex-wrap gap-4 items-center mb-6">
      <input
        type="search"
        placeholder="搜索书名或作者…"
        value={currentQ}
        onChange={e => update('q', e.target.value)}
        className="border border-[#E5E5E5] px-3 py-1.5 text-sm focus:outline-none focus:border-[#00C06A] w-56"
      />

      <div className="flex gap-1">
        {STATUSES.map(s => (
          <button
            key={s.value}
            onClick={() => update('status', s.value)}
            className={`px-3 py-1.5 text-xs border transition-colors ${currentStatus === s.value ? 'border-[#00C06A] text-[#00C06A]' : 'border-[#E5E5E5] hover:border-gray-400'}`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {tags.length > 0 && (
        <select
          value={currentTagId}
          onChange={e => update('tag_id', e.target.value)}
          className="border border-[#E5E5E5] px-3 py-1.5 text-sm focus:outline-none focus:border-[#00C06A]"
        >
          <option value="">所有标签</option>
          {tags.map(t => <option key={t.id} value={t.id}>{t.name} ({t.book_count})</option>)}
        </select>
      )}
    </div>
  )
}
```

- [ ] **Step 6: 创建 FileUpload.tsx**

```tsx
import { useRef, useState } from 'react'

interface Props {
  onUpload: (file: File) => Promise<void>
  currentFileName?: string | null
}

export default function FileUpload({ onUpload, currentFileName }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)

  const handle = async (file: File) => {
    setLoading(true)
    try { await onUpload(file) } finally { setLoading(false) }
  }

  return (
    <div
      onDragOver={e => { e.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={e => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) handle(f) }}
      onClick={() => inputRef.current?.click()}
      className={`border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${dragging ? 'border-[#00C06A] bg-green-50' : 'border-[#E5E5E5] hover:border-gray-300'}`}
    >
      <input ref={inputRef} type="file" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handle(f) }} />
      {loading ? (
        <p className="text-sm text-gray-400">上传中…</p>
      ) : currentFileName ? (
        <p className="text-sm"><span className="text-[#00C06A]">✓</span> {currentFileName} · 点击或拖拽替换</p>
      ) : (
        <p className="text-sm text-gray-400">点击或拖拽文件上传</p>
      )}
    </div>
  )
}
```

- [ ] **Step 7: 提交**

```bash
git add frontend/src/components/
git commit -m "feat(frontend): add core UI components"
```

---

## Task 12: 书库页面

**Files:**
- Create: `frontend/src/pages/Library.tsx`

- [ ] **Step 1: 创建 frontend/src/pages/Library.tsx**

```tsx
import { useEffect, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { books as booksApi, tags as tagsApi } from '../api/client'
import type { Book, Tag } from '../api/client'
import BookCard from '../components/BookCard'
import FilterBar from '../components/FilterBar'

export default function Library() {
  const [params] = useSearchParams()
  const [data, setData] = useState<{ data: Book[]; total: number } | null>(null)
  const [tagList, setTagList] = useState<Tag[]>([])
  const [loading, setLoading] = useState(true)

  const q = params.get('q') ?? undefined
  const status = params.get('status') ?? undefined
  const tag_id = params.get('tag_id') ?? undefined
  const page = Number(params.get('page') ?? 1)

  useEffect(() => {
    tagsApi.list().then(setTagList)
  }, [])

  useEffect(() => {
    setLoading(true)
    const query: Record<string, string> = { page: String(page), limit: '24' }
    if (q) query.q = q
    if (status) query.status = status
    if (tag_id) query.tag_id = tag_id
    booksApi.list(query).then(setData).finally(() => setLoading(false))
  }, [q, status, tag_id, page])

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl">书库</h1>
        <Link
          to="#"
          onClick={() => {/* open create modal or navigate */}}
          className="px-4 py-2 bg-[#00C06A] text-white text-sm font-medium hover:bg-[#00A359] transition-colors"
        >
          + 添加书籍
        </Link>
      </div>

      <FilterBar tags={tagList} />

      {loading ? (
        <p className="text-gray-400 text-sm">加载中…</p>
      ) : data?.data.length === 0 ? (
        <p className="text-gray-400 text-sm">没有找到书籍</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {data?.data.map(book => <BookCard key={book.id} book={book} />)}
        </div>
      )}

      {data && data.total > 24 && (
        <div className="flex justify-center gap-2 mt-8">
          {Array.from({ length: Math.ceil(data.total / 24) }, (_, i) => i + 1).map(p => (
            <Link
              key={p}
              to={`?${new URLSearchParams({ ...Object.fromEntries(params), page: String(p) })}`}
              className={`px-3 py-1 border text-sm ${p === page ? 'border-[#00C06A] text-[#00C06A]' : 'border-[#E5E5E5]'}`}
            >
              {p}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: 提交**

```bash
git add frontend/src/pages/Library.tsx
git commit -m "feat(frontend): add Library page"
```

---

## Task 13: 书籍详情页

**Files:**
- Create: `frontend/src/pages/BookDetail.tsx`

- [ ] **Step 1: 创建 frontend/src/pages/BookDetail.tsx**

```tsx
import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { books as booksApi, tags as tagsApi } from '../api/client'
import type { Book, Tag } from '../api/client'
import TagBadge from '../components/TagBadge'
import ProgressBar from '../components/ProgressBar'
import FileUpload from '../components/FileUpload'

const STATUS_LABEL: Record<string, string> = { unread: '未读', reading: '阅读中', finished: '已完成' }

export default function BookDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [book, setBook] = useState<Book | null>(null)
  const [allTags, setAllTags] = useState<Tag[]>([])
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<Partial<Book>>({})

  useEffect(() => {
    if (!id) return
    booksApi.get(id).then(b => { setBook(b); setForm(b) })
    tagsApi.list().then(setAllTags)
  }, [id])

  if (!book) return <p className="text-gray-400">加载中…</p>

  const save = async () => {
    const updated = await booksApi.update(id!, form)
    setBook(updated)
    setEditing(false)
  }

  const handleDelete = async () => {
    if (!confirm('确认删除这本书？')) return
    await booksApi.delete(id!)
    navigate('/')
  }

  const handleUpload = async (file: File) => {
    await booksApi.uploadFile(id!, file)
    const updated = await booksApi.get(id!)
    setBook(updated)
  }

  const handleDeleteFile = async () => {
    await booksApi.deleteFile(id!)
    const updated = await booksApi.get(id!)
    setBook(updated)
  }

  const toggleTag = async (tagId: number) => {
    const currentIds = (book.tags ?? []).map(t => t.id)
    const newIds = currentIds.includes(tagId)
      ? currentIds.filter(i => i !== tagId)
      : [...currentIds, tagId]
    const updatedTags = await booksApi.setTags(id!, newIds)
    setBook(prev => prev ? { ...prev, tags: updatedTags } : prev)
  }

  return (
    <div className="max-w-2xl">
      <button onClick={() => navigate(-1)} className="text-sm text-gray-400 hover:text-black mb-6 block">← 返回</button>

      <div className="flex justify-between items-start mb-6">
        {editing ? (
          <input
            value={form.title ?? ''}
            onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
            className="text-3xl font-bold border-b border-[#00C06A] outline-none bg-transparent w-full mr-4"
            style={{ fontFamily: 'Syne, sans-serif' }}
          />
        ) : (
          <h1 className="text-3xl">{book.title}</h1>
        )}
        <div className="flex gap-2 shrink-0">
          {editing
            ? <><button onClick={save} className="px-3 py-1 bg-[#00C06A] text-white text-sm hover:bg-[#00A359]">保存</button>
               <button onClick={() => setEditing(false)} className="px-3 py-1 border border-[#E5E5E5] text-sm">取消</button></>
            : <><button onClick={() => setEditing(true)} className="px-3 py-1 border border-[#E5E5E5] text-sm hover:border-gray-400">编辑</button>
               <button onClick={handleDelete} className="px-3 py-1 border border-[#E5E5E5] text-sm text-red-400 hover:border-red-300">删除</button></>
          }
        </div>
      </div>

      {editing ? (
        <input
          value={form.author ?? ''}
          onChange={e => setForm(p => ({ ...p, author: e.target.value }))}
          placeholder="作者"
          className="text-sm text-gray-500 border-b border-[#E5E5E5] outline-none bg-transparent w-full mb-4"
        />
      ) : book.author && (
        <p className="text-gray-500 mb-4">{book.author}</p>
      )}

      {/* 状态与进度 */}
      <div className="border border-[#E5E5E5] p-4 mb-6">
        <div className="flex gap-2 mb-3">
          {(['unread', 'reading', 'finished'] as const).map(s => (
            <button
              key={s}
              onClick={() => booksApi.update(id!, { status: s }).then(setBook)}
              className={`px-3 py-1 text-xs border transition-colors ${book.status === s ? 'border-[#00C06A] text-[#00C06A]' : 'border-[#E5E5E5]'}`}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        {book.status === 'reading' && (
          <div className="flex items-center gap-3">
            <ProgressBar value={book.progress} />
            <input
              type="range" min={0} max={100} value={book.progress}
              onChange={e => booksApi.update(id!, { progress: Number(e.target.value) }).then(setBook)}
              className="accent-[#00C06A]"
            />
          </div>
        )}
      </div>

      {/* 简介 */}
      <div className="mb-6">
        <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-2">简介</h2>
        {editing ? (
          <textarea
            value={form.description ?? ''}
            onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
            rows={4}
            className="w-full border border-[#E5E5E5] p-3 text-sm outline-none focus:border-[#00C06A]"
          />
        ) : (
          <p className="text-sm text-gray-600 leading-relaxed">{book.description ?? '暂无简介'}</p>
        )}
      </div>

      {/* 标签 */}
      <div className="mb-6">
        <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-2">标签</h2>
        <div className="flex flex-wrap gap-2">
          {allTags.map(tag => (
            <button
              key={tag.id}
              onClick={() => toggleTag(tag.id)}
              className={`px-2 py-1 text-xs border transition-colors ${(book.tags ?? []).some(t => t.id === tag.id) ? 'border-[#00C06A] text-[#00C06A]' : 'border-[#E5E5E5]'}`}
            >
              {tag.name}
            </button>
          ))}
        </div>
      </div>

      {/* 文件 */}
      <div className="mb-6">
        <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-2">文件</h2>
        <FileUpload onUpload={handleUpload} currentFileName={book.file_name} />
        {book.file_name && (
          <div className="flex gap-3 mt-2">
            <a href={booksApi.downloadFileUrl(id!)} download className="text-sm text-[#00C06A] hover:underline">
              下载 {book.file_name}
            </a>
            <button onClick={handleDeleteFile} className="text-sm text-red-400 hover:underline">删除文件</button>
          </div>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: 提交**

```bash
git add frontend/src/pages/BookDetail.tsx
git commit -m "feat(frontend): add BookDetail page"
```

---

## Task 14: 书单页面

**Files:**
- Create: `frontend/src/pages/Lists.tsx`
- Create: `frontend/src/pages/ListDetail.tsx`

- [ ] **Step 1: 创建 frontend/src/pages/Lists.tsx**

```tsx
import { useEffect, useState } from 'react'
import { lists as listsApi } from '../api/client'
import type { BookList } from '../api/client'
import ListCard from '../components/ListCard'

export default function Lists() {
  const [data, setData] = useState<BookList[]>([])
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => { listsApi.list().then(setData).finally(() => setLoading(false)) }, [])

  const create = async () => {
    if (!name.trim()) return
    const list = await listsApi.create({ name: name.trim() })
    setData(prev => [list, ...prev])
    setName('')
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl">书单</h1>
        <div className="flex gap-2">
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && create()}
            placeholder="新建书单名称…"
            className="border border-[#E5E5E5] px-3 py-1.5 text-sm focus:outline-none focus:border-[#00C06A]"
          />
          <button onClick={create} className="px-4 py-1.5 bg-[#00C06A] text-white text-sm hover:bg-[#00A359]">创建</button>
        </div>
      </div>

      {loading ? <p className="text-gray-400 text-sm">加载中…</p> : data.length === 0 ? (
        <p className="text-gray-400 text-sm">暂无书单</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {data.map(list => <ListCard key={list.id} list={list} />)}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: 创建 frontend/src/pages/ListDetail.tsx**

```tsx
import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { lists as listsApi } from '../api/client'
import type { Book, BookList } from '../api/client'
import BookCard from '../components/BookCard'

export default function ListDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [list, setList] = useState<(BookList & { books: (Book & { position: number })[] }) | null>(null)

  useEffect(() => { if (id) listsApi.get(id).then(setList) }, [id])

  const handleDelete = async () => {
    if (!confirm('确认删除书单？')) return
    await listsApi.delete(id!)
    navigate('/lists')
  }

  if (!list) return <p className="text-gray-400">加载中…</p>

  return (
    <div>
      <button onClick={() => navigate(-1)} className="text-sm text-gray-400 hover:text-black mb-6 block">← 返回</button>
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-3xl mb-1">{list.name}</h1>
          {list.description && <p className="text-gray-500 text-sm">{list.description}</p>}
        </div>
        <button onClick={handleDelete} className="px-3 py-1 border border-[#E5E5E5] text-sm text-red-400 hover:border-red-300">删除书单</button>
      </div>

      {list.books.length === 0 ? (
        <p className="text-gray-400 text-sm">书单暂无书籍</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {list.books.map(book => <BookCard key={book.id} book={book} />)}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 3: 提交**

```bash
git add frontend/src/pages/Lists.tsx frontend/src/pages/ListDetail.tsx
git commit -m "feat(frontend): add Lists and ListDetail pages"
```

---

## Task 15: 标签管理页面

**Files:**
- Create: `frontend/src/pages/Tags.tsx`

- [ ] **Step 1: 创建 frontend/src/pages/Tags.tsx**

```tsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { tags as tagsApi } from '../api/client'
import type { Tag } from '../api/client'

export default function Tags() {
  const navigate = useNavigate()
  const [data, setData] = useState<Tag[]>([])
  const [name, setName] = useState('')

  useEffect(() => { tagsApi.list().then(setData) }, [])

  const create = async () => {
    if (!name.trim()) return
    const tag = await tagsApi.create(name.trim())
    setData(prev => [...prev, tag])
    setName('')
  }

  const remove = async (id: number) => {
    await tagsApi.delete(id)
    setData(prev => prev.filter(t => t.id !== id))
  }

  return (
    <div>
      <h1 className="text-3xl mb-6">标签管理</h1>

      <div className="flex gap-2 mb-8">
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && create()}
          placeholder="新建标签…"
          className="border border-[#E5E5E5] px-3 py-1.5 text-sm focus:outline-none focus:border-[#00C06A]"
        />
        <button onClick={create} className="px-4 py-1.5 bg-[#00C06A] text-white text-sm hover:bg-[#00A359]">添加</button>
      </div>

      <div className="flex flex-wrap gap-3">
        {data.map(tag => (
          <div key={tag.id} className="flex items-center gap-2 border border-[#E5E5E5] px-3 py-2">
            <button
              onClick={() => navigate(`/?tag_id=${tag.id}`)}
              className="text-sm hover:text-[#00C06A] transition-colors"
            >
              {tag.name}
            </button>
            <span className="text-xs text-gray-400">{tag.book_count}</span>
            <button
              onClick={() => remove(tag.id)}
              className="text-xs text-gray-300 hover:text-red-400 ml-1"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: 运行前端测试**

```bash
cd frontend && npm test
```

- [ ] **Step 3: 最终集成验证**

```bash
# 终端 1：启动后端
cd backend && npm run dev

# 终端 2：启动前端
cd frontend && npm run dev

# 访问 http://localhost:5173 验证完整功能流程：
# 1. 添加一本书
# 2. 上传文件
# 3. 添加标签
# 4. 更新阅读进度
# 5. 创建书单并添加书
# 6. 访问 http://localhost:3000/docs 确认 Swagger UI 正常
```

- [ ] **Step 4: 提交**

```bash
git add frontend/src/pages/Tags.tsx
git commit -m "feat(frontend): add Tags page — complete initial implementation"
```

---

## 完成检查

- [ ] `cd backend && npm test` — 所有后端测试通过
- [ ] `cd frontend && npm test` — 所有前端测试通过
- [ ] 后端启动时若 NAS_ROOT 未设置，拒绝启动并输出错误信息
- [ ] `GET /docs` — Swagger UI 正常显示所有端点
- [ ] 书籍 CRUD 完整可用
- [ ] 文件上传/下载功能正常
- [ ] 标签多对多关联正常
- [ ] 书单多对多及排序正常
