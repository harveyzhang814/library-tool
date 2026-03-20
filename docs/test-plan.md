# Librarian Agent — 测试计划

## 第一部分：API 工作流测试

文件：`backend/tests/workflows.test.ts`

按用户场景组织，每个场景覆盖多个端点的协作行为。

---

### 场景 1 — 书目完整生命周期

验证书目从创建到删除的完整 CRUD 流程，包括级联清理。

| 步骤 | 操作 | 预期结果 |
|------|------|---------|
| 1 | `POST /api/books` `{ title, author, status: "unread" }` | 201，返回书目对象，progress=0 |
| 2 | `GET /api/books` | 200，列表中包含新建书目 |
| 3 | `PATCH /api/books/:id` `{ status: "reading", progress: 50 }` | 200，progress=50 |
| 4 | `GET /api/books/:id` | 200，progress=50，status="reading" |
| 5 | 预先插入标签和书单关联，`DELETE /api/books/:id` | 204；验证 book_tags 和 book_lists 级联清空 |

---

### 场景 2 — 书目 + 文件上传

验证文件上传、下载、覆盖的完整文件管理流程。

| 步骤 | 操作 | 预期结果 |
|------|------|---------|
| 1 | `POST /api/books` 创建书目 | 201 |
| 2 | `POST /api/books/:id/file` 上传 epub（multipart） | 200；书目 file_name/file_size/mime_type 已更新 |
| 3 | `GET /api/books/:id/file` 下载 | 200；Content-Disposition 含文件名；响应体为文件内容 |
| 4 | 再次 `POST /api/books/:id/file` 上传另一文件 | 200；旧文件从磁盘删除；新文件名写入 DB |
| 5 | `DELETE /api/books/:id` 删除书目 | 204；书目目录从磁盘删除（如实现了级联删除） |

---

### 场景 3 — 标签管理流程

验证标签创建、关联、过滤及删除级联。

| 步骤 | 操作 | 预期结果 |
|------|------|---------|
| 1 | `POST /api/tags` 创建 fiction、science、history 三个标签 | 各 201 |
| 2 | `POST /api/books` 创建书目 A、B | 各 201 |
| 3 | `PUT /api/books/A/tags` `{ tag_ids: [fiction, science] }` | 200，书目 A 有 2 个标签 |
| 4 | `GET /api/books?status=unread` | 200，两本书都出现 |
| 5 | `DELETE /api/tags/:fiction_id` 删除 fiction 标签 | 204；book_tags 中 fiction 关联全部删除 |
| 6 | `GET /api/books/A` | 200；tags 只剩 science |

---

### 场景 4 — 书单管理流程

验证书单创建、添加书目、排序、全量替换。

| 步骤 | 操作 | 预期结果 |
|------|------|---------|
| 1 | `POST /api/lists` 创建书单 | 201 |
| 2 | `POST /api/books` 创建书目 A、B、C | 各 201 |
| 3 | `POST /api/lists/:id/books` 分别添加 A(pos=0)、B(pos=1)、C(pos=2) | 各 201；position 递增 |
| 4 | `GET /api/lists/:id` | 200；books 按 position 升序排列 |
| 5 | `PATCH /api/lists/:id/books/B` `{ position: 20 }` | 200；B 的 position 更新 |
| 6 | `PUT /api/lists/:id/books` 全量替换，只保留 A | 200；C 不再在列 |
| 7 | `DELETE /api/lists/:id` | 204；书目 A/B/C 本身仍存在 |

---

### 场景 5 — 综合场景（删除级联验证）

验证书目删除时，所有关联数据（标签、书单）均正确级联清理。

| 步骤 | 操作 | 预期结果 |
|------|------|---------|
| 1 | 创建书目 + 上传文件 | book 存在，文件在磁盘 |
| 2 | 创建 2 个标签并关联到书目 | book_tags 有 2 条记录 |
| 3 | 创建 2 个书单并将书目加入 | book_lists 有 2 条记录；各书单 book_count=1 |
| 4 | `DELETE /api/books/:id` | 204 |
| 5 | 验证 book_tags 已清空 | `SELECT` 返回 0 条 |
| 6 | 验证 book_lists 关联已清空 | `SELECT` 返回 0 条 |
| 7 | `GET /api/lists/:id` 两个书单 | book_count=0；books=[] |

---

## 第二部分：前端 E2E 测试（Playwright）

测试目录：`e2e/`，配置文件：`playwright.config.ts`

运行方式：需要先启动 `npm run dev:backend` 和 `npm run dev:frontend`，然后运行 `npm run test:e2e`。

---

### 场景 A — 书库首页（`e2e/library.spec.ts`）

| 步骤 | 操作 | 预期结果 |
|------|------|---------|
| 1 | 访问 `/` | 看到空状态提示（无书目） |
| 2 | 点击"+ 添加书籍"或新建按钮 | 出现新建表单或跳转 |
| 3 | 填写标题、作者，提交 | 成功创建，书目卡片出现在列表 |
| 4 | 在搜索框输入标题关键词 | 筛选结果只显示匹配书目 |
| 5 | 按状态筛选"阅读中" | 只显示 status=reading 的书目 |

---

### 场景 B — 书目详情页（`e2e/book-detail.spec.ts`）

| 步骤 | 操作 | 预期结果 |
|------|------|---------|
| 1 | 通过 API helper 预创建书目，访问 `/books/:id` | 页面显示书目标题 |
| 2 | 点击编辑，修改标题，保存 | 新标题显示在页面 |
| 3 | 上传 epub 文件 | 文件区域显示文件名 |
| 4 | 添加已有标签 | 标签出现在书目详情 |
| 5 | 修改状态为"已完成" | progress 自动变为 100% |

---

### 场景 C — 标签页面（`e2e/tags.spec.ts`）

| 步骤 | 操作 | 预期结果 |
|------|------|---------|
| 1 | 访问 `/tags` | 页面正常加载 |
| 2 | 创建新标签"科幻" | 标签出现在列表，book_count=0 |
| 3 | 通过 API helper 给已有书目打上该标签 | — |
| 4 | 刷新 `/tags` | 标签 book_count 变为 1 |

---

### 场景 D — 书单页面（`e2e/lists.spec.ts`）

| 步骤 | 操作 | 预期结果 |
|------|------|---------|
| 1 | 访问 `/lists` | 页面正常加载 |
| 2 | 创建新书单"2024 必读" | 书单出现在列表 |
| 3 | 点击进入 `/lists/:id` | 书单详情页加载，books 为空 |
| 4 | 添加已有书目到书单 | 书单详情显示该书目 |

---

## 运行命令

```bash
# API 工作流测试
npm run test:backend

# E2E 测试（需先启动前后端）
npm run dev:backend &
npm run dev:frontend &
npm run test:e2e
```
