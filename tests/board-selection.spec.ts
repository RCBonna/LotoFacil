import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
for (const width of [390, 768, 1440])
  test(`seleção no volante por linha e teclado em ${width}px`, async ({ page, request }) => {
    const draws = (await (await request.get('http://127.0.0.1:4780/api/results?page=0')).json())
      .rows;
    await page.setViewportSize({ width, height: 900 });
    await page.goto('http://127.0.0.1:4780');
    await expect(page.getByRole('img', { name: /Volante da Lotofácil/ })).toBeVisible();
    await expect(page.locator('.lottery-board .is-drawn')).toHaveCount(0);
    const first = page.getByRole('button', {
      name: `Ver concurso ${draws[0].contest} no volante`,
      exact: true,
    });
    await first.locator('xpath=ancestor::tr').locator('td').first().click();
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.lottery-board .is-drawn')).toHaveCount(15);
    expect(await page.locator('.lottery-board .is-drawn').allTextContents()).toEqual(
      draws[0].numbers.map((n: number) => String(n).padStart(2, '0'))
    );
    const second = page.getByRole('button', {
      name: `Ver concurso ${draws[1].contest} no volante`,
      exact: true,
    });
    await second.focus();
    await second.press('Enter');
    await expect(second).toHaveAttribute('aria-pressed', 'true');
    await expect(first).toHaveAttribute('aria-pressed', 'false');
    expect(await page.locator('.lottery-board .is-drawn').allTextContents()).toEqual(
      draws[1].numbers.map((n: number) => String(n).padStart(2, '0'))
    );
    await expect(
      page.getByRole('img', { name: new RegExp(`Volante do concurso ${draws[1].contest}`) })
    ).toBeVisible();
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(result.violations).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    ).toBeTruthy();
    await page.screenshot({ path: `.local/qa/selected-draw-${width}.png` });
    await page.getByRole('button', { name: 'Limpar Volante', exact: true }).click();
    await expect(page.locator('.lottery-board .is-drawn')).toHaveCount(0);
    await first.click();
    await page.getByRole('button', { name: 'Mais Antigos', exact: true }).click();
    await expect(page.locator('.lottery-board .is-drawn')).toHaveCount(0);
  });
