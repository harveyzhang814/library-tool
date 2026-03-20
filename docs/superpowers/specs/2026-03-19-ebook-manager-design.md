# Librarian Agent — eBook Manager 设计文档

**日期：** 2026-03-19
**项目：** librarian-agent
**状态：** 已批准

---

## 概述

一个用于管理存储在 QNAP NAS 上电子书的 Web 应用。前后端分离，后端提供完整的 REST API，同时供前端和 AI Agent 通过 HTTP 调用。

---

## 技术栈

| 层级 | 技术 |
|------|------|
| 后端框架 | Node.js + Hono + `@hono/zod-openapi` |
| API 文档 | `@hono/swagger-ui`，挂载于 `/docs` |
| 数据库 | SQLite（`better-sqlite3`），本地存储于后端 |
| 前端框架 | React + Vite |
| 样式 | Tailwind CSS |
| 包管理 | npm workspaces（monorepo） |

---

## 仓库结构

```
librarian-agent/
├── backend/
│   ├── src/
│   │   ├── index.ts          # Hono 应用入口，挂载路由与 OpenAPI
│   │   ├── db.ts             # SQLite 初始化与 schema 迁移
│   │   ├── schemas.ts        # 全局 Zod schema 定义
│   │   └── routes/
│   │       ├── books.ts      # 书籍 CRUD
│   │       ├── tags.ts       # 标签管理
│   │       ├── lists.ts      # 书单管理
│   │       └── files.ts      # 文件上传/下载
│   ├── data/
│   │   └── librarian.db      # SQLite 数据库文件（gitignore）
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/       # 可复用 UI 组件
│   │   ├── pages/            # 路由级页面
│   │   └── main.tsx
│   └── package.json
├── docs/
│   └── superpowers/specs/
│       └── 2026-03-19-ebook-manager-design.md
└── package.json              # 根工作区脚本
```

---

## NAS 文件访问

后端通过环境变量 `NAS_ROOT` 指向 SMB 挂载点（如 `/Volumes/NAS`）。后端将其视为普通本地目录，不感知 SMB 协议细节。

**NAS 文件路径规则：**
```
{NAS_ROOT}/eBook/{book_id}/{file_name}
```

- `book_id` 为书籍的 UUID，同时作为 NAS 子目录名
- `file_name` 含文件扩展名，支持任意格式
- 每本书仅支持单个文件（一本书对应 NAS 上一个目录内的一个文件）

---

## 数据模型

### books

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT (UUID) | 主键，同时作为 NAS 子目录名 |
| title | TEXT NOT NULL | 书名 |
| author | TEXT | 作者 |
| description | TEXT | 简介 |
| status | TEXT | `unread` / `reading` / `finished`，默认 `unread` |
| progress | INTEGER (0–100) | 阅读进度百分比，默认 0 |
| file_name | TEXT | NAS 上的文件名（含扩展名），无文件时为 NULL |
| file_size | INTEGER | 文件字节数，无文件时为 NULL |
| mime_type | TEXT | 文件 MIME 类型，无文件时为 NULL |
| created_at | DATETIME | 创建时间（ISO 8601） |
| updated_at | DATETIME | 最后更新时间（ISO 8601） |

**status 与 progress 的逻辑约束：**
- `status=finished` → `progress` 自动设为 100（忽略传入的 progress 值）
- `status=unread` → `progress` 自动设为 0（忽略传入的 progress 值）
- `status=reading` → `progress` 合法范围为 0–100，由客户端自由传入
- `progress` 变更**不触发** `status` 的自动变更（即 progress=100 不自动变为 finished）
- 状态变更规则优先于 progress 传入值，由后端 Zod `refine` 校验强制执行

### tags

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER (PK AUTOINCREMENT) | 主键 |
| name | TEXT UNIQUE NOT NULL | 标签名（唯一） |

### book_tags（多对多）

| 字段 | 类型 |
|------|------|
| book_id | TEXT FK → books.id |
| tag_id | INTEGER FK → tags.id |

PRIMARY KEY (book_id, tag_id)

### lists

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT (UUID) | 主键 |
| name | TEXT NOT NULL | 书单名称 |
| description | TEXT | 书单简介，可为 NULL |
| created_at | DATETIME | 创建时间 |

### book_lists（多对多，含排序）

| 字段 | 类型 | 说明 |
|------|------|------|
| book_id | TEXT FK → books.id | |
| list_id | TEXT FK → lists.id | |
| position | INTEGER | 书在书单中的显示顺序，由客户端传入，无需连续（如 0, 10, 20 合法） |

PRIMARY KEY (book_id, list_id)

**position 冲突处理：** 若同一书单内多条记录的 position 值相同，后端返回 `400 Bad Request`，不做静默处理。

---

## API 设计

所有接口前缀为 `/api`。Swagger UI 挂载于 `/docs`。无身份验证。

### 书籍（Books）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/books` | 获取书籍列表（支持过滤与分页，默认按 created_at 降序排列） |
| POST | `/api/books` | 创建书籍记录 |
| GET | `/api/books/:id` | 获取单本书详情（含标签、所属书单） |
| PATCH | `/api/books/:id` | 更新元数据、进度或状态（部分更新） |
| DELETE | `/api/books/:id` | 删除书籍记录，同时删除 NAS 上对应目录 |

**GET /api/books 查询参数：**

| 参数 | 类型 | 说明 |
|------|------|------|
| `q` | string | 全文搜索（匹配书名、作者） |
| `status` | string | 按状态过滤：`unread` / `reading` / `finished` |
| `tag_id` | integer | 按标签 ID 过滤 |
| `list_id` | string | 按书单 ID 过滤 |
| `page` | integer | 页码，默认 1 |
| `limit` | integer | 每页条数，默认 20，最大 100 |

### 文件（Files）

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/books/:id/file` | 上传文件到 NAS（`multipart/form-data`，字段名 `file`）。若该书已有文件，覆盖旧文件并更新 file_name、file_size、mime_type |
| GET | `/api/books/:id/file` | 从 NAS 下载文件（流式传输，`Content-Disposition: attachment`，触发浏览器下载） |
| DELETE | `/api/books/:id/file` | 仅删除 NAS 上的文件，保留书籍记录（清空 file_name、file_size、mime_type） |

### 标签（Tags）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/tags` | 列出所有标签，含每个标签的关联书籍数量 |
| POST | `/api/tags` | 创建标签，请求体：`{ name: string }` |
| DELETE | `/api/tags/:id` | 删除标签，`book_tags` 关联记录级联删除（ON DELETE CASCADE） |
| PUT | `/api/books/:id/tags` | **全量替换**某本书的标签，请求体：`{ tag_ids: number[] }` |

> `PUT /api/books/:id/tags` 为全量替换语义：传入的 `tag_ids` 将完全覆盖原有标签。传空数组 `[]` 可清除所有标签。Agent 调用时需先获取当前标签列表再合并修改。

### 书单（Lists）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/lists` | 列出所有书单（含书籍数量） |
| POST | `/api/lists` | 创建书单，请求体：`{ name: string, description?: string }` |
| GET | `/api/lists/:id` | 获取书单详情（含书籍列表，按 position 升序排列） |
| PATCH | `/api/lists/:id` | 更新书单名称/简介 |
| DELETE | `/api/lists/:id` | 删除书单（不删除书籍） |
| PUT | `/api/lists/:id/books` | **全量替换**书单中的书籍列表，请求体：`[{ book_id: string, position: number }]` |
| PATCH | `/api/lists/:id/books/:book_id` | 更新单本书在书单中的 position，请求体：`{ position: number }` |

> `PUT /api/lists/:id/books` 为全量替换语义，传入数组完全覆盖原有成员与排序。`position` 由客户端传入，建议使用间距值（如 0, 10, 20）便于插入排序。

---

## 前端页面

| 路由 | 页面 | 说明 |
|------|------|------|
| `/` | 书库（Library） | 所有书籍卡片，支持按状态/标签筛选（`?status=`、`?tag_id=`）和全文搜索 |
| `/books/:id` | 书籍详情 | 元数据、简介、进度调节、标签编辑、所属书单、文件上传/下载 |
| `/lists` | 书单列表 | 所有书单卡片 |
| `/lists/:id` | 书单详情 | 书单内书籍卡片，支持排序 |
| `/tags` | 标签管理 | 标签列表含书籍数量，可新增/删除；点击标签跳转至 `/?tag_id=` 过滤视图 |

### 核心组件

- `BookCard` — 书名、作者、状态标记、进度条
- `ListCard` — 书单名称、简介、书籍数量
- `TagBadge` — 标签徽章，可点击触发书库过滤
- `ProgressBar` — 阅读进度可视化
- `FilterBar` — 状态 + 标签多选筛选栏
- `FileUpload` — 拖拽/点击上传组件

---

## 设计规范

| 属性 | 值 |
|------|------|
| 标题字体 | Syne Bold（Google Fonts） |
| 正文字体 | Space Grotesk（Google Fonts） |
| 主强调色 | `#00C06A` |
| Hover/深色变体 | `#00A359` |
| 背景色 | `#FAFAFA` |
| 卡片背景 | `#FFFFFF` |
| 边框色 | `#E5E5E5` |
| 圆角 | 无（Swiss 极简风格） |
| 布局 | 12 列 CSS Grid，最大宽度 1280px |
| 卡片展示 | 列表页以卡片网格形式展示 |
| 设计原则 | 极简主义 + 瑞士式布局，无多余装饰，强排版层级 |

---

## 环境变量

| 变量 | 必填 | 默认值 | 说明 |
|------|------|--------|------|
| `NAS_ROOT` | **是** | — | SMB 挂载路径，如 `/Volumes/NAS`。服务启动时校验目录存在，缺失则拒绝启动 |
| `PORT` | 否 | `3000` | 后端监听端口 |
| `DATABASE_PATH` | 否 | `./data/librarian.db` | SQLite 文件路径 |

---

## 错误处理

- 所有 API 返回统一 JSON 错误格式：`{ error: string, code?: string }`
- NAS 文件操作失败时返回 `503 Service Unavailable`（区别于逻辑错误 4xx）
- 删除书籍时若 NAS 文件删除失败，记录警告日志但不阻断数据库记录删除
- `NAS_ROOT` 未设置或目录不可访问时，服务启动失败并输出明确错误信息
