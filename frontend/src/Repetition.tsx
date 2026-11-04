import type { Analysis } from './api';
const decimal = (n: number) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let value = 1;
  for (let i = 0; i < Math.min(k, n - k); i++) value = (value * (n - i)) / (i + 1);
  return value;
}
const theoretical = (k: number) => (100 * choose(15, k) * choose(10, 15 - k)) / choose(25, 15);
export function Repetition({ analysis }: { analysis: Analysis }) {
  const selected = analysis.selected.metrics.find((m) => m.key === 'repeated');
  const historical = analysis.historical.metrics.find((m) => m.key === 'repeated');
  const nine = historical?.distribution.find((b) => b.value === 9);
  const available = selected?.samples ?? 0;
  const general = historical?.samples ?? 0;
  return (
    <section className="analysis-section repetition-section" aria-labelledby="repetition-heading">
      <div className="analysis-section-heading">
        <div>
          <h2 id="repetition-heading">Repetição entre Concursos Consecutivos</h2>
          <p>Quantas dezenas de cada concurso também estavam no concurso imediatamente anterior.</p>
        </div>
      </div>
      <div className="repetition-summary">
        <p>
          Exatamente <strong>9 dezenas repetidas</strong>:{' '}
          {general
            ? `${decimal(nine?.percentage ?? 0)}% no histórico (${(nine?.count ?? 0).toLocaleString('pt-BR')} pares de concursos)`
            : 'sem pares de concursos disponíveis'}
          . Referência uniforme: {decimal(theoretical(9))}%.
        </p>
        <p>
          Amostras válidas: {available.toLocaleString('pt-BR')} pares na janela e{' '}
          {general.toLocaleString('pt-BR')} no histórico. Cada par é contado uma única vez.
        </p>
      </div>
      <div
        className="analysis-table-wrap"
        tabIndex={0}
        role="region"
        aria-label="Distribuição de repetição entre concursos"
      >
        <table className="analysis-table">
          <thead>
            <tr>
              <th scope="col">Dezenas Repetidas</th>
              <th scope="col">Ocorrências na Janela</th>
              <th scope="col">Janela (%)</th>
              <th scope="col">Histórico (%)</th>
              <th scope="col">Referência Uniforme (%)</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 11 }, (_, i) => i + 5).map((k) => {
              const current = selected?.distribution.find((b) => b.value === k);
              const all = historical?.distribution.find((b) => b.value === k);
              return (
                <tr key={k}>
                  <th scope="row">{k}</th>
                  <td>{current?.count ?? 0}</td>
                  <td>{available ? decimal(current?.percentage ?? 0) : '—'}</td>
                  <td>{general ? decimal(all?.percentage ?? 0) : '—'}</td>
                  <td>{theoretical(k) < 0.01 ? '<0,01' : decimal(theoretical(k))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="analysis-footnote">
        Comparação por número do concurso: 1→2, 2→3, 3→4 e assim por diante. O anterior pode estar
        fora da janela selecionada; sem ele, o par não entra na amostra. Entre dois sorteios de 15
        dezenas dentre 25, a interseção possível vai de 5 a 15. Referência: C(15,k) × C(10,15−k) /
        C(25,15), sob sorteios independentes e uniformes. A média teórica é 9; frequência histórica
        não garante a próxima repetição.
      </p>
    </section>
  );
}
