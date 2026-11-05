import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
for (const width of [390, 768, 1440])
  test(`simulação real e exportações em ${width}px`, async ({ page, request }) => {
    const summary = (await (await request.get('http://127.0.0.1:4780/api/status')).json()).summary;
    const last = summary.last_contest;
    await page.setViewportSize({ width, height: 900 });
    await page.goto('http://127.0.0.1:4780');
    await page.getByRole('button', { name: 'Simulações', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Revisar Simulação', exact: true })
    ).toBeEnabled();
    await page
      .getByLabel('Regras da Estratégia')
      .fill('Gere 5 jogos; últimos 30 concursos; 8 pares; entre 4 e 6 primos');
    await page.getByLabel('Primeiro Concurso Alvo').fill(String(last - 2));
    await page.getByLabel('Último Concurso Alvo').fill(String(last));
    await page.getByLabel('Semente do Experimento').fill('interface-simulacao');
    await page.getByRole('button', { name: 'Revisar Simulação', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Confira o Experimento' })).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar e Simular', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Experimento JSON', exact: true })).toBeEnabled();
    await expect(
      page.getByRole('heading', { name: 'Acertos de 11 a 15', exact: true })
    ).toBeVisible();
    await expect(page.getByText('15 jogos em cada grupo', { exact: true })).toBeVisible();
    const csvPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Resumo CSV', exact: true }).click();
    const csv = readFileSync((await (await csvPromise).path())!, 'utf8');
    expect(csv).toContain('Semente Aleatória');
    expect(csv.split('\r\n')).toHaveLength(4);
    const jsonPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Experimento JSON', exact: true }).click();
    const result = JSON.parse(readFileSync((await (await jsonPromise).path())!, 'utf8'));
    expect(result.total_games).toBe(15);
    expect(result.games).toHaveLength(3);
    for (const group of result.games) {
      expect(group.strategy).toHaveLength(5);
      expect(group.baseline).toHaveLength(5);
    }
    for (const row of result.rows)
      expect(row.training.window.last_contest).toBeLessThan(row.contest);
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(axe.violations).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    ).toBeTruthy();
    await page.screenshot({ path: `.local/qa/simulations-${width}.png` });
    await page.getByLabel('Regras da Estratégia').fill('Gere 5 jogos com magia');
    await expect(page.getByRole('heading', { name: 'Confira o Experimento' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Revisar Simulação', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Confirmar e Simular', exact: true })
    ).toBeDisabled();
  });
