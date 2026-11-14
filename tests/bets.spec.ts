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
    } | null = null;
    await page.route('**/api/bets/next', (route) => route.fulfill({ json: target }));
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
        if (drawDate) payload.rows = payload.rows.filter((row) => row.draw_date === drawDate);
        payload.total = payload.rows.length;
        await route.fulfill({ json: payload });
      }
    });
    await page.goto('http://127.0.0.1:4780/');
    await page.getByRole('button', { name: 'Gerar Jogos', exact: true }).click();
    await page.getByLabel('Descreva os Jogos').fill('Gere 2 jogos');
    await page.getByLabel('Usar dezenas de um concurso de referência').check();
    await page
      .getByRole('combobox', { name: 'Concurso de Referência', exact: true })
      .selectOption('contest');
    await page.getByLabel('Número do Concurso de Referência').fill('1');
    const response = page.waitForResponse((r) => r.url().endsWith('/api/generation/preview'));
    await page.getByRole('button', { name: 'Interpretar Texto', exact: true }).click();
    const preview = await (await response).json();
    expect(preview.reference.contest).toBe(1);
    expect(preview.rules.bounds.repeated).toEqual({ min: 9, max: 9 });
    await page.getByRole('button', { name: 'Confirmar Regras e Gerar' }).click();
    await expect(page.getByRole('button', { name: 'Exportar CSV' })).toBeEnabled();
    await page.getByRole('checkbox', { name: 'Selecionar todos os jogos gerados' }).check();
    await page.getByRole('button', { name: 'Consultar Próximo Concurso na Caixa' }).click();
    await expect(page.getByRole('button', { name: 'Salvar Apostas no SQLite' })).toBeDisabled();
    await page
      .getByLabel('Confirmo que já apostei os jogos selecionados para o concurso 9999.')
      .check();
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(axe.violations).toEqual([]);
    await page.getByRole('button', { name: 'Salvar Apostas no SQLite' }).click();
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
      .getByRole('combobox', { name: 'Quantidade de Dezenas da Referência', exact: true })
      .selectOption('8');
    await expect(page.getByRole('heading', { name: 'Jogos Gerados' })).toHaveCount(0);
    await page
      .getByRole('combobox', { name: 'Composição das Dezenas da Referência', exact: true })
      .selectOption('fixed');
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
    await page
      .getByRole('combobox', { name: 'Quantidade de Dezenas da Referência', exact: true })
      .selectOption('10');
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
      page.getByRole('heading', { name: 'Duplicar Apostas para Novo Concurso' })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Consultar Próximo Concurso na Caixa' }).click();
    await page.getByLabel(/Confirmo que já apostei os jogos selecionados/).check();
    await page.getByRole('button', { name: 'Salvar Apostas no SQLite' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'apostas duplicadas para o concurso 9999' })
    ).toBeVisible();
    await comparable.nth(0).check();
    await comparable.nth(1).check();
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
  });
}
