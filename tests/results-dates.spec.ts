import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
const version = readFileSync(new URL('../VERSION', import.meta.url), 'utf8').trim();
for (const n of [10, 11])
  test(`resultados com datas e revisão de ${n} concursos`, async ({ page }) => {
    const draws = Array.from({ length: n }, (_, i) => ({
      contest: i + 2,
      draw_date: '2026-10-28',
      numbers: Array.from({ length: 15 }, (_, j) => j + 1),
      ...(i === 0
        ? {
            prize_tiers: [
              { hits: 15, winners: 0, prize_cents: 0 },
              { hits: 14, winners: 218, prize_cents: 196292 },
              { hits: 13, winners: 8957, prize_cents: 3500 },
              { hits: 12, winners: 101926, prize_cents: 1400 },
              { hits: 11, winners: 507002, prize_cents: 700 },
            ],
          }
        : {}),
    }));
    const summary = {
      total: 1,
      first_contest: 1,
      last_contest: 1,
      missing: 0,
      revision: 1,
      last_import_at: '2026-10-28T10:20:30Z',
      dates_missing: 0,
    };
    const job = {
      id: 'dates-test',
      state: 'review',
      source: 'Atualização Caixa',
      message: 'Confira antes de gravar.',
      done: n,
      total: n,
      report: {
        new: n,
        unchanged: 0,
        rejected: 0,
        conflicts: 0,
        added: 0,
        dates_completed: 0,
        preview_draws: n <= 10 ? draws : [],
        issues: [],
        issues_truncated: false,
      },
    };
    let saved = false;
    await page.route('**/api/**', (route) => {
      const p = new URL(route.request().url()).pathname;
      const body =
        p === '/api/health'
          ? { status: 'ok', version: '0.1.0', review_version: version }
          : p === '/api/status'
            ? { phase: 'data', storage_ready: true, import_available: true, summary }
            : p === '/api/results'
              ? {
                  rows: [
                    {
                      contest: 1,
                      draw_date: '2026-10-27',
                      numbers: Array.from({ length: 15 }, (_, i) => i + 1),
                    },
                  ],
                  next_before: null,
                }
              : p === '/api/tasks/current'
                ? null
                : p === '/api/imports/update'
                  ? job
                  : p.endsWith('/confirm')
                    ? ((saved = true), { ...job, state: 'completed' })
                    : job;
      return route.fulfill({ json: body });
    });
    await page.goto('/');
    await expect(page.getByText(/Última importação confirmada:/)).toContainText('28/10/2026');
    await expect(page.getByText(/Última importação confirmada:/)).toContainText('07:20:30');
    await expect(page.getByRole('cell', { name: '27/10/2026', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Atualizar Resultados', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Revisar Importação' })).toBeVisible();
    expect(saved).toBe(false);
    if (n <= 10) {
      const region = page.getByRole('region', { name: 'Concursos novos para conferência' });
      await expect(region.locator('tbody tr')).toHaveCount(n);
      await expect(region.getByRole('cell', { name: '28/10/2026', exact: true })).toHaveCount(n);
      await expect(page.locator('.import-prize-card')).toContainText('15 acertos');
      await expect(page.locator('.import-prize-card')).toContainText('Não houve acertador');
      await expect(page.locator('.import-prize-card')).toContainText(
        '218 apostas ganhadoras, 1.962,92'
      );
      await expect(page.locator('.import-prize-card')).toContainText(
        '507.002 apostas ganhadoras, 7,00'
      );
    } else
      await expect(page.getByRole('heading', { name: 'Concursos Antes da Inclusão' })).toHaveCount(
        0
      );
    await page.getByRole('button', { name: 'Confirmar Importação', exact: true }).click();
    expect(saved).toBe(true);
  });

test('oculta Revisar Importação quando não há novos resultados para revisar', async ({ page }) => {
  const emptyJob = {
    id: 'empty-review',
    kind: 'update',
    state: 'review',
    source: 'Atualização Caixa',
    done: 0,
    total: 0,
    message: 'Leitura concluída.',
    report: {
      total_read: 0,
      new: 0,
      added: 0,
      dates_completed: 0,
      unchanged: 0,
      rejected: 0,
      conflicts: 0,
      issues: [],
      issues_truncated: false,
      preview_draws: [],
    },
  };
  let cancelled = false;
  await page.route('**/api/**', (route) => {
    const p = new URL(route.request().url()).pathname;
    const body =
      p === '/api/health'
        ? { status: 'ok', version: '0.1.0', review_version: version }
        : p === '/api/status'
          ? {
              phase: 'data',
              storage_ready: true,
              import_available: true,
              summary: {
                total: 1,
                first_contest: 1,
                last_contest: 1,
                missing: 0,
                revision: 1,
                last_import_at: '2026-11-19T10:20:30Z',
                dates_missing: 0,
              },
            }
          : p === '/api/results'
            ? {
                rows: [
                  {
                    contest: 1,
                    draw_date: '2026-11-19',
                    numbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
                  },
                ],
                next_before: null,
              }
            : p === '/api/tasks/current'
              ? null
              : p === '/api/results/1/prizes'
                ? {
                    contest: 1,
                    draw_date: '2026-11-19',
                    numbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
                    prize_tiers: [
                      { hits: 15, winners: 2, prize_cents: 96905485 },
                      { hits: 14, winners: 188, prize_cents: 216158 },
                      { hits: 13, winners: 7322, prize_cents: 3500 },
                      { hits: 12, winners: 95850, prize_cents: 1400 },
                      { hits: 11, winners: 541422, prize_cents: 700 },
                    ],
                  }
                : p === '/api/imports/update'
                  ? emptyJob
                  : p.endsWith('/cancel')
                    ? ((cancelled = true), { ...emptyJob, state: 'cancelled' })
                    : emptyJob;
    return route.fulfill({ json: body });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Atualizar Resultados', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Revisar Importação' })).toHaveCount(0);
  await expect(
    page.getByRole('status').filter({ hasText: 'nenhum resultado novo para revisar' })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Atualizar Resultados', exact: true })
  ).toBeEnabled();
  expect(cancelled).toBe(true);
  await page.locator('.results-table tbody tr').first().click();
  await expect(page.getByRole('heading', { name: 'Premiação · Concurso 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Buscar e Salvar da Caixa', exact: true }).click();
  await expect(page.locator('.board-prizes')).toContainText('969.054,85');
  await expect(page.locator('.board-prizes')).toContainText('2 apostas ganhadoras');
  await expect(page.locator('.board-prizes')).toContainText('Salvo no banco local.');
});
