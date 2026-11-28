import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

const revision = readFileSync(new URL('../VERSION', import.meta.url), 'utf8').trim();
const emptySummary = { total: 0, first_contest: null, last_contest: null, missing: 0, revision: 0 };

test.beforeEach(async ({ page }) => {
  await page.route('**/api/health', (route) =>
    route.fulfill({ json: { status: 'ok', version: '0.1.0', review_version: revision } })
  );
  await page.route('**/api/status', (route) =>
    route.fulfill({
      json: { phase: 'data', storage_ready: true, import_available: true, summary: emptySummary },
    })
  );
  await page.route('**/api/tasks/current', (route) => route.fulfill({ json: null }));
  await page.route('**/api/results?*', (route) =>
    route.fulfill({ json: { rows: [], next_before: null } })
  );
});

test('estado vazio real, sem resultados ou importação fictícios', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.connection-strip').getByRole('status')).toHaveText(
    'Serviço conectado'
  );
  await expect(page.getByRole('heading', { name: 'Seu Histórico Começa Aqui' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Volante da Lotofácil/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Importar Planilha' })).toBeEnabled();
  await expect(page.getByRole('link', { name: 'Consultar a Fonte Oficial' })).toHaveAttribute(
    'href',
    'https://loterias.caixa.gov.br/Paginas/Lotofacil.aspx'
  );
});

test('falha de rede é recuperável na mesma tela', async ({ page }) => {
  let offline = true;
  await page.route('**/api/health', (route) =>
    offline
      ? route.abort('failed')
      : route.fulfill({ json: { status: 'ok', version: '0.1.0', review_version: revision } })
  );
  await page.goto('/');
  await expect(page.locator('.connection-strip').getByRole('status')).toHaveText(
    'Serviço indisponível'
  );
  offline = false;
  await page.getByRole('button', { name: 'Verificar Conexão' }).click();
  await expect(page.locator('.connection-strip').getByRole('status')).toHaveText(
    'Serviço conectado'
  );
});

test('resposta incompatível não é tratada como serviço pronto', async ({ page }) => {
  await page.route('**/api/status', (route) =>
    route.fulfill({ json: { phase: 'other-version', storage_ready: true } })
  );
  await page.goto('/');
  await expect(page.locator('.connection-strip').getByRole('status')).toHaveText(
    'Serviço indisponível'
  );
});

test('resposta HTML inesperada não quebra a tela', async ({ page }) => {
  await page.route('**/api/health', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<html>Erro do proxy</html>' })
  );
  await page.goto('/');
  await expect(page.locator('.connection-strip').getByRole('status')).toHaveText(
    'Serviço indisponível'
  );
  await expect(page.getByRole('heading', { name: 'Resultados', exact: true })).toBeVisible();
});

test('timeout libera uma nova tentativa', async ({ page }) => {
  await page.route('**/api/health', () => {});
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Verificando…' })).toBeDisabled();
  await expect(page.locator('.connection-strip').getByRole('status')).toHaveText(
    'Serviço indisponível',
    { timeout: 12000 }
  );
  await expect(page.getByRole('button', { name: 'Verificar Conexão' })).toBeEnabled();
});

test('ajuda é acessível por teclado e devolve foco', async ({ page }) => {
  await page.goto('/');
  const help = page.getByRole('button', { name: 'Abrir ajuda' });
  await help.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(help).toBeFocused();
});

test('roteiro preserva marcações na navegação e limpa ao recarregar', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Validar Esta Etapa' }).click();
  const item = page.getByRole('checkbox').first();
  await item.check();
  await expect(page.getByText('1 de 6', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Voltar aos Resultados' }).click();
  await page.getByRole('button', { name: 'Validar Esta Etapa' }).click();
  await expect(item).toBeChecked();
  await page.reload();
  await page.getByRole('button', { name: 'Validar Esta Etapa' }).click();
  await expect(page.getByRole('checkbox').first()).not.toBeChecked();
});

test('versão é fixa e cabeçalho/rodapé permanecem no viewport durante scroll central', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 600 });
  await page.goto('/');
  await expect(page.getByText(`Versão: ${revision}`, { exact: true })).toBeVisible();
  const before = await page.locator('header.topbar').boundingBox();
  const footer = await page.locator('footer').boundingBox();
  await page.locator('main').evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
  expect(await page.locator('main').evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect(await page.locator('header.topbar').boundingBox()).toEqual(before);
  expect(await page.locator('footer').boundingBox()).toEqual(footer);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByText(`Versão: ${revision}`, { exact: true })).toBeVisible();
});

test('preview de arquivo exige confirmação e atualiza histórico após gravar', async ({ page }) => {
  let saved = false;
  const report = {
    new: 1,
    unchanged: 2,
    rejected: 1,
    conflicts: 1,
    added: 0,
    issues: [{ row: 3, contest: 2, message: 'Dezenas repetidas.' }],
    issues_truncated: false,
  };
  const job = {
    id: 'test-import',
    state: 'review',
    source: 'Planilha local',
    message: 'Revise o resumo antes de gravar.',
    done: 0,
    total: 0,
    report,
  };
  await page.route('**/api/status', (route) =>
    route.fulfill({
      json: {
        phase: 'data',
        storage_ready: true,
        import_available: true,
        summary: saved
          ? { total: 1, first_contest: 1, last_contest: 1, missing: 0, revision: 1 }
          : emptySummary,
      },
    })
  );
  await page.route('**/api/results?*', (route) =>
    route.fulfill({
      json: {
        rows: saved ? [{ contest: 1, numbers: Array.from({ length: 15 }, (_, i) => i + 1) }] : [],
        next_before: null,
      },
    })
  );
  await page.route('**/api/imports/file', async (route) => {
    expect(route.request().headers()['x-lotofacil-client']).toBe('local-ui');
    await route.fulfill({ json: job });
  });
  await page.route('**/api/tasks/current', (route) =>
    route.fulfill({
      json: saved ? { ...job, state: 'completed', report: { ...report, added: 1 } } : null,
    })
  );
  await page.route('**/api/tasks/test-import/confirm', (route) => {
    saved = true;
    return route.fulfill({
      json: {
        ...job,
        state: 'completed',
        message: 'Concluído: 1 concurso incluído.',
        report: { ...report, added: 1 },
      },
    });
  });
  await page.goto('/');
  await expect(page.locator('.connection-strip').getByRole('status')).toHaveText(
    'Serviço conectado'
  );
  await page.locator('input[type=file]').setInputFiles({
    name: 'teste.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from('mock-xlsx'),
  });
  await expect(page.getByRole('heading', { name: 'Revisar Importação' })).toBeVisible();
  expect(saved).toBe(false);
  await page.getByRole('button', { name: 'Confirmar Importação' }).click();
  await expect(page.getByRole('heading', { name: 'Importação Concluída' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '15', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Atualizar Resultados' })).toBeEnabled();
});

test('rejeita extensão não suportada sem enviar arquivo', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.connection-strip').getByRole('status')).toHaveText(
    'Serviço conectado'
  );
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'teste.txt', mimeType: 'text/plain', buffer: Buffer.from('invalid') });
  await expect(page.getByRole('alert')).toContainText('Selecione um arquivo XLSX');
});

for (const [name, width, height] of [
  ['desktop', 1440, 1000],
  ['tablet', 768, 1024],
  ['mobile', 390, 844],
] as const) {
  test(`layout e acessibilidade em ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/');
    await expect(page.locator('.connection-strip').getByRole('status')).toHaveText(
      'Serviço conectado'
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(audit.violations).toEqual([]);
    expect(errors).toEqual([]);
    await page.screenshot({ path: `test-results/resultados-${name}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Validar Esta Etapa' }).click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
  });
}

test('permite abrir qualquer página na mesma aba ou em nova aba pela URL', async ({ page }) => {
  await page.goto('/?page=analytics');
  await expect(page.getByRole('heading', { name: 'Análises', exact: true })).toBeVisible();
  const expectedLinks = [
    ['Resultados', '?page=results'],
    ['Análises', '?page=analytics'],
    ['Combinações', '?page=combinations'],
    ['Gerar Jogos', '?page=generation'],
    ['Simulações', '?page=simulations'],
    ['Minhas Apostas', '?page=bets'],
    ['Validar Esta Etapa', '?page=validation'],
  ] as const;
  for (const [label, href] of expectedLinks) {
    const link = page.getByRole('link', { name: `Abrir ${label} em nova aba`, exact: true });
    await expect(link).toHaveAttribute('href', href);
    await expect(link).toHaveAttribute('target', '_blank');
  }
  await page.getByRole('button', { name: 'Minhas Apostas', exact: true }).click();
  await expect(page).toHaveURL(/\?page=bets$/);
  await expect(page.getByRole('heading', { name: 'Minhas Apostas', exact: true })).toBeVisible();
});
