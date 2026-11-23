import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

const revision = readFileSync(new URL('../VERSION', import.meta.url), 'utf8').trim();
function fixture() {
  const values: Record<string, number> = {
    evens: 7,
    odds: 8,
    primes: 6,
    frame: 9,
    core: 6,
    fibonacci: 6,
    sum: 120,
    longest_run: 15,
    consecutive_pairs: 14,
  };
  const metric = (key: string, value: number | null) => ({
    key,
    samples: value === null ? 0 : 1,
    mean: value,
    min: value,
    max: value,
    modes: value === null ? [] : [value],
    distribution: value === null ? [] : [{ value, count: 1, percentage: 100 }],
  });
  const aggregate = {
    samples: 1,
    metrics: [
      ...Object.entries(values).map(([key, value]) => metric(key, value)),
      metric('repeated', null),
    ],
    rows: [5, 5, 5, 0, 0].map((value, index) => metric(`row${index + 1}`, value)),
    columns: [3, 3, 3, 3, 3].map((value, index) => metric(`column${index + 1}`, value)),
  };
  return {
    data_revision: 1,
    window: {
      mode: 'last',
      requested_count: 30,
      samples: 1,
      first_contest: 1,
      last_contest: 1,
      missing: 0,
    },
    historical_window: {
      mode: 'all',
      requested_count: null,
      samples: 1,
      first_contest: 1,
      last_contest: 1,
      missing: 0,
    },
    selected: aggregate,
    historical: aggregate,
    frequencies: Array.from({ length: 25 }, (_, i) => ({
      number: i + 1,
      count: i < 15 ? 1 : 0,
      percentage: i < 15 ? 100 : 0,
      historical_count: i < 15 ? 1 : 0,
      historical_percentage: i < 15 ? 100 : 0,
      delta_pp: 0,
      last_seen: i < 15 ? 1 : null,
      delay: i < 15 ? 0 : null,
      observed_delay: i < 15 ? 0 : 1,
      category: i < 8 ? 'hot' : i < 17 ? 'neutral' : 'cold',
    })),
    examples: [
      {
        contest: 1,
        numbers: Array.from({ length: 15 }, (_, i) => i + 1),
        ...values,
        repeated: null,
        rows: [5, 5, 5, 0, 0],
        columns: [3, 3, 3, 3, 3],
      },
    ],
    cycles: {
      total_closed: 1,
      mean_duration: 4.0,
      min_duration: 4,
      max_duration: 4,
      distribution: [{ value: 4, count: 1, percentage: 100 }],
      current: {
        cycle: 2,
        start_contest: 5,
        last_contest: 6,
        draws_elapsed: 2,
        closed: false,
        drawn: Array.from({ length: 20 }, (_, i) => ({ number: i + 1, first_contest: 5 })),
        missing: [21, 22, 23, 24, 25],
      },
      closed_cycles: [
        {
          cycle: 1,
          start_contest: 1,
          end_contest: 4,
          duration: 4,
          closing_numbers: [24, 25],
        },
      ],
    },
  };
}
test.beforeEach(async ({ page }) => {
  await page.route('**/api/health', (route) =>
    route.fulfill({ json: { status: 'ok', version: '0.1.0', review_version: revision } })
  );
  await page.route('**/api/status', (route) =>
    route.fulfill({
      json: {
        phase: 'data',
        storage_ready: true,
        import_available: true,
        summary: { total: 1, first_contest: 1, last_contest: 1, missing: 0, revision: 1 },
      },
    })
  );
  await page.route('**/api/tasks/current', (route) => route.fulfill({ json: null }));
  await page.route('**/api/results?*', (route) =>
    route.fulfill({ json: { rows: [], next_before: null } })
  );
  await page.route('**/api/analytics?*', (route) => route.fulfill({ json: fixture() }));
});

test('análises mostram frequência, classes e indicadores sem inventar atraso', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Análises', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Frequência das Dezenas', exact: true })
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Resumo Descritivo', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ciclo das Dezenas', exact: true })).toBeVisible();
  await expect(page.locator('.cycles-missing-list span')).toHaveCount(5);
  await expect(page.locator('.cycle-board .is-cycle-missing')).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Copiar Faltantes', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Dezena 25, Fria, 0 ocorrências', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Dezena 25', exact: true })).toBeVisible();
  await expect(page.getByText('Não aferido', { exact: true })).toBeVisible();
  const table = page
    .getByRole('table')
    .filter({ has: page.getByRole('columnheader', { name: 'Média da Janela', exact: true }) })
    .first();
  await expect(
    table
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader', { name: 'Fibonacci', exact: true }) })
  ).toContainText('6,00');
  await expect(page.getByText('Quantidade solicitada: 30.', { exact: false })).toBeVisible();
});

test('filtros enviam a janela escolhida e rejeitam intervalos inválidos', async ({ page }) => {
  const requests: string[] = [];
  await page.route('**/api/analytics?*', (route) => {
    requests.push(route.request().url());
    return route.fulfill({ json: fixture() });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Análises', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Frequência das Dezenas' })).toBeVisible();
  await page.getByLabel('Janela de Análise', { exact: true }).selectOption('all');
  await page.getByRole('button', { name: 'Aplicar Filtros' }).click();
  await expect.poll(() => requests.some((url) => url.endsWith('window=all'))).toBe(true);
  await expect(page.getByRole('button', { name: 'Aplicar Filtros' })).toBeEnabled();
  await page.getByLabel('Janela de Análise', { exact: true }).selectOption('custom');
  await page.getByLabel('Quantidade', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Aplicar Filtros' }).click();
  await expect.poll(() => requests.some((url) => url.endsWith('window=last&count=10'))).toBe(true);
  await expect(page.getByRole('button', { name: 'Aplicar Filtros' })).toBeEnabled();
  await page.getByLabel('Janela de Análise', { exact: true }).selectOption('range');
  await page.getByLabel('Do Concurso', { exact: true }).fill('3');
  await page.getByLabel('Até o Concurso', { exact: true }).fill('1');
  const before = requests.length;
  await page.getByRole('button', { name: 'Aplicar Filtros' }).click();
  await expect(page.getByRole('alert')).toContainText('intervalo de concursos válido');
  expect(requests.length).toBe(before);
});

test('falha do cálculo permite tentar novamente e janela vazia orienta importar', async ({
  page,
}) => {
  let fails = true;
  await page.route('**/api/analytics?*', (route) =>
    fails
      ? route.fulfill({ status: 500, json: { message: 'Falha de leitura simulada.' } })
      : route.fulfill({ json: { ...fixture(), window: { ...fixture().window, samples: 0 } } })
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Análises', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Falha de leitura simulada.');
  fails = false;
  await page.getByRole('button', { name: 'Tentar Novamente' }).click();
  await expect(page.getByRole('heading', { name: 'Nenhum Concurso Nesta Janela' })).toBeVisible();
  await page.getByRole('button', { name: 'Ir para Resultados' }).click();
  await expect(page.getByRole('heading', { name: 'Resultados', exact: true })).toBeVisible();
});

for (const [name, width, height] of [
  ['desktop', 1440, 1000],
  ['tablet', 768, 1024],
  ['mobile', 390, 844],
] as const) {
  test(`análises acessíveis e layout fixo em ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.getByRole('button', { name: 'Análises', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Frequência das Dezenas' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(audit.violations).toEqual([]);
    const header = await page.locator('header').boundingBox();
    const footer = await page.locator('footer').boundingBox();
    await page.locator('main').evaluate((el) => el.scrollTo(0, el.scrollHeight));
    expect(await page.locator('header').boundingBox()).toEqual(header);
    expect(await page.locator('footer').boundingBox()).toEqual(footer);
    await page.locator('main').evaluate((el) => el.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/analytics-${name}.png` });
  });
}
