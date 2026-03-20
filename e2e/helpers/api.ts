const BASE = 'http://localhost:3000/api'

async function post(path: string, body: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return res.json()
}

async function del(path: string) {
  await fetch(`${BASE}${path}`, { method: 'DELETE' })
}

export const api = {
  createBook: (data: { title: string; author?: string; status?: string }) =>
    post('/books', data),
  createTag: (name: string) => post('/tags', { name }),
  addTagToBook: (bookId: string, tagIds: number[]) =>
    fetch(`${BASE}/books/${bookId}/tags`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag_ids: tagIds }),
    }).then(r => r.json()),
  createList: (name: string) => post('/lists', { name }),
  addBookToList: (listId: string, bookId: string) =>
    post(`/lists/${listId}/books`, { book_id: bookId }),
  deleteBook: (id: string) => del(`/books/${id}`),
  deleteTag: (id: number) => del(`/tags/${id}`),
  deleteList: (id: string) => del(`/lists/${id}`),
}
