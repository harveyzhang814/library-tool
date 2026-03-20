import { test, expect } from '@playwright/test'
import { api } from './helpers/api'

test.describe('Reading lists page', () => {
  test('loads lists page', async ({ page }) => {
    await page.goto('/lists')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('body')).toBeVisible()
  })

  test('can create a new list', async ({ page }) => {
    await page.goto('/lists')
    await page.waitForLoadState('networkidle')

    const addBtn = page.getByRole('button', { name: /add|new|create|\+/i }).first()
    if (await addBtn.isVisible()) {
      await addBtn.click()
      const input = page.getByLabel(/name/i).or(page.locator('input[type="text"]').first())
      await input.fill('2024 Must Read')
      await page.getByRole('button', { name: /save|create|submit/i }).first().click()
      await page.waitForLoadState('networkidle')
      await expect(page.getByText('2024 Must Read')).toBeVisible()
    }
  })

  test('can view list detail', async ({ page }) => {
    const list = await api.createList('Playwright Test List')

    await page.goto('/lists')
    await page.waitForLoadState('networkidle')
    await page.getByText('Playwright Test List').click()
    await page.waitForLoadState('networkidle')
    await expect(page.url()).toContain(`/lists/`)

    await api.deleteList(list.id)
  })
})
