# Librarian Agent — 项目全局理解文档

> **写给 Agent 的说明：** 本文档是为新接入本项目的 AI Agent 准备的，目的是让你快速建立对整个代码库的准确心智模型，避免重复踩坑。阅读本文档后，你应当能够在不读全部源码的情况下，理解大部分修改请求的上下文。

---

## 一、项目是什么

Librarian Agent 是一个**电子书管理 Web 应用**。电子书文件本身存储在 QNAP NAS 上（通过 SMB 挂载到本地），元数据（书名、作者、标签、阅读状态等）保存在本地 SQLite 数据库中。

这个项目**双重面向**：
- **人工操作**：通过 React 前端页面管理书库
- **Agent 操作**：后端暴露标准 REST API + Swagger UI，Agent 可通过 HTTP 调用所有接口维护数据

---

## 二、技术栈

| 层级 | 技术 | 版本 |
|------|------|------|
| 后端框架 | Hono | ^4.6 |
| OpenAPI 生成 | @hono/zod-openapi | ^0.18 |
| API 文档 | @hono/swagger-ui（挂载在 `/docs`） | ^0.4 |
| HTTP 服务器 | @hono/node-server | ^1.19 |
| 数据库 | better-sqlite3（同步 SQLite） | ^11.5 |
| 运行时 | tsx（TypeScript 直接运行，无编译步骤） | ^4.19 |
| 前端框架 | React 18 + react-router-dom v6 | - |
| 构建工具 | Vite 6 + @tailwindcss/vite | - |
| CSS | Tailwind CSS v4 | - |
| 测试 | vitest | ^2.1 |
| 包管理 | npm workspaces（monorepo） | - |

---

## 三、项目结构

```
librarian-agent/
├── package.json              # npm workspaces 根配置，脚本别名
├── README.md
├── docs/
│   ├── project-overview.md   # 本文档
│   ├── nas-smb-mount.md      # NAS SMB 挂载操作说明
│   └── superpowers/
│       ├── specs/            # 设计文档
│       └── plans/            # 实现计划
│
├── backend/
│   ├── .env                  # 本地环境变量（不提交 git）
│   ├── package.json          # 后端依赖和脚本
│   ├── tsconfig.json
│   ├── src/
│   │   ├── index.ts          # 应用入口：组装路由、NAS 校验、启动服务器
│   │   ├── db.ts             # 数据库初始化：建表 + 工厂函数 createDb()
│   │   ├── schemas.ts        # 全局 Zod schema（请求/响应结构定义）
│   │   └── routes/
│   │       ├── books.ts      # 书籍 CRUD（6 个端点）
│   │       ├── tags.ts       # 标签管理（3 个端点）
│   │       ├── lists.ts      # 书单管理（7 个端点）
│   │       └── files.ts      # 文件上传/下载/删除（3 个端点）
│   ├── tests/
│   │   ├── setup.ts          # 测试全局配置
│   │   ├── books.test.ts
│   │   ├── tags.test.ts
│   │   ├── lists.test.ts
│   │   └── files.test.ts
│   └── data/
│       └── librarian.db      # SQLite 数据库（自动创建，不提交）
│
└── frontend/
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts        # Vite + Tailwind 插件 + 开发代理
    ├── index.html            # Google Fonts 通过 <link> 加载
    └── src/
        ├── main.tsx          # React 入口：BrowserRouter 包裹 <App>
        ├── App.tsx           # 导航栏 + 路由定义
        ├── index.css         # @import "tailwindcss" + CSS 变量
        ├── test-setup.ts
        ├── api/
        │   └── client.ts     # 类型化 API 客户端（所有 HTTP 请求）
        ├── components/
        │   ├── BookCard.tsx
        │   ├── FilterBar.tsx
        │   ├── ProgressBar.tsx
        │   ├── FileUpload.tsx
        │   ├── ListCard.tsx
        │   └── TagBadge.tsx
        └── pages/
            ├── Library.tsx      # / ：书库，搜索+筛选+分页
            ├── BookDetail.tsx   # /books/:id ：书籍详情与编辑
            ├── Lists.tsx        # /lists ：书单列表
            ├── ListDetail.tsx   # /lists/:id ：书单详情与排序
            └── Tags.tsx         # /tags ：标签管理
```

---

## 四、数据库结构

数据库在 `backend/src/db.ts` 的 `createDb()` 函数中定义，使用 `better-sqlite3` 同步 API。

### 表结构

```sql
-- 书籍主表
CREATE TABLE books (
  id          TEXT PRIMARY KEY,           -- UUID v4
  title       TEXT NOT NULL,
  author      TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'unread', -- unread | reading | finished
  progress    INTEGER NOT NULL DEFAULT 0,  -- 0–100
  file_name   TEXT,                        -- NAS 上的文件名（可为空）
  file_size   INTEGER,
  mime_type   TEXT,
  created_at  TEXT NOT NULL,              -- ISO8601
  updated_at  TEXT NOT NULL
);

-- 标签表
CREATE TABLE tags (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

-- 书籍-标签关联（多对多）
CREATE TABLE book_tags (
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  tag_id  INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (book_id, tag_id)
);

-- 书单表
CREATE TABLE lists (
  id          TEXT PRIMARY KEY,           -- UUID v4
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

-- 书籍-书单关联（多对多，支持自定义排序）
CREATE TABLE book_lists (
  book_id  TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  list_id  TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (book_id, list_id)
);
```

### NAS 文件路径规则

```
{NAS_ROOT}/eBook/{book_id}/{file_name}
```

- `NAS_ROOT` 从环境变量读取（必填）
- 每本书对应一个以 UUID 命名的目录
- 目录内存放单个文件
- 上传新文件时，旧文件会被删除（覆盖逻辑）

---

## 五、后端架构

### 工厂函数模式（依赖注入）

路由模块均使用工厂函数，而非直接导入全局 db 实例：

```typescript
// 所有路由模块的签名都是这个形式
export function createBooksRouter(db: Database) {
  const router = new OpenAPIHono()
  // ... 注册端点
  return router
}
```

在 `index.ts` 中组装：

```typescript
const db = createDb(dbPath)
app.route('/api', createBooksRouter(db))
app.route('/api', createTagsRouter(db))
app.route('/api', createListsRouter(db))
app.route('/api', createFilesRouter(db, getNasRoot))
```

**测试中**同样用此模式：每个测试文件创建临时内存数据库，隔离测试状态。

### 环境变量加载

通过 `tsx --env-file=.env` 在启动时自动加载 `backend/.env`，无需代码内 dotenv 库。

```bash
# backend/.env
NAS_ROOT=/Volumes/NAS
PORT=3000
DATABASE_PATH=./data/librarian.db
```

`index.ts` 在启动时校验 `NAS_ROOT`：如果未设置或目录不存在，直接 `process.exit(1)`。

### OpenAPI 生成

- 所有端点通过 `@hono/zod-openapi` 的 `createRoute()` 定义，自动生成 OpenAPI 3.1 规范
- Swagger UI 挂载在 `GET /docs`
- OpenAPI JSON 在 `GET /openapi.json`

### 安全：路径遍历防护

`files.ts` 对所有文件名调用 `path.basename()`，包括：
- 用户上传时的 `file.name`
- 从数据库读取的 `file_name`（纵深防御）

---

## 六、API 端点速查

### 书籍（`/api/books`）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/books` | 列表（q/status/tag_id/list_id/page/limit） |
| POST | `/api/books` | 创建 |
| GET | `/api/books/:id` | 详情（含 tags、lists） |
| PATCH | `/api/books/:id` | 更新元数据/状态/进度 |
| DELETE | `/api/books/:id` | 删除（同时删除 NAS 文件） |
| PUT | `/api/books/:id/tags` | 全量替换标签 |

### 文件（`/api/books/:id/file`）

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/books/:id/file` | 上传（multipart/form-data，字段名 `file`） |
| GET | `/api/books/:id/file` | 下载（流式，Content-Disposition: attachment） |
| DELETE | `/api/books/:id/file` | 删除文件，清空三字段（file_name/file_size/mime_type） |

### 标签（`/api/tags`）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/tags` | 列表（含 book_count） |
| POST | `/api/tags` | 创建 |
| DELETE | `/api/tags/:id` | 删除 |

### 书单（`/api/lists`）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/lists` | 列表 |
| POST | `/api/lists` | 创建 |
| GET | `/api/lists/:id` | 详情（含 books，按 position 排序） |
| PATCH | `/api/lists/:id` | 更新名称/简介 |
| DELETE | `/api/lists/:id` | 删除 |
| PUT | `/api/lists/:id/books` | 全量替换书单书籍列表 |
| PATCH | `/api/lists/:id/books/:book_id` | 更新排序位置 |

### 状态与进度业务规则

- `status=finished` → `progress` 自动设为 100
- `status=unread` → `progress` 自动设为 0
- `status=reading` → `progress` 由请求方传入（0–100）
- `progress` 变更**不**触发 `status` 自动变更

---

## 七、前端架构

### 路由

```
/              → Library.tsx     书库（搜索+筛选+分页）
/books/:id     → BookDetail.tsx  书籍详情（编辑+文件）
/lists         → Lists.tsx       书单列表
/lists/:id     → ListDetail.tsx  书单详情（书籍+排序）
/tags          → Tags.tsx        标签管理
```

### API 客户端（`src/api/client.ts`）

所有 HTTP 请求集中在此文件，导出三个命名空间：

```typescript
import { books, tags, lists } from '@/api/client'

// 示例用法
const data = await books.list({ q: 'typescript', status: 'reading', page: 1 })
const book = await books.get(id)
await books.update(id, { status: 'finished' })
await books.uploadFile(id, file)         // 返回更新后的 book
const url = books.downloadFileUrl(id)    // 返回直接下载 URL（字符串）
await lists.updateBookPosition(listId, bookId, 3)
```

底层使用通用 `request<T>()` 函数，处理 JSON、HTTP 错误和 204 空响应。

### Vite 开发代理

前端开发时，`/api` 和 `/docs` 请求代理到 `http://localhost:3000`，无需 CORS 配置：

```typescript
// vite.config.ts
proxy: {
  '/api': 'http://localhost:3000',
  '/docs': 'http://localhost:3000'
}
```

### 设计规范

- **字体**：Syne Bold（标题）+ Space Grotesk（正文），通过 `index.html` 的 `<link>` 加载 Google Fonts
- **主色**：`#00C06A`（绿色强调色）
- **边框**：`#E5E5E5`
- **背景**：`#FAFAFA`
- **风格**：极简主义 + 瑞士式布局，无圆角（`rounded-none`）
- **CSS 变量**：`--accent: #00C06A`，`--accent-dark: #00A359`（在 `index.css` 中定义）
- **Tailwind v4 写法**：`@import "tailwindcss"`（非 v3 的 `@tailwind base` 三行式）

### 关键组件注意事项

**FileUpload.tsx**
- 使用 `dragCounter` ref（非 state）解决 dragLeave 在子元素间移动时的闪烁问题
- `onChange` 后重置 `e.target.value = ''`，允许重复上传同一文件

**ProgressBar.tsx**
- 传入值做 `Math.min(100, Math.max(0, value))` 防御越界
- 带完整 ARIA 属性（`role="progressbar"` + `aria-valuenow/min/max`）

**BookDetail.tsx（进度滑块）**
- 使用 `onPointerUp` 而非 `onChange`，避免拖动时每次像素移动都触发 API 请求
- 配合 `defaultValue`（非受控），减少不必要的重渲染

---

## 八、开发命令速查

```bash
# 安装依赖（根目录，npm workspaces 统一安装）
npm install

# 启动后端（含热重载，自动加载 backend/.env）
npm run dev:backend   # → http://localhost:3000
                      # → http://localhost:3000/docs (Swagger UI)

# 启动前端
npm run dev:frontend  # → http://localhost:5173

# 后端测试（45 个）
npm run test:backend

# 前端 TypeScript 类型检查（无编译产物）
cd frontend && npx tsc --noEmit
```

---

## 九、已知设计决策和踩坑记录

### 为什么用工厂函数而不是模块级单例数据库？

测试隔离。每个测试文件独立创建内存数据库（`:memory:`），互不干扰，可并行运行。

### 为什么不用 dotenv 库？

tsx 4.x 内置 `--env-file` 参数，直接加载 `.env` 文件，无需额外依赖。

### 为什么文件名从数据库读取时也做 `path.basename()`？

纵深防御。即使数据库中存储了恶意路径（如被直接篡改），读取时依然会净化，不信任任何来源的文件名。

### 为什么 NAS 操作失败返回 503 而不是静默忽略？

文件操作是核心功能，失败必须让调用方知道。无论是上传、下载还是删除，NAS 不可达时返回 503 + `{ code: 'NAS_ERROR', message: '...' }`。

### 为什么书单排序用 `onBlur` 而不是实时更新？

排序是高频操作，`onBlur` 只在用户完成输入并离开输入框时触发，减少 API 调用次数。

### Tailwind CSS v4 的写法差异

v4 不使用 `@tailwind base/components/utilities` 三段式，改为单行 `@import "tailwindcss"`。配置通过 `@tailwindcss/vite` 插件自动处理，无需 `tailwind.config.js`。

---

## 十、未来扩展点（已知但未实现）

以下功能在设计阶段讨论过，但当前版本未实现，Agent 可参考：

- 封面图片管理（当前只存文件，不单独存封面）
- 阅读笔记/批注功能
- 多用户/认证系统（当前无鉴权，适合局域网私用）
- 全文检索（当前仅支持书名/作者搜索）
- 书单内书籍批量导入
