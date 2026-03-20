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
  author: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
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
    book_id: z.string().min(1),
    position: z.number().int().min(0),
  })
)

export const UpdateBookInListSchema = z.object({
  position: z.number().int().min(0),
})

export const AddBookToListSchema = z.object({
  book_id: z.string().min(1),
})

export const BookListEntrySchema = z.object({
  book_id: z.string().uuid(),
  list_id: z.string().uuid(),
  position: z.number().int().min(0),
})

// ── Errors ────────────────────────────────────────────────────────────────
export const ErrorSchema = z.object({
  error: z.string(),
  code: z.string().optional(),
})
