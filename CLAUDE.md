# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Librarian Agent is a full-stack TypeScript e-book management app for use with a NAS (Network Attached Storage). The monorepo has two workspaces: `backend` (Node.js/Hono REST API + SQLite) and `frontend` (React/Vite).

## Commands

### Development
```bash
# Start both servers (run in separate terminals)
npm run dev:backend      # API server on :3000 (tsx watch, hot reload)
npm run dev:frontend     # Vite dev server on :5173 (proxies /api → :3000)
```

### Testing
```bash
npm run test:backend     # Run all backend tests (Vitest, ~45 tests)
npm run test -w backend  # Same as above
# Run a single test file:
cd backend && npx vitest run tests/books.test.ts
```

### Build
```bash
npm run build:frontend   # TypeScript check + Vite build
```

### NAS Bootstrap
```bash
npm run bootstrap:nas    # Migrate legacy NAS directories to UUID naming
```

## Architecture

### Backend (`backend/src/`)

**Factory function dependency injection** — each router module exports a factory:
```ts
export function createBooksRouter(db: Database): OpenAPIHono { ... }
```
`index.ts` creates the DB once and passes it to all routers. This pattern enables tests to use isolated in-memory SQLite databases.

**Key files:**
- `index.ts` — Server entry point; validates `NAS_ROOT` env var at startup (fail-fast), assembles routers, mounts Swagger UI at `/docs`
- `db.ts` — SQLite schema (WAL mode, FK enforcement), returns `Database` instance
- `schemas.ts` — Zod schemas shared across routes; single source of truth for validation and OpenAPI spec generation
- `routes/books.ts` — Main CRUD + file references, search/filter/pagination
- `routes/files.ts` — Multipart upload, streaming download, NAS file ops
- `routes/tags.ts` / `routes/lists.ts` — Tag and reading list management

**OpenAPI pattern:** Every endpoint uses `@hono/zod-openapi`'s `createRoute()`, which auto-generates the OpenAPI 3.1 spec served at `/docs`.

**Database:** `better-sqlite3` (synchronous) — no async/await for DB calls. Prepared statements are pre-compiled for high-frequency queries.

**File storage:** Metadata in SQLite, actual files on NAS at `{NAS_ROOT}/eBook/{book_id}/{file_name}`.

### Frontend (`frontend/src/`)

- `App.tsx` — React Router v6 routes: `/`, `/books/:id`, `/lists`, `/lists/:id`, `/tags`
- `api/client.ts` — Centralized API client with namespace methods (`books.list()`, `tags.create()`, etc.)
- `pages/` — One file per route
- `components/` — Shared UI components (BookCard, FilterBar, ProgressBar, FileUpload, ListCard, TagBadge)

**Styling:** Tailwind CSS v4 — uses `@import "tailwindcss"` (not v3's three-directive pattern). No config file; configured via `@tailwindcss/vite` plugin.

**Design system:** Minimalist Swiss-style, accent `#00C06A`, no border-radius, fonts: Syne (titles) + Space Grotesk (body) via Google Fonts.

### Database Schema

```
books       — id (UUID), title, author, description, status (unread|reading|finished), progress (0-100), file metadata
tags        — id (autoincrement), name (unique)
book_tags   — junction (many-to-many, cascade delete)
lists       — id (UUID), name, description, created_at
book_lists  — junction with position (for custom ordering, cascade delete)
```

**Progress rules:** `finished` → always 100%, `unread` → always 0%, `reading` → user-defined.

### Testing Pattern

Backend tests use in-memory SQLite (`:memory:`) created per test file — no mocking. Test setup calls the same `createDb()` factory used in production, then passes the DB to route factories.

## Environment

Backend requires `.env` (loaded via `tsx --env-file=.env`, no dotenv library):
```
NAS_ROOT=/Volumes/NAS         # Required — validated at startup
PORT=3000                     # Optional, default 3000
DATABASE_PATH=./data/librarian.db  # Optional
```

## Key Design Decisions

- **No ESLint/Prettier** — TypeScript strict mode is the linter
- **Path sanitization** — `path.basename()` applied to all file paths from DB (defense-in-depth)
- **No authentication** — Designed for private network / single-user use
- **Sync SQLite** — Simpler transaction management, no async complexity

See `docs/project-overview.md` for deeper architecture notes, pitfalls, and rationale.
