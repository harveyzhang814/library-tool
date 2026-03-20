# 测试结果报告

**项目**：Librarian Agent
**执行时间**：2026-03-20 15:52:11
**测试框架**：Vitest v2.1.9
**总计**：6 个测试文件，55 个测试，**全部通过**
**总耗时**：269ms

---

## 汇总

| 文件 | 测试数 | 通过 | 失败 | 耗时 |
|------|--------|------|------|------|
| `db.test.ts` | 4 | 4 | 0 | 5ms |
| `tags.test.ts` | 7 | 7 | 0 | 11ms |
| `files.test.ts` | 5 | 5 | 0 | 19ms |
| `books.test.ts` | 15 | 15 | 0 | 19ms |
| `lists.test.ts` | 19 | 19 | 0 | 22ms |
| `workflows.test.ts` | 5 | 5 | 0 | 28ms |
| **合计** | **55** | **55** | **0** | **269ms** |

---

## `db.test.ts` — 数据库 Schema 与约束（4 个测试）

### 1. 建表验证
**通过标准**：`createDb()` 执行后，`sqlite_master` 中包含 `books`、`tags`、`book_tags`、`lists`、`book_lists` 五张表
**结果**：✅ 通过

### 2. 外键约束执行
**通过标准**：向 `book_tags` 插入引用不存在 `book_id` 的记录时，抛出包含 `FOREIGN KEY` 的异常
**结果**：✅ 通过

### 3. 书目删除级联 book_tags
**通过标准**：删除 `books.b1` 后，`SELECT * FROM book_tags WHERE book_id='b1'` 返回 0 条
**结果**：✅ 通过

### 4. 书目删除级联 book_lists
**通过标准**：删除 `books.b1` 后，`SELECT * FROM book_lists WHERE book_id='b1'` 返回 0 条
**结果**：✅ 通过

---

## `tags.test.ts` — 标签端点（7 个测试）

### 5. 初始标签列表为空
**通过标准**：`GET /api/tags` 返回 200，响应体为 `[]`
**结果**：✅ 通过

### 6. 标签列表含 book_count
**通过标准**：插入标签和关联书目后，`GET /api/tags` 返回 `{ name: "fiction", book_count: 1 }`
**结果**：✅ 通过

### 7. 创建标签
**通过标准**：`POST /api/tags { name: "sci-fi" }` 返回 201，响应含 `id` 和 `name: "sci-fi"`
**结果**：✅ 通过

### 8. 重复标签名返回 409
**通过标准**：相同 name 再次 POST 返回 409
**结果**：✅ 通过

### 9. 空标签名返回 400
**通过标准**：`POST { name: "" }` 返回 400
**结果**：✅ 通过

### 10. 删除标签并级联 book_tags
**通过标准**：`DELETE /api/tags/:id` 返回 204；`SELECT * FROM book_tags WHERE tag_id=?` 返回 0 条
**结果**：✅ 通过

### 11. 删除不存在标签返回 404
**通过标准**：`DELETE /api/tags/9999` 返回 404
**结果**：✅ 通过

---

## `files.test.ts` — 文件端点（5 个测试）

### 12. 上传文件并更新书目元数据
**通过标准**：multipart POST 后，数据库中 `file_name="test.epub"`，`mime_type="application/epub+zip"`；文件实际存在于 `{NAS_ROOT}/eBook/book1/test.epub`
**结果**：✅ 通过

### 13. 重新上传覆盖旧文件
**通过标准**：上传新文件后，旧文件 `old.epub` 从磁盘删除；`new.epub` 存在；数据库 `file_name="new.epub"`
**结果**：✅ 通过

### 14. 下载文件响应头正确
**通过标准**：`GET /api/books/:id/file` 返回 200；`Content-Disposition: attachment; filename="test.epub"`；`Content-Type` 含 `application/epub+zip`；响应体为文件内容
**结果**：✅ 通过

### 15. 无文件时下载返回 404
**通过标准**：书目无文件时 `GET /api/books/:id/file` 返回 404
**结果**：✅ 通过

### 16. 删除文件并清空元数据
**通过标准**：`DELETE /api/books/:id/file` 返回 204；数据库 `file_name`、`file_size`、`mime_type` 均为 `null`；文件从磁盘删除
**结果**：✅ 通过

---

## `books.test.ts` — 书目端点（15 个测试）

### 17. 初始书目列表为空
**通过标准**：`GET /api/books` 返回 `{ data: [], total: 0 }`
**结果**：✅ 通过

### 18. 列表分页
**通过标准**：3 条数据，`?page=1&limit=2` 返回 `data.length=2, total=3`
**结果**：✅ 通过

### 19. 按状态过滤
**通过标准**：`?status=reading` 只返回 status 为 reading 的书目
**结果**：✅ 通过

### 20. 创建书目
**通过标准**：`POST /api/books { title, author }` 返回 201，响应含 `id` 且 `title` 正确
**结果**：✅ 通过

### 21. 缺少 title 返回 400
**通过标准**：`POST { author: "..." }` 返回 400
**结果**：✅ 通过

### 22. 创建时 status=finished 自动设置 progress=100
**通过标准**：`POST { title, status: "finished" }` 返回 201，`progress=100`
**结果**：✅ 通过

### 23. PATCH status=finished 强制 progress=100
**通过标准**：更新 status 为 finished 后，`progress=100`，`status="finished"`
**结果**：✅ 通过

### 24. PATCH status=unread 强制 progress=0
**通过标准**：从 reading(50) 改为 unread 后，`progress=0`
**结果**：✅ 通过

### 25. PATCH 不存在书目返回 404
**通过标准**：`PATCH /api/books/nonexistent` 返回 404
**结果**：✅ 通过

### 26. 获取书目详情含标签和书单
**通过标准**：`GET /api/books/:id` 返回 `tags=[{name:"fiction"}]`，`lists=[]`
**结果**：✅ 通过

### 27. 获取不存在书目返回 404
**通过标准**：`GET /api/books/nonexistent` 返回 404
**结果**：✅ 通过

### 28. PUT 全量替换书目标签
**通过标准**：先设 fiction，再 PUT `{ tag_ids: [sci-fi] }` 后，返回 200，只剩 sci-fi
**结果**：✅ 通过

### 29. PUT 空数组清除所有标签
**通过标准**：`PUT { tag_ids: [] }` 返回 200，响应为 `[]`
**结果**：✅ 通过

### 30. 删除书目
**通过标准**：`DELETE /api/books/:id` 返回 204；DB 中记录不存在
**结果**：✅ 通过

### 31. 删除不存在书目返回 404
**通过标准**：`DELETE /api/books/nonexistent` 返回 404
**结果**：✅ 通过

---

## `lists.test.ts` — 书单端点（19 个测试）

### 32. 初始书单列表为空
**通过标准**：`GET /api/lists` 返回 `[]`
**结果**：✅ 通过

### 33. 书单列表含 book_count
**通过标准**：书单关联 1 本书后，`GET /api/lists` 返回 `{ book_count: 1 }`
**结果**：✅ 通过

### 34. 创建书单
**通过标准**：`POST /api/lists { name }` 返回 201，含 `id` 和正确 `name`
**结果**：✅ 通过

### 35. 缺少 name 返回 400
**通过标准**：`POST {}` 返回 400
**结果**：✅ 通过

### 36. 获取书单详情按 position 排序
**通过标准**：`GET /api/lists/:id` 中 `books` 按 position 升序，position=0 的书排在前面
**结果**：✅ 通过

### 37. 获取不存在书单返回 404
**通过标准**：`GET /api/lists/nonexistent` 返回 404
**结果**：✅ 通过

### 38. 更新书单名称
**通过标准**：`PATCH /api/lists/:id { name }` 返回 200，`name` 已更新
**结果**：✅ 通过

### 39. 更新不存在书单返回 404
**通过标准**：`PATCH /api/lists/nonexistent` 返回 404
**结果**：✅ 通过

### 40. 删除书单但不删除书目
**通过标准**：`DELETE /api/lists/:id` 返回 204；`SELECT FROM books WHERE id=b1` 仍返回记录；书单本身不存在
**结果**：✅ 通过

### 41. 删除不存在书单返回 404
**通过标准**：`DELETE /api/lists/nonexistent` 返回 404
**结果**：✅ 通过

### 42. PUT 全量替换书单书目
**通过标准**：`PUT /api/lists/:id/books [b1, b2]` 返回 200，响应长度为 2
**结果**：✅ 通过

### 43. PUT 重复 position 返回 400
**通过标准**：两条记录 position 相同时返回 400
**结果**：✅ 通过

### 44. PATCH 更新单本书 position
**通过标准**：`PATCH /api/lists/:id/books/:book_id { position: 99 }` 返回 200；DB 中 position=99
**结果**：✅ 通过

### 45. PATCH position 冲突返回 400
**通过标准**：将 b1 的 position 改为已被 b2 占用的值时，返回 400
**结果**：✅ 通过

### 46. POST 添加书目到书单，首个 position=0
**通过标准**：`POST /api/lists/:id/books { book_id }` 返回 201，`position=0`
**结果**：✅ 通过

### 47. POST 追加时 position=max+1
**通过标准**：已有 position=5 的记录，添加新书后 `position=6`
**结果**：✅ 通过

### 48. POST 书单不存在返回 404
**通过标准**：`POST /api/lists/nonexistent/books` 返回 404
**结果**：✅ 通过

### 49. POST 书目不存在返回 404
**通过标准**：书目 UUID 不存在时返回 404
**结果**：✅ 通过

### 50. POST 书目已在书单中返回 409
**通过标准**：重复添加同一书目返回 409，`body.code="ALREADY_IN_LIST"`
**结果**：✅ 通过

---

## `workflows.test.ts` — API 工作流（5 个测试）

### 51. 场景 1 — 书目完整生命周期
**通过标准**：
1. `POST /api/books` → 201，`progress=0`
2. `GET /api/books` → 列表中包含该书目
3. `PATCH` status=reading, progress=50 → 200，`progress=50`
4. `GET /api/books/:id` → `progress=50`，`status="reading"`
5. 手动插入 tag 和 list 关联后，验证关联各 1 条
6. `DELETE /api/books/:id` → 204
7. `book_tags` 和 `book_lists` 各返回 0 条

**结果**：✅ 通过

### 52. 场景 2 — 书目 + 文件上传
**通过标准**：
1. 创建书目 → 201
2. multipart 上传 `foundation.epub` → 200；DB `file_name="foundation.epub"`，`mime_type="application/epub+zip"`
3. 下载 → 200；`Content-Disposition` 含 `"foundation.epub"`
4. 重新上传 `foundation-v2.epub` → 200；磁盘上旧文件不存在；DB `file_name="foundation-v2.epub"`

**结果**：✅ 通过

### 53. 场景 3 — 标签管理流程
**通过标准**：
1. 创建 fiction、science、history 三个标签 → 各 201
2. 创建书目 A、B → 各 201
3. `PUT /api/books/A/tags { tag_ids: [fiction, science] }` → 200，返回 2 个标签
4. `GET /api/books?status=unread` → 返回 2 本书
5. `DELETE /api/tags/:fiction_id` → 204；`book_tags` 中 fiction 关联 = 0 条
6. `GET /api/books/A` → `tags.length=1`，`tags[0].name="science"`

**结果**：✅ 通过

### 54. 场景 4 — 书单管理流程
**通过标准**：
1. 创建书单 → 201
2. 创建书目 A、B、C → 各 201
3. 依次添加 A、B、C → `position` 分别为 0、1、2
4. `GET /api/lists/:id` → `books` 顺序为 [A, B, C]
5. `PATCH books/B position=20` → DB 中 B 的 position=20
6. `PUT /api/lists/:id/books [A]` → 200；书单只含 A
7. `DELETE /api/lists/:id` → 204；A/B/C 仍存在于 `books` 表

**结果**：✅ 通过

### 55. 场景 5 — 综合级联删除验证
**通过标准**：
1. 创建书目 + 上传文件 → 201 + 200
2. 创建 tag-one、tag-two 并关联书目
3. 创建 List One、List Two，各添加该书目
4. `DELETE /api/books/:id` → 204
5. `SELECT FROM book_tags WHERE book_id=?` → 0 条
6. `SELECT FROM book_lists WHERE book_id=?` → 0 条
7. `GET /api/lists/list1` → `books=[]`
8. `GET /api/lists/list2` → `books=[]`

**结果**：✅ 通过

---

## E2E 测试（Playwright）

> ⚠️ **未执行**：E2E 测试需要绑定本地端口（:3000、:5173），当前沙盒环境的网络策略阻止了 `listen` 系统调用，需在本地开发机手动执行。

| 文件 | 状态 | 说明 |
|------|------|------|
| `e2e/library.spec.ts` | ⏸ 待执行 | 书库首页：空状态、新建书目、搜索过滤 |
| `e2e/book-detail.spec.ts` | ⏸ 待执行 | 书目详情：查看、编辑、状态变更 |
| `e2e/tags.spec.ts` | ⏸ 待执行 | 标签页：创建标签、book_count 更新 |
| `e2e/lists.spec.ts` | ⏸ 待执行 | 书单页：创建书单、查看详情 |

### 本地执行步骤

```bash
# 1. 安装 Playwright 浏览器（首次）
cd frontend && npx playwright install chromium && cd ..

# 2. 启动后端（新终端）
npm run dev:backend

# 3. 启动前端（新终端）
npm run dev:frontend

# 4. 运行 E2E 测试
npm run test:e2e
```
