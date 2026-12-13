import { LotterySlip } from './LotterySlip';
const all = Array.from({ length: 25 }, (_, i) => i + 1);
function members(key: string): number[] | null {
  switch (key) {
    case 'evens':
      return all.filter((n) => n % 2 === 0);
    case 'odds':
      return all.filter((n) => n % 2 === 1);
    case 'primes':
      return [2, 3, 5, 7, 11, 13, 17, 19, 23];
    case 'frame':
      return all.filter((n) => n <= 5 || n >= 21 || n % 5 === 0 || n % 5 === 1);
    case 'core':
      return all.filter((n) => n > 5 && n < 21 && n % 5 !== 0 && n % 5 !== 1);
    case 'fibonacci':
      return [1, 2, 3, 5, 8, 13, 21];
    case 'multiples3':
      return all.filter((n) => n % 3 === 0);
    case 'quad-0':
      return [1, 2, 6, 7];
    case 'quad-1':
      return [4, 5, 9, 10];
    case 'quad-2':
      return [16, 17, 21, 22];
    case 'quad-3':
      return [19, 20, 24, 25];
    case 'diag-0':
      return [1, 7, 13, 19, 25];
    case 'diag-1':
      return [5, 9, 13, 17, 21];
    default: {
      const rowMatch = /^rows-(\d)$/.exec(key);
      if (rowMatch) {
        const row = Number(rowMatch[1]);
        return all.filter((n) => Math.floor((n - 1) / 5) === row);
      }
      const colMatch = /^columns-(\d)$/.exec(key);
      if (colMatch) {
        const col = Number(colMatch[1]);
        return all.filter((n) => (n - 1) % 5 === col);
      }
      const endMatch = /^end-(\d)$/.exec(key);
      if (endMatch) {
        const end = Number(endMatch[1]);
        return all.filter((n) => n % 10 === end);
      }
      return null;
    }
  }
}
const explanations: Record<string, string> = {
  sum: 'A soma usa as 15 dezenas de cada concurso; não define um grupo fixo.',
  amplitude:
    'A amplitude (maior menos menor dezena) depende de cada concurso; não define um grupo fixo.',
  max_gap:
    'O maior salto entre dezenas consecutivas depende de cada concurso; não define um grupo fixo.',
  longest_run: 'A maior sequência depende das dezenas de cada concurso; não define um grupo fixo.',
  consecutive_pairs:
    'Os pares consecutivos variam conforme as dezenas sorteadas; não definem um grupo fixo.',
  repeated:
    'As repetidas dependem da comparação entre dois concursos consecutivos; não definem um grupo fixo.',
};
export function IndicatorBoard({
  id,
  title,
  metricKey,
  label,
  note,
}: {
  id: string;
  title: string;
  metricKey: string;
  label: string;
  note?: string;
}) {
  const numbers = members(metricKey);
  const digits = (values: number[]) => values.map((n) => String(n).padStart(2, '0')).join(', ');
  return (
    <aside className="indicator-board" id={id} aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{title}</h2>
      <p className="indicator-board-selection" aria-live="polite">
        <strong>{label}</strong>
        {numbers ? ` · ${numbers.length} dezenas no conjunto` : ' · sem conjunto fixo'}
      </p>
      <LotterySlip>
        <div
          className="lottery-board indicator-number-grid"
          role="img"
          aria-label={
            numbers
              ? `Composição de ${label}: ${digits(numbers)}. ${numbers.length} dezenas do universo de 1 a 25; não representa um sorteio.`
              : `Composição de ${label}: sem conjunto fixo. Nenhuma dezena marcada.`
          }
        >
          {all.map((n) => (
            <span key={n} className={numbers?.includes(n) ? 'is-indicator-number' : undefined}>
              {String(n).padStart(2, '0')}
            </span>
          ))}
        </div>
      </LotterySlip>
      <p className="indicator-board-note">
        {numbers
          ? (note ??
            'Dezenas que pertencem ao indicador no volante completo. Esta composição não representa a média, uma faixa da distribuição ou um jogo sorteado.')
          : (explanations[metricKey] ?? 'Este indicador não possui um conjunto fixo de dezenas.')}
      </p>
      {!numbers && (
        <p className="indicator-board-note">
          Para ver as dezenas de um concurso específico, selecione-o em Resultados.
        </p>
      )}
    </aside>
  );
}
