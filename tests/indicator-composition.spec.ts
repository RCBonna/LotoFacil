import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
const all = Array.from({ length: 25 }, (_, i) => i + 1);
const groups: [string, string, number[]][] = [
  ['evens', 'Pares', all.filter((n) => n % 2 === 0)],
  ['odds', 'Ímpares', all.filter((n) => n % 2 === 1)],
  ['primes', 'Primos', [2, 3, 5, 7, 11, 13, 17, 19, 23]],
  ['frame', 'Moldura', [1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 20, 21, 22, 23, 24, 25]],
  ['core', 'Miolo', [7, 8, 9, 12, 13, 14, 17, 18, 19]],
  ['fibonacci', 'Fibonacci', [1, 2, 3, 5, 8, 13, 21]],
];
for (const width of [390, 768, 1440])
  test(`composição independente dos indicadores em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 950 });
    await page.goto('http://127.0.0.1:4780');
    await page.getByRole('button', { name: 'Análises', exact: true }).click();
    const metrics = page.getByRole('region', { name: 'Indicadores por Concurso', exact: true });
    const board = page.locator('#metrics-composition');
    const distribution = page.locator('#distribution-composition');
    await expect(metrics).toBeVisible();
    for (const [, label, numbers] of groups) {
      await metrics.getByRole('button', { name: label, exact: true }).click();
      await expect(metrics.getByRole('button', { name: label, exact: true })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      expect(await board.locator('.is-indicator-number').allTextContents()).toEqual(
        numbers.map((n) => String(n).padStart(2, '0'))
      );
    }
    await expect(distribution.locator('.is-indicator-number')).toHaveCount(12);
    for (const [key, , numbers] of groups) {
      await page.getByRole('combobox', { name: 'Indicador', exact: true }).selectOption(key);
      expect(await distribution.locator('.is-indicator-number').allTextContents()).toEqual(
        numbers.map((n) => String(n).padStart(2, '0'))
      );
    }
    await expect(board.locator('.is-indicator-number')).toHaveCount(7);
    for (const key of ['sum', 'longest_run', 'consecutive_pairs', 'repeated']) {
      await page.getByRole('combobox', { name: 'Indicador', exact: true }).selectOption(key);
      await expect(distribution.locator('.is-indicator-number')).toHaveCount(0);
      await expect(distribution).toContainText('sem conjunto fixo');
    }
    await metrics.getByRole('button', { name: 'Soma das Dezenas', exact: true }).click();
    await expect(board.locator('.is-indicator-number')).toHaveCount(0);
    await expect(board).toContainText('sem conjunto fixo');
    const primes = metrics.getByRole('button', { name: 'Primos', exact: true });
    await primes.focus();
    await primes.press('Enter');
    await expect(board.locator('.is-indicator-number')).toHaveCount(9);
    await page.getByRole('combobox', { name: 'Indicador', exact: true }).selectOption('frame');
    await expect(distribution.locator('.is-indicator-number')).toHaveCount(16);
    const positions = page.getByRole('region', { name: 'Distribuição no Volante', exact: true });
    const positionBoard = page.locator('#positions-composition');
    await expect(positions.getByRole('button', { name: 'Linha 1', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(await positionBoard.locator('.is-indicator-number').allTextContents()).toEqual([
      '01',
      '02',
      '03',
      '04',
      '05',
    ]);
    await positions.getByRole('button', { name: 'Linha 3', exact: true }).click();
    await expect(positions.getByRole('button', { name: 'Linha 3', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(await positionBoard.locator('.is-indicator-number').allTextContents()).toEqual([
      '11',
      '12',
      '13',
      '14',
      '15',
    ]);
    await positions.getByRole('button', { name: 'Coluna 2', exact: true }).click();
    await expect(positions.getByRole('button', { name: 'Coluna 2', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(await positionBoard.locator('.is-indicator-number').allTextContents()).toEqual([
      '02',
      '07',
      '12',
      '17',
      '22',
    ]);
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(axe.violations).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    ).toBeTruthy();
    await board.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `.local/qa/indicator-composition-${width}.png` });
  });
