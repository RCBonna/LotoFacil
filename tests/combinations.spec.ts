import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
for (const width of [390, 768, 1440])
  test(`combinações reais em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('http://127.0.0.1:4780');
    await page.getByRole('button', { name: 'Combinações', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Combinações', exact: true })).toBeVisible();
    await page.getByRole('combobox', { name: 'Consulta', exact: true }).selectOption('specific');
    await page.getByRole('textbox', { name: 'Dezenas Separadas por Espaço' }).fill('01 02');
    await page.getByRole('button', { name: 'Calcular Combinações' }).click();
    await expect(page.getByRole('heading', { name: 'Grupos Encontrados' })).toBeVisible();
    await expect(page.getByRole('cell', { name: '01 · 02', exact: true })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    ).toBeTruthy();
    const a = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(a.violations).toEqual([]);
    await page.screenshot({ path: `.local/qa/combinations-${width}.png`, fullPage: true });
  });
