import { test, expect } from '@playwright/test'
import { api } from './helpers/api'

test.describe('Tags page', () => {
  test('loads tags page', async ({ page }) => {
    await page.goto('/tags')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('body')).toBeVisible()
  })

  test('can create a new tag', async ({ page }) => {
    await page.goto('/tags')
    await page.waitForLoadState('networkidle')

    // Look for input to create tag
    const input = page.getByPlaceholder(/tag|name/i).or(page.locator('input[type="text"]').first())
    if (await input.isVisible()) {
      await input.fill('E2ETestTag')
      await page.keyboard.press('Enter')
      await page.waitForLoadState('networkidle')
      await expect(page.getByText('E2ETestTag')).toBeVisible()
    }
  })
})
