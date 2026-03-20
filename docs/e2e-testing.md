# E2E 测试运行手册

## 沙盒权限（仅首次配置）

运行 E2E 测试需要在 `.claude/settings.local.json` 中开启本地端口绑定权限，**已配置完成**，无需重复操作。若权限失效，参考末尾的"故障排查"。

---

## 前置条件检查

```bash
# 确认 Playwright 已安装
ls frontend/node_modules/@playwright/test 2>/dev/null && echo "✅ 已安装" || echo "❌ 需安装"

# 确认 Chromium 已下载
ls ~/Library/Caches/ms-playwright/chromium-* 2>/dev/null && echo "✅ 已下载" || echo "❌ 需下载"
```

---

## 首次运行：一次性安装

```bash
# 安装 Playwright 依赖（如 node_modules 中没有）
cd frontend && npm install && cd ..

# 下载 Chromium 浏览器
cd frontend && npx playwright install chromium && cd ..
```

---

## 每次运行流程

**需要 3 个终端（或用 & 后台运行）：**

```bash
# 终端 1 — 启动后端（端口 3000）
npm run dev:backend

# 终端 2 — 启动前端（端口 5173）
npm run dev:frontend

# 终端 3 — 运行 E2E 测试
npm run test:e2e
```

确认两个服务就绪的标志：
- 后端：控制台输出 `Listening on port 3000`
- 前端：控制台输出 `Local: http://localhost:5173/`

---

## 输出测试报告（供 Claude 分析）

每次运行后，Playwright 会自动将结果写入 `docs/reports/e2e-results.json`。
运行完成后，将文件内容贴给 Claude，或说"读取 E2E 报告"，即可分析失败原因并修复。

```bash
# 运行测试并输出报告
npm run test:e2e

# 报告位置
docs/reports/e2e-results.json
```

报告包含：每个测试的名称、状态（passed/failed）、错误信息、截图路径（失败时）。

---

## 常用命令

```bash
# 运行全部 E2E 测试
npm run test:e2e

# 只运行某个文件
npx playwright test e2e/library.spec.ts --config=playwright.config.ts

# 只运行某个测试（按名称匹配）
npx playwright test --grep "can create a book" --config=playwright.config.ts

# 有头模式（可以看到浏览器窗口，便于调试）
npx playwright test --headed --config=playwright.config.ts

# 调试模式（逐步执行，带 Playwright Inspector）
npx playwright test --debug --config=playwright.config.ts

# 查看测试报告
npx playwright show-report
```

---

## 测试文件总览

| 文件 | 页面 | 测试数 | 覆盖场景 |
|------|------|--------|---------|
| `e2e/library.spec.ts` | `/` | 3 | 空状态显示、创建书目、搜索过滤 |
| `e2e/book-detail.spec.ts` | `/books/:id` | 3 | 详情展示、编辑标题、状态变更自动设 progress |
| `e2e/tags.spec.ts` | `/tags` | 2 | 页面加载、创建标签 |
| `e2e/lists.spec.ts` | `/lists` | 3 | 页面加载、创建书单、进入书单详情 |

### 各文件测试明细

**`e2e/library.spec.ts`**
1. `shows empty state initially` — 访问 `/`，页面正常渲染
2. `can create a book and see it in the list` — 通过 UI 创建书目，验证卡片出现
3. `can filter books by search` — 通过 API 预置数据，搜索过滤验证

**`e2e/book-detail.spec.ts`**（每个测试前通过 API 创建书目，测试后清理）
1. `shows book title on detail page` — 访问 `/books/:id`，标题可见
2. `can edit book title` — 点击编辑，修改标题，验证更新
3. `changing status to finished sets progress to 100` — 切换状态为 finished，progress 自动变 100

**`e2e/tags.spec.ts`**
1. `loads tags page` — 访问 `/tags`，页面正常渲染
2. `can create a new tag` — 输入标签名回车，验证标签出现

**`e2e/lists.spec.ts`**
1. `loads lists page` — 访问 `/lists`，页面正常渲染
2. `can create a new list` — 通过 UI 创建书单，验证出现在列表
3. `can view list detail` — 通过 API 预置书单，点击进入详情页，验证 URL 跳转

---

## API Helper（`e2e/helpers/api.ts`）

测试中通过该 helper 直接调用后端 API 预置/清理数据，避免在每个测试中重复 UI 操作：

```ts
api.createBook({ title, author?, status? })   // 创建书目，返回 { id, ... }
api.createTag(name)                            // 创建标签，返回 { id, name }
api.addTagToBook(bookId, tagIds)               // 给书目打标签
api.createList(name)                           // 创建书单，返回 { id, ... }
api.addBookToList(listId, bookId)              // 添加书目到书单
api.deleteBook(id)                             // 清理书目
api.deleteTag(id)                              // 清理标签
api.deleteList(id)                             // 清理书单
```

直接调用后端 `:3000`（非 Vite proxy），因此测试中可以独立于前端状态操作数据。

---

## 故障排查

### 后端/前端启动失败（EPERM listen）

原因：Claude Code 沙盒未开启本地端口绑定权限。

解决：确认 `.claude/settings.local.json` 包含以下配置，**然后重启 Claude Code 会话**：

```json
{
  "sandbox": {
    "network": {
      "allowLocalBinding": true,
      "allowAllUnixSockets": true
    },
    "filesystem": {
      "allowWrite": ["~/Library/Caches/ms-playwright"]
    }
  }
}
```

### Playwright 浏览器找不到

```bash
cd frontend && npx playwright install chromium
```

### tsx watch 模式报错（EPERM pipe）

改用一次性启动（不用 watch）：

```bash
# 后端
cd backend && NAS_ROOT=./data/nas node dist/src/index.js

# 或者直接用 tsx（无 watch）
cd backend && npx tsx --env-file=.env src/index.ts
```

### 测试失败：`api.createBook` 报网络错误

原因：E2E 测试启动时后端还没就绪。等后端日志出现 `Listening on port 3000` 后再运行测试。

### 测试中某步骤因 UI 选择器未匹配而跳过

E2E 测试使用宽松选择器（`if (await btn.isVisible())`），未找到元素时跳过而非失败。若关键步骤被跳过，用 `--headed` 模式观察实际 UI，按实际元素更新选择器。

---

## 相关文件

| 路径 | 说明 |
|------|------|
| `playwright.config.ts` | Playwright 配置，baseURL=`:5173`，Chromium only |
| `e2e/helpers/api.ts` | 直连 `:3000` 的 API helper |
| `e2e/*.spec.ts` | 各页面测试文件 |
| `.claude/settings.local.json` | 本地沙盒权限配置（不提交 git） |
| `docs/test-plan.md` | 测试场景设计文档 |
| `docs/reports/` | 历次测试结果报告 |
