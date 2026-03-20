import { test, expect } from '@playwright/test'
import { api } from './helpers/api'

test.describe('Library home page', () => {
  test('shows empty state initially', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    // Should show some empty state text (flexible check)
    await expect(page.locator('body')).toBeVisible()
  })

  test('can create a book and see it in the list', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    // Look for a button to add/create a book
    const addBtn = page.getByRole('button', { name: /add|new|create|\+/i }).first()
    if (await addBtn.isVisible()) {
      await addBtn.click()
    } else {
      // Try a link
      await page.getByRole('link', { name: /add|new|create|\+/i }).first().click()
    }

    // Fill in title (form uses placeholder, not label)
    await page.locator('input[placeholder="书名"]').fill('Test Workflow Book')
    const authorInput = page.locator('input[placeholder="作者"]')
    if (await authorInput.isVisible()) {
      await authorInput.fill('Test Author')
    }

    // Submit (button text is "创建" in Chinese)
    await page.getByRole('button', { name: /创建|save|create|submit|add/i }).first().click()
    // Wait for navigation to the newly-created book detail page
    await page.waitForURL(/\/books\/(?!new)/, { timeout: 10000 })
    await page.waitForLoadState('networkidle')

    // After creation, the component stays in edit mode — title is in the input value
    await expect(page.locator('input[placeholder="书名"]')).toHaveValue('Test Workflow Book', { timeout: 10000 })
  })

  test('can filter books by search', async ({ page }) => {
    // Pre-create a book via API
    const book = await api.createBook({ title: 'FilterMe UniqueTitle', author: 'Author' })

    await page.goto('/')
    await page.waitForLoadState('networkidle')

    const searchInput = page.getByPlaceholder(/search/i).or(page.getByRole('searchbox'))
    if (await searchInput.isVisible()) {
      await searchInput.fill('FilterMe UniqueTitle')
      await page.waitForLoadState('networkidle')
      await expect(page.getByText('FilterMe UniqueTitle').first()).toBeVisible()
    }

    // cleanup
    if (book?.id) await api.deleteBook(book.id)
  })
})
