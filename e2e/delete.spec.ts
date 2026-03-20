import { test, expect } from '@playwright/test'
import { api } from './helpers/api'

test.describe('Delete functionality', () => {
  test('can delete a book from detail page', async ({ page }) => {
    const book = await api.createBook({ title: 'E2E Delete Book' })

    await page.goto(`/books/${book.id}`)
    await page.waitForLoadState('networkidle')

    // Accept confirm dialog automatically
    page.on('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: '删除' }).click()

    // Should navigate back to library
    await page.waitForURL('/')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText('E2E Delete Book')).not.toBeVisible()
  })

  test('can delete a tag from tags page', async ({ page }) => {
    const tag = await api.createTag('E2E Delete Tag')

    await page.goto('/tags')
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('button', { name: 'E2E Delete Tag' })).toBeVisible()

    // Click the × button inside the tag's container
    const tagRow = page.locator('div').filter({
      has: page.getByRole('button', { name: 'E2E Delete Tag' }),
    }).first()
    await tagRow.getByRole('button', { name: '×' }).click()

    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('button', { name: 'E2E Delete Tag' })).not.toBeVisible()
  })

  test('can delete a list from list detail page', async ({ page }) => {
    const list = await api.createList('E2E Delete List')

    await page.goto(`/lists/${list.id}`)
    await page.waitForLoadState('networkidle')

    // Accept confirm dialog automatically
    page.on('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: '删除书单' }).click()

    // Should navigate back to /lists
    await page.waitForURL('/lists')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText('E2E Delete List')).not.toBeVisible()
  })
})
