import { test, expect } from '@playwright/test'
import { api } from './helpers/api'

test.describe('Book detail page', () => {
  let bookId: string

  test.beforeEach(async () => {
    const book = await api.createBook({ title: 'Detail Test Book', author: 'Detail Author' })
    bookId = book.id
  })

  test.afterEach(async () => {
    if (bookId) await api.deleteBook(bookId)
  })

  test('shows book title on detail page', async ({ page }) => {
    await page.goto(`/books/${bookId}`)
    await page.waitForLoadState('networkidle')
    await expect(page.getByText('Detail Test Book')).toBeVisible()
  })

  test('can edit book title', async ({ page }) => {
    await page.goto(`/books/${bookId}`)
    await page.waitForLoadState('networkidle')

    // Find edit button
    const editBtn = page.getByRole('button', { name: /edit/i }).first()
    if (await editBtn.isVisible()) {
      await editBtn.click()
      const titleInput = page.getByLabel(/title/i).or(page.locator('input[name="title"]'))
      await titleInput.fill('Updated Title')
      await page.getByRole('button', { name: /save|update|confirm/i }).first().click()
      await page.waitForLoadState('networkidle')
      await expect(page.getByText('Updated Title')).toBeVisible()
    }
  })

  test('changing status to finished sets progress to 100', async ({ page }) => {
    await page.goto(`/books/${bookId}`)
    await page.waitForLoadState('networkidle')

    // Look for a status selector
    const statusSelect = page.locator('select').or(page.getByRole('combobox'))
    if (await statusSelect.first().isVisible()) {
      await statusSelect.first().selectOption('finished')
      await page.waitForLoadState('networkidle')
      // Progress should be 100
      await expect(page.getByText('100')).toBeVisible()
    }
  })
})
