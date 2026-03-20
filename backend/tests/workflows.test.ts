import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createTestDb } from './setup.js'
import { createBooksRouter } from '../src/routes/books.js'
import { createTagsRouter } from '../src/routes/tags.js'
import { createListsRouter } from '../src/routes/lists.js'
import { createFilesRouter } from '../src/routes/files.js'
import fs from 'fs'
import path from 'path'
import os from 'os'
import type Database from 'better-sqlite3'

let db: Database.Database
let booksApp: ReturnType<typeof createBooksRouter>
let tagsApp: ReturnType<typeof createTagsRouter>
let listsApp: ReturnType<typeof createListsRouter>
let filesApp: ReturnType<typeof createFilesRouter>
let tmpDir: string

beforeEach(() => {
  db = createTestDb()
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'librarian-test-'))
  process.env.NAS_ROOT = tmpDir
  booksApp = createBooksRouter(db)
  tagsApp = createTagsRouter(db)
  listsApp = createListsRouter(db)
  filesApp = createFilesRouter(db)
})

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true })
  delete process.env.NAS_ROOT
})

describe('Scenario 1: Book full lifecycle', () => {
  it('creates, updates, and deletes a book with cascade', async () => {
    // 1. Create book with status=unread → progress should be 0
    const createRes = await booksApp.request('/api/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Dune', author: 'Herbert', status: 'unread' }),
    })
    expect(createRes.status).toBe(201)
    const createdBook = await createRes.json()
    expect(createdBook.progress).toBe(0)
    const bookId = createdBook.id

    // 2. GET /api/books → book appears in list
    const listRes = await booksApp.request('/api/books')
    expect(listRes.status).toBe(200)
    const listBody = await listRes.json()
    expect(listBody.data.some((b: any) => b.id === bookId)).toBe(true)

    // 3. PATCH to reading with progress=50
    const patchRes = await booksApp.request(`/api/books/${bookId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'reading', progress: 50 }),
    })
    expect(patchRes.status).toBe(200)
    const patchedBook = await patchRes.json()
    expect(patchedBook.progress).toBe(50)

    // 4. GET /api/books/:id → verify updated values
    const getRes = await booksApp.request(`/api/books/${bookId}`)
    expect(getRes.status).toBe(200)
    const fetchedBook = await getRes.json()
    expect(fetchedBook.progress).toBe(50)
    expect(fetchedBook.status).toBe('reading')

    // 5. Insert a tag and book_tag, insert a list and book_list directly via DB
    db.prepare('INSERT INTO tags (name) VALUES (?)').run('sci-fi')
    const tag = db.prepare('SELECT id FROM tags WHERE name = ?').get('sci-fi') as { id: number }
    db.prepare('INSERT INTO book_tags (book_id, tag_id) VALUES (?, ?)').run(bookId, tag.id)

    db.prepare('INSERT INTO lists (id, name) VALUES (?, ?)').run('list-1', 'My List')
    db.prepare('INSERT INTO book_lists (book_id, list_id, position) VALUES (?, ?, ?)').run(bookId, 'list-1', 0)

    // Verify associations exist before delete
    const bookTagsBefore = db.prepare('SELECT * FROM book_tags WHERE book_id = ?').all(bookId)
    expect(bookTagsBefore).toHaveLength(1)
    const bookListsBefore = db.prepare('SELECT * FROM book_lists WHERE book_id = ?').all(bookId)
    expect(bookListsBefore).toHaveLength(1)

    // 6. DELETE /api/books/:id → 204
    const deleteRes = await booksApp.request(`/api/books/${bookId}`, { method: 'DELETE' })
    expect(deleteRes.status).toBe(204)

    // 7. Verify cascades
    const bookTagsAfter = db.prepare('SELECT * FROM book_tags WHERE book_id = ?').all(bookId)
    expect(bookTagsAfter).toHaveLength(0)
    const bookListsAfter = db.prepare('SELECT * FROM book_lists WHERE book_id = ?').all(bookId)
    expect(bookListsAfter).toHaveLength(0)
  })
})

describe('Scenario 2: Book with file upload', () => {
  it('uploads, downloads, and re-uploads a file', async () => {
    // 1. Create book via booksApp
    const createRes = await booksApp.request('/api/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'The Foundation', author: 'Asimov' }),
    })
    expect(createRes.status).toBe(201)
    const book = await createRes.json()
    const bookId = book.id

    // 2. Upload epub via filesApp (multipart FormData)
    const formData1 = new FormData()
    formData1.append('file', new Blob(['epub content here'], { type: 'application/epub+zip' }), 'foundation.epub')
    const uploadRes = await filesApp.request(`/api/books/${bookId}/file`, {
      method: 'POST',
      body: formData1,
    })
    expect(uploadRes.status).toBe(200)

    // Verify file_name and mime_type updated in DB
    const dbBook = db.prepare('SELECT file_name, mime_type FROM books WHERE id = ?').get(bookId) as any
    expect(dbBook.file_name).toBe('foundation.epub')
    expect(dbBook.mime_type).toBe('application/epub+zip')

    // 3. Download via filesApp → verify Content-Disposition
    const downloadRes = await filesApp.request(`/api/books/${bookId}/file`)
    expect(downloadRes.status).toBe(200)
    expect(downloadRes.headers.get('Content-Disposition')).toContain('foundation.epub')

    // 4. Upload a different file (new name) → old file deleted, new file in DB
    const formData2 = new FormData()
    formData2.append('file', new Blob(['new epub content'], { type: 'application/epub+zip' }), 'foundation-v2.epub')
    const reUploadRes = await filesApp.request(`/api/books/${bookId}/file`, {
      method: 'POST',
      body: formData2,
    })
    expect(reUploadRes.status).toBe(200)

    // Old file should be deleted from disk
    const oldFilePath = path.join(tmpDir, 'eBook', bookId, 'foundation.epub')
    expect(fs.existsSync(oldFilePath)).toBe(false)

    // New file_name updated in DB
    const updatedBook = db.prepare('SELECT file_name FROM books WHERE id = ?').get(bookId) as any
    expect(updatedBook.file_name).toBe('foundation-v2.epub')
  })
})

describe('Scenario 3: Tag management', () => {
  it('creates tags, associates them, and cascades on delete', async () => {
    // 1. Create 3 tags: fiction, science, history
    const fictRes = await tagsApp.request('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'fiction' }),
    })
    expect(fictRes.status).toBe(201)
    const fictionTag = await fictRes.json()

    const sciRes = await tagsApp.request('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'science' }),
    })
    expect(sciRes.status).toBe(201)
    const scienceTag = await sciRes.json()

    const histRes = await tagsApp.request('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'history' }),
    })
    expect(histRes.status).toBe(201)

    // 2. Create 2 books via booksApp
    const bookARes = await booksApp.request('/api/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Book A', status: 'unread' }),
    })
    expect(bookARes.status).toBe(201)
    const bookA = await bookARes.json()

    const bookBRes = await booksApp.request('/api/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Book B', status: 'unread' }),
    })
    expect(bookBRes.status).toBe(201)

    // 3. PUT /api/books/A/tags { tag_ids: [fiction_id, science_id] }
    const putTagsRes = await booksApp.request(`/api/books/${bookA.id}/tags`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag_ids: [fictionTag.id, scienceTag.id] }),
    })
    expect(putTagsRes.status).toBe(200)
    const bookATags = await putTagsRes.json()
    expect(bookATags).toHaveLength(2)

    // 4. GET /api/books?status=unread → both books in results
    const filterRes = await booksApp.request('/api/books?status=unread')
    expect(filterRes.status).toBe(200)
    const filteredBody = await filterRes.json()
    expect(filteredBody.data).toHaveLength(2)

    // 5. DELETE /api/tags/:fiction_id → verify book_tags for fiction is gone
    const delTagRes = await tagsApp.request(`/api/tags/${fictionTag.id}`, { method: 'DELETE' })
    expect(delTagRes.status).toBe(204)

    const remainingFiction = db.prepare('SELECT * FROM book_tags WHERE tag_id = ?').all(fictionTag.id)
    expect(remainingFiction).toHaveLength(0)

    // 6. GET /api/books/A → tags only contains science
    const bookAGetRes = await booksApp.request(`/api/books/${bookA.id}`)
    expect(bookAGetRes.status).toBe(200)
    const bookAFetched = await bookAGetRes.json()
    expect(bookAFetched.tags).toHaveLength(1)
    expect(bookAFetched.tags[0].name).toBe('science')
  })
})

describe('Scenario 4: Reading list management', () => {
  it('creates a list, adds books, reorders, and replaces', async () => {
    // 1. Create list via listsApp
    const listRes = await listsApp.request('/api/lists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'To Read' }),
    })
    expect(listRes.status).toBe(201)
    const list = await listRes.json()
    const listId = list.id

    // 2. Create books A, B, C via booksApp
    const bookARes = await booksApp.request('/api/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Book A' }),
    })
    const bookA = await bookARes.json()

    const bookBRes = await booksApp.request('/api/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Book B' }),
    })
    const bookB = await bookBRes.json()

    const bookCRes = await booksApp.request('/api/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Book C' }),
    })
    const bookC = await bookCRes.json()

    // 3. POST /api/lists/:id/books for A, B, C → positions auto-assigned (0, 1, 2)
    const addARes = await listsApp.request(`/api/lists/${listId}/books`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ book_id: bookA.id }),
    })
    expect(addARes.status).toBe(201)
    const addedA = await addARes.json()
    expect(addedA.position).toBe(0)

    const addBRes = await listsApp.request(`/api/lists/${listId}/books`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ book_id: bookB.id }),
    })
    expect(addBRes.status).toBe(201)
    const addedB = await addBRes.json()
    expect(addedB.position).toBe(1)

    const addCRes = await listsApp.request(`/api/lists/${listId}/books`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ book_id: bookC.id }),
    })
    expect(addCRes.status).toBe(201)
    const addedC = await addCRes.json()
    expect(addedC.position).toBe(2)

    // 4. GET /api/lists/:id → verify books in order [A, B, C]
    const getListRes = await listsApp.request(`/api/lists/${listId}`)
    expect(getListRes.status).toBe(200)
    const fetchedList = await getListRes.json()
    expect(fetchedList.books).toHaveLength(3)
    expect(fetchedList.books[0].id).toBe(bookA.id)
    expect(fetchedList.books[1].id).toBe(bookB.id)
    expect(fetchedList.books[2].id).toBe(bookC.id)

    // 5. PATCH /api/lists/:id/books/B { position: 20 } → verify updated
    const patchBRes = await listsApp.request(`/api/lists/${listId}/books/${bookB.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ position: 20 }),
    })
    expect(patchBRes.status).toBe(200)
    const bookBEntry = db.prepare('SELECT position FROM book_lists WHERE book_id = ? AND list_id = ?').get(bookB.id, listId) as { position: number }
    expect(bookBEntry.position).toBe(20)

    // 6. PUT /api/lists/:id/books [{ book_id: A, position: 0 }] → only A remains
    const replaceRes = await listsApp.request(`/api/lists/${listId}/books`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([{ book_id: bookA.id, position: 0 }]),
    })
    expect(replaceRes.status).toBe(200)

    // Verify C is no longer in list
    const afterReplaceRes = await listsApp.request(`/api/lists/${listId}`)
    const afterReplaceList = await afterReplaceRes.json()
    expect(afterReplaceList.books).toHaveLength(1)
    expect(afterReplaceList.books[0].id).toBe(bookA.id)

    // 7. DELETE /api/lists/:id → 204; books still exist
    const delListRes = await listsApp.request(`/api/lists/${listId}`, { method: 'DELETE' })
    expect(delListRes.status).toBe(204)

    // Verify books A/B/C still exist in books table
    const checkA = db.prepare('SELECT id FROM books WHERE id = ?').get(bookA.id)
    const checkB = db.prepare('SELECT id FROM books WHERE id = ?').get(bookB.id)
    const checkC = db.prepare('SELECT id FROM books WHERE id = ?').get(bookC.id)
    expect(checkA).toBeTruthy()
    expect(checkB).toBeTruthy()
    expect(checkC).toBeTruthy()
  })
})

describe('Scenario 5: Cascade delete on book removal', () => {
  it('deletes a book and cascades all associations', async () => {
    // 1. Create book + upload file
    const createRes = await booksApp.request('/api/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'To Be Deleted' }),
    })
    expect(createRes.status).toBe(201)
    const book = await createRes.json()
    const bookId = book.id

    const formData = new FormData()
    formData.append('file', new Blob(['some epub content'], { type: 'application/epub+zip' }), 'delete-me.epub')
    const uploadRes = await filesApp.request(`/api/books/${bookId}/file`, {
      method: 'POST',
      body: formData,
    })
    expect(uploadRes.status).toBe(200)

    // 2. Create 2 tags, associate both to book
    const tag1Res = await tagsApp.request('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'tag-one' }),
    })
    const tag1 = await tag1Res.json()

    const tag2Res = await tagsApp.request('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'tag-two' }),
    })
    const tag2 = await tag2Res.json()

    await booksApp.request(`/api/books/${bookId}/tags`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag_ids: [tag1.id, tag2.id] }),
    })

    // 3. Create 2 lists, add book to both
    const list1Res = await listsApp.request('/api/lists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'List One' }),
    })
    const list1 = await list1Res.json()

    const list2Res = await listsApp.request('/api/lists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'List Two' }),
    })
    const list2 = await list2Res.json()

    await listsApp.request(`/api/lists/${list1.id}/books`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ book_id: bookId }),
    })
    await listsApp.request(`/api/lists/${list2.id}/books`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ book_id: bookId }),
    })

    // 4. DELETE /api/books/:id → 204
    const deleteRes = await booksApp.request(`/api/books/${bookId}`, { method: 'DELETE' })
    expect(deleteRes.status).toBe(204)

    // 5. Verify book_tags is empty
    const remainingBookTags = db.prepare('SELECT * FROM book_tags WHERE book_id = ?').all(bookId)
    expect(remainingBookTags).toHaveLength(0)

    // 6. Verify book_lists is empty
    const remainingBookLists = db.prepare('SELECT * FROM book_lists WHERE book_id = ?').all(bookId)
    expect(remainingBookLists).toHaveLength(0)

    // 7. GET /api/lists/:list1_id → book_count=0, books=[]
    const list1GetRes = await listsApp.request(`/api/lists/${list1.id}`)
    expect(list1GetRes.status).toBe(200)
    const list1Fetched = await list1GetRes.json()
    expect(list1Fetched.books).toEqual([])

    // 8. GET /api/lists/:list2_id → book_count=0, books=[]
    const list2GetRes = await listsApp.request(`/api/lists/${list2.id}`)
    expect(list2GetRes.status).toBe(200)
    const list2Fetched = await list2GetRes.json()
    expect(list2Fetched.books).toEqual([])
  })
})
