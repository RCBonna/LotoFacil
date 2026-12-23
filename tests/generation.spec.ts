import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
for (const width of [390, 768, 1440])
  test(`geração, revisão e CSV em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('http://127.0.0.1:4780/');
    await page.getByRole('button', { name: 'Gerar Jogos', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: /Coincidência Histórica Máxima \(MCH\)/ })
    ).toBeVisible();
    await expect(page.locator('.mch-card')).toHaveCount(3);
    await expect(page.locator('.mch-card.is-max')).toHaveCount(1);
    await expect(page.locator('.mch-card.is-max')).toContainText('Maior %');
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
    const batch1Games = await page
      .locator('.generation-output tbody tr .generated-ticket')
      .allInnerTexts();
    const nextBatchBtn = page.getByRole('button', { name: 'Outro Lote', exact: true });
    await expect(nextBatchBtn).toBeEnabled();
    await nextBatchBtn.click();
    await expect(
      page.getByRole('status').filter({ hasText: /Lote 2 .*10 de 10 jogos/ })
    ).toBeVisible();
    const batch2Games = await page
      .locator('.generation-output tbody tr .generated-ticket')
      .allInnerTexts();
    expect(batch2Games).toHaveLength(10);
    const batch1Set = new Set(batch1Games.map((t) => t.replace(/^\d+\.\s*/, '').trim()));
    const overlapCount = batch2Games.filter((t) =>
      batch1Set.has(t.replace(/^\d+\.\s*/, '').trim())
    ).length;
    expect(overlapCount).toBe(0);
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
      else await page.getByRole('button', { name: 'Pares e Histórico', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Confira as Regras' })).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Jogos Gerados' })).toHaveCount(0);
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
    await page
      .getByLabel('Descreva os Jogos')
      .fill('Gere 4 jogos; 7 pares; no máximo 12 dezenas em comum com minhas apostas');
    await page.getByRole('button', { name: 'Interpretar Texto', exact: true }).click();
    await expect(page.getByText(/Histórico pessoal: no máximo/)).toContainText('12 dezenas');
    await page.getByRole('button', { name: 'Confirmar Regras e Gerar' }).click();
    await expect(page.getByRole('status').filter({ hasText: '4 de 4 jogos' })).toBeVisible();
    await page.getByRole('button', { name: 'Análise × Estatísticas', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Análise × Estatísticas', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    const savedText = await page.getByLabel('Descreva os Jogos').inputValue();
    await page.getByRole('button', { name: 'Resultados', exact: true }).click();
    await page.getByRole('button', { name: 'Gerar Jogos', exact: true }).click();
    await expect(page.getByLabel('Descreva os Jogos')).toHaveValue(savedText);
    await page.reload();
    await page.getByRole('button', { name: 'Gerar Jogos', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Análise × Estatísticas', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.generation-analysis-summary')).toBeVisible();
  });

for (const width of [390, 1440])
  test(`resumo proporcional no fechamento em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('http://127.0.0.1:4780/');
    await page.getByRole('button', { name: 'Gerar Jogos', exact: true }).click();
    const wheelDetails = page.locator('details.generation-wheel');
    await wheelDetails.locator('summary').click();
    const profile = wheelDetails.locator('.wheel-profile');
    await expect(profile).toBeVisible();
    await expect(profile.locator('tbody tr')).toHaveCount(9);
    await expect(profile).toContainText('Pares');
    await expect(profile).toContainText('Ímpares');
    await expect(profile).toContainText('Miolo');
    await expect(profile).toContainText('Moldura');
    await expect(profile).not.toContainText('Moldura (Janela)');
    await expect(profile).toContainText('Primos');
    await expect(profile).toContainText('Fibonacci');
    await expect(profile).toContainText('Quentes');
    await expect(profile).toContainText('Neutras');
    await expect(profile).toContainText('Frias');

    for (const num of ['01', '02', '07', '13']) {
      await wheelDetails
        .locator('.wheel-grid')
        .getByRole('button', { name: num, exact: true })
        .click();
    }
    await expect(profile.getByRole('columnheader', { name: /Seu Jogo \(4 dez\)/ })).toBeVisible();
    await expect(
      profile.getByRole('columnheader', { name: /Ref\. Análise \(4 dez\)/ })
    ).toBeVisible();
    await expect(
      profile.getByRole('button', { name: 'Pares: dezena 02', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');

    await wheelDetails
      .locator('.wheel-wizard')
      .getByRole('button', { name: '18', exact: true })
      .click();
    await expect(wheelDetails.locator('.wheel-cell.is-selected')).toHaveCount(18);
    await expect(profile.getByRole('columnheader', { name: /Seu Jogo \(18 dez\)/ })).toBeVisible();
    await expect(
      profile.getByRole('columnheader', { name: /Ref\. Análise \(18 dez\)/ })
    ).toBeVisible();
    await wheelDetails.getByRole('button', { name: 'Gerar Fechamento (18 dezenas)' }).click();
    const outcomes = wheelDetails.locator('details.wheel-outcomes');
    await expect(outcomes).toBeVisible();
    await expect(outcomes).not.toHaveAttribute('open', '');
    await outcomes.locator('summary').click();
    await expect(outcomes).toHaveAttribute('open', '');
    await expect(outcomes).toContainText('11 acertos');
    await expect(outcomes).toContainText('15 acertos');
    const wheelTable = wheelDetails.locator('.wheel-games-table');
    await expect(wheelTable.getByRole('columnheader', { name: 'MCH', exact: true })).toBeVisible();
    await expect(
      wheelTable.getByRole('columnheader', { name: 'Hist. Pessoal', exact: true })
    ).toBeVisible();
    await expect(
      wheelTable.getByRole('columnheader', { name: 'Pares', exact: true })
    ).toBeVisible();
    await expect(
      wheelTable.getByRole('columnheader', { name: 'Rep/Ref', exact: true })
    ).toBeVisible();
    await expect(
      wheelTable.locator('tbody tr').first().locator('.generated-mch-number')
    ).not.toHaveCount(0);
    await expect(wheelDetails.locator('.wheel-output .analysis-footnote')).toContainText(
      'Dezenas em âmbar'
    );
    await wheelDetails
      .getByRole('button', { name: 'Abrir volante do jogo 1 do fechamento', exact: true })
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Jogo 01 de 30' })).toBeVisible();
    await expect(page.locator('.caixa-ticket-grid .is-picked')).toHaveCount(15);
    await page.getByRole('dialog').getByRole('button', { name: 'Próximo' }).click();
    await expect(page.getByRole('heading', { name: 'Jogo 02 de 30' })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
    await expect(
      wheelDetails.getByLabel('Selecionar jogo 1 do fechamento para registrar aposta')
    ).toBeChecked();
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(axe.violations).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    ).toBeTruthy();
    await wheelDetails.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `.local/qa/wheel-profile-${width}.png` });
  });
