import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
for (const width of [390, 768, 1440])
  test(`geração, revisão e CSV em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('http://127.0.0.1:4780/');
    await page.getByRole('button', { name: 'Gerar Jogos', exact: true }).click();
    await expect(page.locator('.generation-examples button[aria-pressed="true"]')).toHaveCount(0);
    await expect(page.locator('.generation-examples button').first()).toHaveText(
      'Análise × Estatísticas'
    );
    await page.getByRole('button', { name: 'Fixas e Primos', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Fixas e Primos', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.getByRole('button', { name: 'Análise × Estatísticas', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Análise × Estatísticas', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByLabel('Descreva os Jogos')).toHaveValue(
      /Gere 10 jogos; últimos \d+ concursos; quentes/
    );
    await expect(page.locator('.generation-analysis-summary')).toContainText(
      'Síntese calculada combinando a janela recente'
    );
    await page.getByRole('button', { name: 'Interpretar Texto', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Confira as Regras' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirmar Regras e Gerar' })).toBeEnabled();
    await page.getByRole('button', { name: 'Pares e Histórico', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Fixas e Primos', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    await expect(
      page.getByRole('button', { name: 'Pares e Histórico', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByLabel('Descreva os Jogos')).toHaveValue(
      /8 pares; 7 ímpares; entre 4 e 6 primos/
    );
    await page.locator('.generation-reproduction summary').click();
    await page.getByLabel('Semente Opcional').fill('teste-ui');
    await expect(
      page.getByRole('button', { name: 'Pares e Histórico', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Interpretar Texto', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Confira as Regras' })).toBeVisible();
    await expect(page.getByText(/Coincidência histórica: no máximo/)).toContainText('13 dezenas');
    await expect(page.getByRole('button', { name: 'Confirmar Regras e Gerar' })).toBeEnabled();
    await page.getByRole('button', { name: 'Confirmar Regras e Gerar' }).click();
    await expect(page.getByRole('button', { name: 'Exportar CSV' })).toBeEnabled();
    await expect(page.getByRole('status').filter({ hasText: '10 de 10 jogos' })).toBeVisible();
    expect(await page.locator('.generation-output tbody tr').count()).toBe(10);
    const gameSelection = page.getByLabel('Selecionar jogo 1 para registrar aposta');
    const secondGameSelection = page.getByLabel('Selecionar jogo 2 para registrar aposta');
    await expect(gameSelection).not.toBeChecked();
    await expect(secondGameSelection).not.toBeChecked();
    await page.getByRole('button', { name: 'Abrir volante do jogo 1', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Jogo 01 de 10' })).toBeVisible();
    await expect(page.locator('.caixa-ticket-grid .is-picked')).toHaveCount(15);
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Anterior' })).toBeDisabled();
    await expect(page.getByRole('dialog').getByLabel('Marcado para salvar')).toBeChecked();
    await page.getByRole('dialog').getByRole('button', { name: 'Próximo' }).click();
    await expect(page.getByRole('heading', { name: 'Jogo 02 de 10' })).toBeVisible();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Anterior' })).toBeEnabled();
    await expect(page.getByRole('dialog').getByLabel('Marcado para salvar')).toBeChecked();
    await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await expect(gameSelection).toBeChecked();
    await expect(secondGameSelection).toBeChecked();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar CSV' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/lotofacil-jogos-.+\.csv/);
    const csv = readFileSync((await download.path())!, 'utf8');
    expect(csv).toContain('Classes Congeladas');
    expect(csv).toContain('Histórico Comparado');
    expect(csv).toContain('max_historical_overlap');
    expect(csv).toContain('Concurso MCH');
    expect(csv).toContain('Dezenas MCH');
    await expect(page.getByRole('columnheader', { name: 'MCH', exact: true })).toBeVisible();
    await expect(
      page.locator('.generation-output tbody tr').first().locator('.generated-mch-number')
    ).not.toHaveCount(0);
    await expect(
      page.locator('.generation-output tbody tr').first().locator('.generated-mch-contest')
    ).toBeVisible();
    await expect(page.locator('.analysis-footnote')).toContainText('Dezenas em âmbar');
    expect(csv).toContain('teste-ui');
    expect(csv.split('\r\n')).toHaveLength(11);
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(axe.violations).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    ).toBeTruthy();
    await page.screenshot({ path: `.local/qa/generation-${width}.png` });
    for (const change of ['seed', 'example']) {
      if (change === 'seed') await page.getByLabel('Semente Opcional').fill('nova-semente');
      else await page.getByRole('button', { name: 'Fibonacci e Soma', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Confira as Regras' })).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Jogos Gerados' })).toHaveCount(0);
      if (change === 'example') {
        await page
          .getByRole('combobox', { name: 'Coincidência Histórica Máxima', exact: true })
          .selectOption('13');
      }
      await page.getByRole('button', { name: 'Interpretar Texto', exact: true }).click();
      if (change === 'example') {
        await expect(page.getByText(/Coincidência histórica: no máximo/)).toContainText(
          '13 dezenas'
        );
      }
      await expect(page.getByRole('heading', { name: 'Jogos Gerados' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Confirmar Regras e Gerar' }).click();
      await expect(page.getByRole('button', { name: 'Exportar CSV' })).toBeEnabled();
    }
    await page.getByLabel('Descreva os Jogos').fill('Gere 10 jogos com magia');
    await expect(page.locator('.generation-examples button[aria-pressed="true"]')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Confira as Regras' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Jogos Gerados' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Exportar CSV' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Interpretar Texto', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Corrija Antes de Gerar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirmar Regras e Gerar' })).toBeDisabled();
    await page.getByRole('button', { name: 'Análise × Estatísticas', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Análise × Estatísticas', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await page
      .getByRole('combobox', { name: 'Coincidência Histórica Máxima', exact: true })
      .selectOption('13');
    const savedText = await page.getByLabel('Descreva os Jogos').inputValue();
    await page.getByRole('button', { name: 'Resultados', exact: true }).click();
    await page.getByRole('button', { name: 'Gerar Jogos', exact: true }).click();
    await expect(page.getByLabel('Descreva os Jogos')).toHaveValue(savedText);
    await expect(
      page.getByRole('combobox', { name: 'Coincidência Histórica Máxima', exact: true })
    ).toHaveValue('13');
    await expect(page.locator('.generation-examples button[aria-pressed="true"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Análise × Estatísticas', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Análise × Estatísticas', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await page.getByRole('button', { name: 'Gerar Jogos', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Análise × Estatísticas', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.generation-analysis-summary')).toBeVisible();
  });
