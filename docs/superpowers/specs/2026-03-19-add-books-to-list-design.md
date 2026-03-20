# 书单详情页添加书目功能 — 设计文档

**日期：** 2026-03-19
**状态：** 已批准

## 概述

在书单详情页（`/lists/:id`）增加向书单添加书目的功能。用户可以展开一个嵌入面板，按书名搜索书籍，选择后添加到当前书单。

## 需求

- 在书单详情页内嵌一个可展开/收起的书籍选择面板
- 面板内支持按书名搜索（服务端搜索，防止分页限制问题）
- 已在书单中的书籍显示为灰色禁用状态，标注"已添加"
- 未添加的书籍显示"+"按钮，点击即添加
- 新书自动追加到书单末尾（position = 当前最大值 + 1，书单为空时为 0）

## 后端

### 新增接口

```
POST /api/lists/:id/books
Content-Type: application/json
Body: { "book_id": "string (UUID)" }
```

**成功响应：** 201，返回 `{ book_id, list_id, position }`
**错误响应：**
- 404：书单不存在 / 书籍不存在
- 409：书籍已在书单中（`{ error: 'Book already in list', code: 'ALREADY_IN_LIST' }`）

**OpenAPI/Zod 要求：**
- 在 `backend/src/schemas.ts` 新增：
  - `AddBookToListSchema = z.object({ book_id: z.string().uuid() })`（请求体）
  - `BookListEntrySchema = z.object({ book_id: z.string().uuid(), list_id: z.string().uuid(), position: z.number().int() })`（201 响应体）
- 使用 `createRoute()` 声明完整的 `request`（body + params）和 `responses`（201 / 404 / 409），与现有路由模式一致

**实现逻辑（`backend/src/routes/lists.ts`）：**
1. 校验书单存在（404）
2. 校验书籍存在（404）
3. 检查书籍是否已在书单中，若是返回 409
4. 查询 `SELECT MAX(position) FROM book_lists WHERE list_id = ?`，新 position = max + 1（若无记录则为 0）
5. 插入 `book_lists (book_id, list_id, position)`
6. 返回 201 及插入记录

**位置：** `backend/src/routes/lists.ts`，在现有路由末尾添加。

### API 客户端

在 `frontend/src/api/client.ts` 的 `lists` 对象新增：

```ts
addBook: (listId: string, bookId: string) =>
  request<void>(`/lists/${listId}/books`, {
    method: 'POST',
    body: JSON.stringify({ book_id: bookId }),
  }),
```

返回 `void`，因为前端调用后立即调 `listsApi.get(id)` 刷新，不使用返回值。

## 前端

### 搜索策略

由于 `books.list()` 的 `limit` 上限为 100，使用**服务端搜索**而非前端全量加载过滤：

- 面板展开时：调用 `books.list({ limit: 100 })` 获取默认首批书籍
- 用户输入搜索词时：防抖 300ms 后调用 `books.list({ q: query, limit: 100 })`（`q` 为现有 `BookListQuerySchema` 中的搜索参数名）
- "已添加"状态：通过当前书单 `list.books` 中的 book id Set 判断（已随书单详情加载）

### 交互流程

1. 书单详情页标题区域右侧新增"添加书目"按钮（与"删除书单"并列）
2. 点击"添加书目"展开嵌入面板，同时发起初始书籍加载请求
3. 面板展开后显示加载中状态，书籍加载完成后显示列表；加载失败显示错误提示
4. 用户在搜索框输入时，防抖 300ms 后调服务端搜索，结果替换当前列表
5. 书库为空时面板显示"暂无书籍"提示
6. 点击"+"按钮 → 按钮进入禁用状态防重复点击 → 调用 `addBook` → 成功后调 `listsApi.get(id)` 刷新书单
7. 再次点击"添加书目"（或点击"收起"）收起面板

### 面板 UI 结构

```
┌─────────────────────────────────────────┐
│ [搜索书名...]               [收起]       │
├─────────────────────────────────────────┤
│ 书名 A  作者 A                      [+] │
│ 书名 B  作者 B              [已添加]     │ ← 灰色禁用
│ 书名 C  作者 C                      [+] │
│ ...（空书库时：暂无书籍）                │
└─────────────────────────────────────────┘
```

- 面板最大高度约 300px，内容超出时滚动
- 已添加书籍：文字颜色 `var(--muted)`，右侧显示"已添加"文字标签，无"+"按钮
- 添加中状态：禁用"+"按钮，防止重复点击
- 加载状态：显示"加载中…"占位文字
- 错误状态：显示"加载失败"错误提示

### 文件改动

| 文件 | 改动 |
|------|------|
| `backend/src/schemas.ts` | 新增 `AddBookToListSchema` |
| `backend/src/routes/lists.ts` | 新增 `POST /api/lists/:id/books` 路由（含 `createRoute()` 声明）|
| `frontend/src/api/client.ts` | 新增 `lists.addBook()` 方法 |
| `frontend/src/pages/ListDetail.tsx` | 添加面板状态、搜索防抖、书籍加载逻辑、面板 UI |

## 不在范围内

- 批量多选后一次性添加（当前为逐本添加）
- 添加时指定排序位置（自动追加末尾）
- 从书单中移除书籍（现有功能通过 PUT 全量替换实现）
