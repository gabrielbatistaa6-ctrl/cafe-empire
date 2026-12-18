import { expect, test, type Page } from '@playwright/test'

async function play(page: Page) {
  await page.getByRole('button', { name: 'Jogar' }).click()
  await expect(page.getByTestId('game-canvas')).toHaveAttribute('data-ready', 'true')
  await page.waitForTimeout(300)
}

async function clickCell(page: Page, x: number, y: number) {
  const p = await page.evaluate(
    ([cx, cy]) => (window as unknown as { __cellToClient: (x: number, y: number) => { x: number; y: number } }).__cellToClient(cx!, cy!),
    [x, y],
  )
  await page.mouse.move(p.x, p.y)
  await page.waitForTimeout(80)
  await page.mouse.click(p.x, p.y)
  await page.waitForTimeout(120)
}

const money = (page: Page) => page.getByTestId('money')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await play(page)
  await page.getByRole('button', { name: 'Pausa' }).click()
})

test('tela inicial, Voltar e Jogar de novo', async ({ page }) => {
  await page.getByRole('button', { name: 'Voltar' }).click()
  await expect(page.getByRole('heading', { name: 'Café Empire' })).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  await play(page)
})

test('comprar uma mesa desconta o saldo e sobrevive ao recarregar', async ({ page }) => {
  await expect(money(page)).toHaveText('$ 600,00')
  await page.getByRole('button', { name: 'Loja' }).click()
  await page.getByTestId('buy-table').click()
  await clickCell(page, 9, 8)
  await expect(money(page)).toHaveText('$ 510,00')
  await page.reload()
  await play(page)
  await expect(money(page)).toHaveText(/\$ 5\d\d,\d\d/)
})

test('célula ocupada recusa o móvel', async ({ page }) => {
  await page.getByRole('button', { name: 'Loja' }).click()
  await page.getByTestId('buy-table').click()
  await clickCell(page, 6, 6)
  await expect(page.getByRole('status')).toHaveText('Esse espaço já está ocupado.')
  await expect(money(page)).toHaveText('$ 600,00')
})

test('selecionar, girar, mover e vender', async ({ page }) => {
  await clickCell(page, 5, 6)
  await expect(page.getByText('Cadeira', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Girar (R)' }).click()
  await page.getByRole('button', { name: 'Mover' }).click()
  await clickCell(page, 6, 5)
  await expect(page.getByRole('button', { name: /Vender/ })).toBeVisible()
  await page.getByRole('button', { name: /Vender/ }).click()
  await expect(money(page)).toHaveText('$ 620,00')
  await expect(page.getByTestId('seats')).toHaveText('1')
})

test('clientes entram, tomam café e pagam', async ({ page }) => {
  test.setTimeout(90_000)
  await page.getByRole('button', { name: '3x' }).click()
  await expect(page.getByTestId('served')).not.toHaveText('0', { timeout: 60_000 })
})

test('recomeçar restaura a cafeteria inicial', async ({ page }) => {
  await page.getByRole('button', { name: 'Loja' }).click()
  await page.getByTestId('buy-table').click()
  await clickCell(page, 9, 8)
  await page.getByRole('button', { name: 'Concluir' }).click()
  await page.getByRole('button', { name: 'Recomeçar' }).click()
  await page.getByRole('button', { name: 'Sim, recomeçar' }).click()
  await expect(money(page)).toHaveText('$ 600,00')
})

const manage = (page: Page, tab: string) =>
  page.getByRole('button', { name: 'Gestão' }).click().then(() => page.getByTestId('manage').getByRole('button', { name: tab, exact: true }).click())

test('comprar estoque desconta o saldo e soma ao estoque', async ({ page }) => {
  await manage(page, 'Estoque')
  await expect(page.getByTestId('stock-grain')).toContainText('20 em estoque')
  await page.getByTestId('buy-stock-grain').click()
  await expect(page.getByTestId('stock-grain')).toContainText('40 em estoque')
  await expect(money(page)).toHaveText('$ 580,00')
})

test('sem barista ninguém é atendido; contratar volta a vender', async ({ page }) => {
  test.setTimeout(90_000)
  await manage(page, 'Equipe')
  await page.getByRole('button', { name: 'Demitir' }).click()
  await expect(page.getByTestId('staff')).toHaveText('0')
  await expect(page.getByRole('status')).toContainText('contrate alguém')
  await page.getByRole('button', { name: '3x' }).click()
  await page.waitForTimeout(15_000)
  await expect(page.getByTestId('served')).toHaveText('0')
  await page.getByTestId('hire-barista-1').click()
  await expect(page.getByTestId('staff')).toHaveText('1')
  await expect(page.getByTestId('served')).not.toHaveText('0', { timeout: 60_000 })
})

test('preço do cardápio muda dentro da faixa e é recusado fora dela', async ({ page }) => {
  await manage(page, 'Cardápio')
  await expect(page.getByTestId('price-espresso')).toHaveText('$ 12,00')
  await page.getByRole('button', { name: 'Subir preço de Café expresso' }).click()
  await expect(page.getByTestId('price-espresso')).toHaveText('$ 13,00')
  for (let i = 0; i < 20; i++) await page.getByRole('button', { name: 'Subir preço de Café expresso' }).click()
  await expect(page.getByTestId('price-espresso')).toHaveText('$ 24,00')
  await expect(page.getByRole('status')).toContainText('Preço fora da faixa')
})

test('o dia fecha e o relatório aparece', async ({ page }) => {
  test.setTimeout(120_000)
  await page.getByRole('button', { name: '3x' }).click()
  await expect(page.getByTestId('day')).toHaveText('2', { timeout: 100_000 })
  await manage(page, 'Relatório')
  await expect(page.getByTestId('report').locator('tbody tr')).toHaveCount(2)
})
