import { test, expect } from '@playwright/test';
for (const width of [390, 1440])
  test(`atalhos de paginação em ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 900 });
    const summary = (await (await request.get('http://127.0.0.1:4780/api/status')).json()).summary;
    const last = Math.ceil(summary.total / 30);
    await page.goto('http://127.0.0.1:4780/');
    const first = page.getByRole('button', { name: 'Ir para a primeira página', exact: true });
    const end = page.getByRole('button', { name: 'Ir para a última página', exact: true });
    await expect(end).toBeEnabled();
    await expect(first).toBeDisabled();
    await end.click();
    await expect(page.getByText(`Página ${last} de ${last}`, { exact: true })).toBeVisible();
    await expect(page.locator('.results-table tbody tr').last().getByRole('rowheader')).toHaveText(
      '1'
    );
    await expect(end).toBeDisabled();
    await page.getByRole('button', { name: 'Mais Recentes', exact: true }).click();
    await expect(page.getByText(`Página ${last - 1} de ${last}`, { exact: true })).toBeVisible();
    await first.click();
    await expect(page.getByText(`Página 1 de ${last}`, { exact: true })).toBeVisible();
    await expect(first).toBeDisabled();
    await page.getByRole('button', { name: 'Combinações', exact: true }).click();
    await page.getByRole('button', { name: 'Calcular Combinações' }).click();
    await expect(page.getByRole('heading', { name: 'Grupos Encontrados' })).toBeVisible();
    await expect(end).toBeEnabled();
    await end.click();
    await expect(end).toBeDisabled();
    await expect(page.getByText('Página 10 de 10', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Anterior', exact: true }).click();
    await expect(page.getByText('Página 9 de 10', { exact: true })).toBeVisible();
    await first.click();
    await expect(page.getByText('Página 1 de 10', { exact: true })).toBeVisible();
    await expect(first).toBeDisabled();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    ).toBeTruthy();
    await page.screenshot({ path: `.local/qa/pagination-${width}.png` });
  });
