import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
for (const width of [390, 768, 1440]) {
  test(`referência e registro de apostas em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const target = {
      contest: 9999,
      draw_date: '2027-01-01',
      latest_contest: 9998,
      source: 'https://servicebus2.caixa.gov.br/portaldeloterias/api/lotofacil',
    };
    let saved: {
      games: number[][];
      confirmed: boolean;
      contest: number;
      draw_date: string;
      historical?: boolean;
    } | null = null;
    await page.route('**/api/bets/next', (route) => route.fulfill({ json: target }));
    await page.route('**/api/generation/palpite', (route) =>
      route.fulfill({
        json: {
          numbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
          summary:
            'Palpite IA gerado com base nos últimos 30 concursos: 7 pares, 6 primos, soma 120. Edite as dezenas livremente.',
        },
      })
    );
    await page.route('**/api/bets/history', (route) =>
      route.fulfill({
        json: {
          unique_sets: 2,
          repeated_sets: 1,
          total_entries: 4,
          groups: [
            {
              key: '01-02-03-04-05-06-07-08-09-10-11-12-13-14-15',
              numbers: Array.from({ length: 15 }, (_, i) => i + 1),
              times_played: 3,
              checked_count: 3,
              pending_count: 0,
              best_hits: 12,
              winning_count: 2,
              paid_cents: 1050,
              gain_cents: 2100,
              entries: [
                {
                  id: 'fixture-1',
                  contest: 9998,
                  draw_date: '2026-12-31',
                  actual_date: '2026-12-31',
                  hits: 11,
                  price_cents: 350,
                  gain_cents: 700,
                  selected: true,
                },
                {
                  id: 'fixture-old-1',
                  contest: 9995,
                  draw_date: '2026-12-26',
                  actual_date: '2026-12-26',
                  hits: 12,
                  price_cents: 350,
                  gain_cents: 1400,
                  selected: false,
                },
                {
                  id: 'fixture-old-2',
                  contest: 9990,
                  draw_date: '2026-12-20',
                  actual_date: '2026-12-20',
                  hits: 9,
                  price_cents: 350,
                  gain_cents: 0,
                  selected: false,
                },
              ],
            },
            {
              key: '05-06-07-08-09-10-11-12-13-14-15-16-17-18-19',
              numbers: Array.from({ length: 15 }, (_, i) => i + 5),
              times_played: 1,
              checked_count: 1,
              pending_count: 0,
              best_hits: 10,
              winning_count: 0,
              paid_cents: 350,
              gain_cents: 0,
              entries: [
                {
                  id: 'fixture-3',
                  contest: 9998,
                  draw_date: '2026-12-31',
                  actual_date: '2026-12-31',
                  hits: 10,
                  price_cents: 350,
                  gain_cents: 0,
                  selected: true,
                },
              ],
            },
          ],
        },
      })
    );
    await page.route('**/api/bets/contest/*', (route) => {
      const contest = Number(route.request().url().split('/').pop());
      return route.fulfill({
        json: { contest, known: true, draw_date: '2026-11-19' },
      });
    });
    const priceSchedules: Array<{
      effective_from: string;
      prices: Array<{ numbers_count: number; price_cents: number }>;
    }> = [
      {
        effective_from: '2020-01-01',
        prices: [
          { numbers_count: 15, price_cents: 350 },
          { numbers_count: 16, price_cents: 5600 },
          { numbers_count: 17, price_cents: 47600 },
          { numbers_count: 18, price_cents: 285600 },
          { numbers_count: 19, price_cents: 1356600 },
          { numbers_count: 20, price_cents: 5426400 },
        ],
      },
    ];
    await page.route('**/api/bets/prices', async (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        priceSchedules.unshift(body);
      }
      await route.fulfill({
        json: {
          today: '2026-11-18',
          current: priceSchedules[priceSchedules.length - 1].prices.map((p) => ({
            ...p,
            effective_from: '2020-01-01',
          })),
          schedules: priceSchedules,
        },
      });
    });
    await page.route(/\/api\/bets(?:\?.*)?$/, async (route) => {
      if (route.request().method() === 'POST') {
        saved = route.request().postDataJSON();
        await route.fulfill({ json: { added: saved!.games.length, duplicates: 0 } });
      } else {
        const payload = {
          dates: ['2027-01-01', '2026-12-31'],
          total: 2,
          rows: [
            {
              id: 'fixture-1',
              contest: 9998,
              draw_date: '2026-12-31',
              created_at: '2026-11-05T20:00:00Z',
              numbers: Array.from({ length: 15 }, (_, i) => i + 1),
              price_cents: 350,
              gain_cents: 700,
              hits: 11,
              matched: Array.from({ length: 11 }, (_, i) => i + 1),
              missed: [16, 17, 18, 19],
              actual_date: '2026-12-31',
              checked_at: '2027-01-01T00:00:00Z',
            },
            {
              id: 'fixture-3',
              contest: 9998,
              draw_date: '2026-12-31',
              created_at: '2026-11-05T20:00:00Z',
              numbers: Array.from({ length: 15 }, (_, i) => i + 5),
              price_cents: 350,
              gain_cents: 0,
              hits: 10,
              matched: Array.from({ length: 10 }, (_, i) => i + 5),
              missed: [1, 2, 3, 4, 16],
              actual_date: '2026-12-31',
              checked_at: '2027-01-01T00:00:00Z',
            },
            {
              id: 'fixture-2',
              contest: 9999,
              draw_date: '2027-01-01',
              created_at: '2026-11-05T20:00:00Z',
              numbers: Array.from({ length: 15 }, (_, i) => i + 1),
              hits: null,
              matched: [],
              missed: [],
              actual_date: null,
              checked_at: null,
            },
          ],
        };
        const drawDate = new URL(route.request().url()).searchParams.get('draw_date');
        const hitsParam = new URL(route.request().url()).searchParams.get('hits');
        if (drawDate) payload.rows = payload.rows.filter((row) => row.draw_date === drawDate);
        if (hitsParam === 'pending') payload.rows = payload.rows.filter((row) => row.hits === null);
        else if (hitsParam === 'winning')
          payload.rows = payload.rows.filter((row) => (row.hits ?? 0) >= 11);
        else if (hitsParam)
          payload.rows = payload.rows.filter((row) => row.hits === Number(hitsParam));
        payload.total = payload.rows.length;
        await route.fulfill({ json: payload });
      }
    });
    await page.goto('http://127.0.0.1:4780/');
    await page.getByRole('button', { name: 'Gerar Jogos', exact: true }).click();
    await page.getByLabel('Descreva os Jogos').fill('Gere 2 jogos; 9 repetidas do concurso 1');
    const response = page.waitForResponse((r) => r.url().endsWith('/api/generation/preview'));
    await page.getByRole('button', { name: 'Interpretar Texto', exact: true }).click();
    const preview = await (await response).json();
    expect(preview.reference.contest).toBe(1);
    expect(preview.rules.bounds.repeated).toEqual({ min: 9, max: 9 });
    await page.getByRole('button', { name: 'Confirmar Regras e Gerar' }).click();
    await expect(page.getByRole('button', { name: 'Exportar CSV' })).toBeEnabled();
    await page.getByRole('checkbox', { name: 'Selecionar todos os jogos gerados' }).check();
    await page.getByRole('button', { name: 'Consultar Próximo Concurso na Caixa' }).click();
    await expect(page.getByRole('button', { name: 'Salvar Apostas' })).toBeDisabled();
    await page
      .getByLabel('Confirmo que já apostei os jogos selecionados para o concurso 9999.')
      .check();
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(axe.violations).toEqual([]);
    await page.getByRole('button', { name: 'Salvar Apostas' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: '2 apostas registradas' })
    ).toBeVisible();
    expect(saved!.games).toHaveLength(2);
    expect(saved!.confirmed).toBe(true);
    expect(saved!.contest).toBe(target.contest);
    expect(saved!.draw_date).toBe(target.draw_date);
    for (const game of saved!.games)
      expect(game.filter((n) => preview.reference.numbers.includes(n))).toHaveLength(9);
    await page
      .getByLabel('Descreva os Jogos')
      .fill('Gere 2 jogos; 8 repetidas fixas do concurso 1');
    await expect(page.getByRole('heading', { name: 'Jogos Gerados' })).toHaveCount(0);
    const fixedResponse = page.waitForResponse((r) => r.url().endsWith('/api/generation/preview'));
    await page.getByRole('button', { name: 'Interpretar Texto', exact: true }).click();
    const fixed = await (await fixedResponse).json();
    expect(fixed.reference_selection).toMatchObject({ count: 8, mode: 'fixed' });
    expect(fixed.reference_selection.fixed).toHaveLength(8);
    await expect(page.locator('.reference-selection-review')).toContainText(
      'Fixas em Todos os Jogos'
    );
    await page.getByRole('button', { name: 'Confirmar Regras e Gerar' }).click();
    await expect(page.getByRole('button', { name: 'Exportar CSV' })).toBeEnabled();
    expect(
      (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze())
        .violations
    ).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    await page.getByLabel('Descreva os Jogos').fill('Gere 2 jogos; 10 repetidas do concurso 1');
    await expect(page.getByRole('heading', { name: 'Jogos Gerados' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Confira as Regras' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Minhas Apostas', exact: true }).click();
    await expect(page.getByRole('cell', { name: '11 acertos', exact: true })).toBeVisible();
    await expect(page.locator('.bet-missed .bet-numbers').first().locator('span')).toHaveText([
      '16',
      '17',
      '18',
      '19',
    ]);
    await expect(page.locator('.bet-missed')).toHaveCount(2);
    await expect(page.locator('.bet-hit-signal')).toHaveCount(3);
    await expect(page.locator('.bet-hit-signal.is-prize')).toHaveCount(1);
    await expect(page.locator('.bet-hit-signal.is-pending')).toHaveCount(1);
    await expect(
      page.getByRole('cell', { name: 'Aguardando Resultado', exact: true })
    ).toBeVisible();
    const comparable = page.getByLabel('Selecionar aposta do concurso 9998');
    await expect(page.getByRole('button', { name: 'Duplicar', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Excluir', exact: true })).toBeDisabled();
    await comparable.nth(0).check();
    await comparable.nth(1).check();
    await expect(page.getByRole('button', { name: 'Duplicar (2)', exact: true })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Excluir (2)', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Duplicar (2)', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Duplicar Apostas para Concurso' })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Consultar Próximo Concurso na Caixa' }).click();
    await page.getByLabel(/Confirmo que já apostei os jogos selecionados/).check();
    await page.getByRole('button', { name: 'Salvar Apostas' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'apostas duplicadas para o concurso 9999' })
    ).toBeVisible();
    await comparable.nth(0).check();
    await page.getByRole('button', { name: 'Duplicar (1)', exact: true }).click();
    await page.getByRole('button', { name: 'Concurso anterior', exact: true }).click();
    await page.getByLabel('Número do Concurso').fill('3834');
    await page.getByRole('button', { name: 'Buscar Concurso', exact: true }).click();
    await expect(page.locator('.bet-target')).toContainText('19/11/2026');
    await page
      .getByLabel(/Confirmo que apostei os jogos selecionados no concurso anterior 3834/)
      .check();
    await page.getByRole('button', { name: 'Salvar Apostas' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'apostas duplicadas para o concurso 3834' })
    ).toBeVisible();
    expect(saved?.historical).toBe(true);
    expect(saved?.draw_date).toBe('2026-11-19');
    await page.getByRole('button', { name: 'Criar Jogo', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Criar Jogo Manualmente' })).toBeVisible();
    await page.getByRole('button', { name: 'Palpite IA', exact: true }).click();
    await expect(page.locator('.bet-create-panel .comparison-board .is-drawn')).toHaveCount(15);
    await expect(page.locator('.bet-palpite-note')).toContainText('Palpite IA gerado');
    await page.getByRole('button', { name: 'Limpar', exact: true }).click();
    await page.getByRole('button', { name: 'Espelho: Dezena 05', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Dezena 05', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.getByRole('button', { name: 'Espelho: Dezena 05', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Dezena 05', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    for (const num of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 24, 25]) {
      const label = String(num).padStart(2, '0');
      await page.getByRole('button', { name: `Dezena ${label}`, exact: true }).click();
    }
    await expect(page.locator('.bet-create-panel .comparison-board .is-drawn')).toHaveCount(16);
    await page.getByRole('button', { name: 'Consultar Próximo Concurso na Caixa' }).click();
    await page.getByLabel(/Confirmo que já apostei os jogos selecionados/).check();
    await page.getByRole('button', { name: 'Salvar Apostas' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'jogo(s) registrado(s) para o concurso 9999' })
    ).toBeVisible();
    await expect(page.locator('.bets-summary-strip')).toContainText('Valor pago');
    await expect(page.locator('.bets-summary-strip')).toContainText('Valor ganho');
    await expect(page.locator('.bets-summary-strip')).toContainText('7,00');
    await expect(page.locator('.bets-summary-strip')).not.toContainText('R$');
    await expect(page.getByRole('columnheader', { name: 'Ganho', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Tabela de Preços', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tabela de Preços e Vigência' })).toBeVisible();
    await page.getByLabel('Válido a partir de').fill('2099-01-01');
    await page.getByLabel('Valor para 15 dezenas em reais').fill('4,00');
    await expect(page.getByLabel('Valor para 16 dezenas em reais')).toHaveValue('64,00');
    await expect(page.getByLabel('Valor para 18 dezenas em reais')).toHaveValue('3.264,00');
    await page.getByRole('button', { name: 'Salvar Nova Vigência' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Vigência a partir de 01/01/2099 salva' })
    ).toBeVisible();
    await page.locator('.bet-prices-panel').getByRole('button', { name: 'Fechar' }).click();
    await comparable.nth(0).check();
    await comparable.nth(1).check();
    await page.getByRole('button', { name: 'Histórico das Dezenas (2)', exact: true }).click();
    const historyDialog = page.locator('.bet-history-dialog');
    await expect(historyDialog).toBeVisible();
    await expect(historyDialog.locator('.bet-history-group')).toHaveCount(2);
    await expect(historyDialog).toContainText('Jogado 3 vezes');
    await expect(historyDialog).toContainText('Jogado 1 vez');
    await expect(historyDialog).toContainText('9995');
    await expect(historyDialog).toContainText('12 acertos');
    await historyDialog.getByLabel('Somente repetidos (2+)').check();
    await expect(historyDialog.locator('.bet-history-group')).toHaveCount(1);
    await historyDialog.locator('.bet-history-check input').first().check();
    await historyDialog.getByRole('button', { name: 'Repetir Selecionados (1)' }).click();
    await expect(historyDialog).not.toBeVisible();
    await expect(page.locator('.bet-duplicate-panel')).toBeVisible();
    await page.locator('.bet-duplicate-panel').getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('button', { name: 'Comparar 2 Apostas', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Comparação com o Concurso 9998' })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Comparação com o Concurso 9998' })
    ).toBeInViewport();
    await expect(page.getByRole('heading', { name: 'Minha Aposta', exact: true })).toHaveCount(2);
    await expect(
      page.getByRole('heading', { name: /Aposta 01 · \d+ acertos · \d+ sorteadas fora da aposta/ })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: /Aposta 02 · \d+ acertos · \d+ sorteadas fora da aposta/ })
    ).toBeVisible();
    await expect(page.locator('.bet-comparison-summary > p')).toHaveCount(0);
    await expect(page.locator('.comparison-board .is-hit')).toHaveCount(21);
    await expect(page.locator('.comparison-board .is-error')).toHaveCount(9);
    await expect(page.locator('.comparison-metrics')).toHaveCount(2);
    expect(
      await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    ).toMatchObject({ violations: [] });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    await page.screenshot({ path: `.local/qa/bets-${width}.png` });
    await expect(page.getByRole('combobox', { name: 'Data Prevista', exact: true })).toHaveValue(
      ''
    );
    await page
      .getByRole('combobox', { name: 'Data Prevista', exact: true })
      .selectOption('2026-12-31');
    await page.getByRole('button', { name: 'Buscar Apostas', exact: true }).click();
    await expect(page.getByRole('cell', { name: 'Aguardando Resultado', exact: true })).toHaveCount(
      0
    );
    await expect(page.getByRole('cell', { name: '11 acertos', exact: true })).toBeVisible();
    await expect(
      page.getByRole('combobox', { name: 'Data Prevista', exact: true }).locator('option')
    ).toHaveCount(3);
    await page.getByRole('combobox', { name: 'Acertos', exact: true }).selectOption('11');
    await page.getByRole('button', { name: 'Buscar Apostas', exact: true }).click();
    await expect(page.getByRole('cell', { name: '11 acertos', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: '10 acertos', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Limpar Seleção', exact: true }).click();
    await expect(page.getByRole('combobox', { name: 'Acertos', exact: true })).toHaveValue('');
    await expect(page.getByRole('combobox', { name: 'Data Prevista', exact: true })).toHaveValue(
      ''
    );
    await expect(page.getByRole('cell', { name: '10 acertos', exact: true })).toBeVisible();
  });
}
