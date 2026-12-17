import { expect, test } from '@playwright/test'

test('tela inicial abre e Jogar renderiza o mundo isométrico', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Café Empire' })).toBeVisible()
  await page.getByRole('button', { name: 'Jogar' }).click()
  await expect(page.getByTestId('game-canvas')).toHaveAttribute('data-ready', 'true')
  await expect(page.locator('canvas')).toBeVisible()
  await expect(page.getByTestId('money')).toHaveText('$ 0,00')
  expect(errors).toEqual([])
})

test('Voltar retorna à tela inicial e é possível jogar de novo', async ({ page }) => {
  await page.goto('/')
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Jogar' }).click()
    await expect(page.getByTestId('game-canvas')).toHaveAttribute('data-ready', 'true')
    await page.getByRole('button', { name: 'Voltar' }).click()
    await expect(page.getByRole('heading', { name: 'Café Empire' })).toBeVisible()
    await expect(page.locator('canvas')).toHaveCount(0)
  }
})
