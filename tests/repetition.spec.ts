import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test('repetição real: pares consecutivos, todos os valores e referência uniforme', async ({
  page,
  request,
}) => {
  const raw = await (await request.get('http://127.0.0.1:4780/api/analytics?window=all')).json();
  const metric = raw.selected.metrics.find((m: { key: string }) => m.key === 'repeated');
  await page.goto('http://127.0.0.1:4780/');
  await page.getByRole('button', { name: 'Análises', exact: true }).click();
  // Default recent window, historical comparison must retain all valid historical pairs.
  const section = page.getByRole('region', {
    name: 'Repetição entre Concursos Consecutivos',
    exact: true,
  });
  await expect(section).toBeVisible();
  await expect(section).toContainText('Referência uniforme: 32,15%');
  const pct = (n: number) =>
    n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  for (let k = 5; k <= 15; k++) {
    const row = section
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader', { name: String(k), exact: true }) });
    await expect(row.locator('td').nth(2)).toHaveText(
      pct(metric.distribution.find((b: { value: number }) => b.value === k)?.percentage ?? 0)
    );
  }
  await expect(
    section
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader', { name: '9', exact: true }) })
  ).toContainText('32,15');
  const axe = await new AxeBuilder({ page })
    .include('.repetition-section')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(axe.violations).toEqual([]);
  await section.scrollIntoViewIfNeeded();
  await page.screenshot({ path: '.local/qa/repetition-1440.png' });
});
