# Librarian Agent

电子书管理 Web 应用。前后端分离，后端提供完整 REST API，可供前端和 AI Agent 通过 HTTP 调用。电子书文件存储在 QNAP NAS 上，元数据保存在本地 SQLite 数据库中。

## 功能

- 书籍管理：书名、作者、简介、阅读状态（未读 / 阅读中 / 已完成）、阅读进度
- 标签系统：为书籍打标签，按标签筛选书库
- 书单：自定义书单，多对多关联，支持自定义排序
- 文件管理：上传、下载、删除电子书文件（任意格式），存储在 NAS 上
- API 文档：Swagger UI，同时供 AI Agent 调用

## 技术栈

| 层级 | 技术 |
|------|------|
| 后端框架 | Node.js 20+ · Hono · `@hono/zod-openapi` |
| API 文档 | `@hono/swagger-ui`，挂载于 `/docs` |
| 数据库 | SQLite（`better-sqlite3`），本地存储 |
| 前端框架 | React 18 · Vite · Tailwind CSS v4 |
| 包管理 | npm workspaces（monorepo） |

## 项目结构

```
librarian-agent/
├── package.json              # npm workspaces 根配置
├── backend/
│   ├── .env                  # 本地环境变量（不提交）
│   ├── src/
│   │   ├── index.ts          # 应用入口
│   │   ├── db.ts             # SQLite 初始化
│   │   ├── schemas.ts        # 全局 Zod schema
│   │   └── routes/
│   │       ├── books.ts      # 书籍 CRUD
│   │       ├── tags.ts       # 标签管理
│   │       ├── lists.ts      # 书单管理
│   │       └── files.ts      # 文件上传/下载
│   ├── tests/
│   └── data/                 # librarian.db（自动创建，不提交）
└── frontend/
    └── src/
        ├── api/client.ts     # 类型化 API 客户端
        ├── components/       # 可复用 UI 组件
        └── pages/            # 路由页面
```

## 快速开始

### 前置要求

- Node.js 20.6+
- NAS 通过 SMB 挂载到本地（如 `/Volumes/NAS`）

### 安装依赖

```bash
npm install
```

### 配置环境变量

编辑 `backend/.env`：

```env
NAS_ROOT=/Volumes/NAS      # SMB 挂载路径，必填
PORT=3000                  # 后端端口，默认 3000
DATABASE_PATH=./data/librarian.db  # 数据库路径，默认值
```

> `NAS_ROOT` 为必填项。服务启动时会校验该目录是否存在，不存在则拒绝启动。

### 启动开发服务

**一键启动前后端（会检测并关闭历史占用端口的服务）：**
```bash
npm run dev
# 后端运行在 http://localhost:3000 （Swagger UI: http://localhost:3000/docs）
# 前端运行在 http://localhost:5173
```

**仅关闭历史服务（释放 3000/5173 端口）：**
```bash
npm run dev:stop
```

**后端：**
```bash
npm run dev:backend
# 后端运行在 http://localhost:3000
# Swagger UI: http://localhost:3000/docs
```

**前端：**
```bash
npm run dev:frontend
# 前端运行在 http://localhost:5173
```

## NAS 文件路径规则

电子书文件存储路径为：

```
{NAS_ROOT}/eBook/{book_id}/{file_name}
```

每本书对应 NAS 上一个以 `book_id`（UUID）命名的目录，目录内存放单个文件。

### 历史目录初始化（旧 `book_id` 迁移）

如果你的 NAS 里已经有历史目录，但目录名不是 UUID（例如旧命名规则），请先执行一次初始化脚本：

```bash
npm run bootstrap:nas --workspace backend
```

脚本会执行以下操作：

- 扫描 `"{NAS_ROOT}/eBook/*"` 下的书籍目录
- 为每个目录读取文件并创建 `books` 记录
- 将旧目录名重命名为新的 UUID v4 目录名
- `title` 使用“文件名去扩展名”生成

执行完成后再启动后端。后端启动时会校验 `eBook` 目录是否全部为 UUID 目录；若仍存在旧目录会拒绝启动，并提示先运行初始化脚本。

## API 文档

启动后端后访问：`http://localhost:3000/docs`

OpenAPI JSON 规范：`http://localhost:3000/openapi.json`

### 主要端点

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/books` | 书籍列表（支持搜索、状态/标签筛选、分页） |
| POST | `/api/books` | 创建书籍 |
| GET | `/api/books/:id` | 书籍详情（含标签、所属书单） |
| PATCH | `/api/books/:id` | 更新书籍元数据/状态/进度 |
| DELETE | `/api/books/:id` | 删除书籍（同时删除 NAS 文件） |
| PUT | `/api/books/:id/tags` | 全量替换书籍标签 |
| POST | `/api/books/:id/file` | 上传文件到 NAS |
| GET | `/api/books/:id/file` | 下载文件 |
| DELETE | `/api/books/:id/file` | 删除文件（保留书籍记录） |
| GET | `/api/tags` | 标签列表（含书籍数量） |
| POST | `/api/tags` | 创建标签 |
| DELETE | `/api/tags/:id` | 删除标签 |
| GET | `/api/lists` | 书单列表 |
| POST | `/api/lists` | 创建书单 |
| GET | `/api/lists/:id` | 书单详情（含书籍列表，按 position 排序） |
| PATCH | `/api/lists/:id` | 更新书单信息 |
| DELETE | `/api/lists/:id` | 删除书单 |
| PUT | `/api/lists/:id/books` | 全量替换书单书籍列表 |
| PATCH | `/api/lists/:id/books/:book_id` | 更新书在书单中的排序位置 |

### 查询参数（GET /api/books）

| 参数 | 类型 | 说明 |
|------|------|------|
| `q` | string | 全文搜索（书名、作者） |
| `status` | string | `unread` / `reading` / `finished` |
| `tag_id` | integer | 按标签过滤 |
| `list_id` | string | 按书单过滤 |
| `page` | integer | 页码，默认 1 |
| `limit` | integer | 每页条数，默认 20，最大 100 |

### 状态与进度规则

- `status=finished` → `progress` 自动设为 100
- `status=unread` → `progress` 自动设为 0
- `status=reading` → `progress` 由客户端传入（0–100）
- `progress` 变更不触发 `status` 自动变更

## 运行测试

```bash
# 后端测试（45 个）
npm run test:backend

# 前端 TypeScript 类型检查
cd frontend && npx tsc --noEmit
```

## 前端页面

| 路由 | 页面 |
|------|------|
| `/` | 书库：书籍卡片网格，状态/标签筛选，全文搜索，分页 |
| `/books/:id` | 书籍详情：编辑元数据、调节进度、管理标签、上传/下载文件、查看所属书单 |
| `/lists` | 书单列表：所有书单，支持快速创建 |
| `/lists/:id` | 书单详情：书单内书籍，支持调整排序位置 |
| `/tags` | 标签管理：标签列表含书籍数量，新增/删除，点击跳转书库筛选 |
