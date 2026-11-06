import { useEffect, useState } from 'react';
import { request } from './api';
import type { Connection } from './api';
interface NextContest {
  contest: number;
  draw_date: string;
  latest_contest: number;
  source: string;
}
interface Bet {
  id: string;
  contest: number;
  draw_date: string;
  created_at: string;
  numbers: number[];
  hits: number | null;
  matched: number[];
  missed: number[];
  actual_date: string | null;
  checked_at: string | null;
}
const date = (value: string) => value.split('-').reverse().join('/');
const timestamp = (value: string) =>
  new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
export function RegisterBets({ games, online }: { games: number[][]; online: boolean }) {
  const [target, setTarget] = useState<NextContest | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const selection = games.map((g) => g.join('-')).join('|');
  useEffect(() => {
    setConfirmed(false);
    setMessage('');
  }, [selection]);
  async function consult() {
    setBusy(true);
    setError('');
    setTarget(null);
    setConfirmed(false);
    setMessage('');
    try {
      setTarget(await request<NextContest>('/bets/next'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao consultar a Caixa.');
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!target || !confirmed || !games.length) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await request<{ added: number; duplicates: number }>('/bets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contest: target.contest,
          draw_date: target.draw_date,
          games,
          confirmed,
        }),
      });
      setMessage(
        `${result.added} apostas registradas; ${result.duplicates} já estavam salvas. Consulte Minhas Apostas.`
      );
      setConfirmed(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao registrar apostas.');
      setTarget(null);
      setConfirmed(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="generation-body bet-registration" aria-labelledby="register-bets-heading">
      <h3 id="register-bets-heading">Registrar Apostas Realizadas</h3>
      <p>
        Selecione na tabela somente os jogos que você apostou.{' '}
        {games.length.toLocaleString('pt-BR')} selecionados.
      </p>
      <button
        className="button button-secondary"
        disabled={!online || busy}
        onClick={() => void consult()}
      >
        {busy ? 'Processando…' : 'Consultar Próximo Concurso na Caixa'}
      </button>
      {target && (
        <>
          <p className="bet-target">
            Próximo concurso: <strong>{target.contest}</strong> · Data prevista do sorteio:{' '}
            <strong>{date(target.draw_date)}</strong>.
          </p>
          <p>
            Informado pela{' '}
            <a href={target.source} target="_blank" rel="noreferrer">
              Caixa
            </a>
            , após o concurso {target.latest_contest}. A data será conferida novamente ao salvar.
          </p>
          <label className="bet-confirmation">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy || !games.length}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            Confirmo que já apostei os jogos selecionados para o concurso {target.contest}.
          </label>
          <button
            className="button button-primary"
            disabled={!online || busy || !confirmed || !games.length}
            onClick={() => void save()}
          >
            Salvar Apostas no SQLite
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
      {error && (
        <p className="generation-error" role="alert">
          {error}
        </p>
      )}
      <p>
        Registro pessoal neste computador. Esta ação não realiza nem comprova uma aposta na Caixa.
      </p>
    </section>
  );
}
export function Bets({ connection }: { connection: Connection }) {
  const online = connection.state === 'online';
  const [page, setPage] = useState(0);
  const [contest, setContest] = useState('');
  const [filter, setFilter] = useState('');
  const [dateInput, setDateInput] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [dates, setDates] = useState<string[]>([]);
  const [epoch, setEpoch] = useState(0);
  const [data, setData] = useState<{ total: number; rows: Bet[] } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError('');
    if (online)
      void request<{ total: number; rows: Bet[]; dates: string[] }>(
        `/bets?page=${page}${filter ? `&contest=${filter}` : ''}${dateFilter ? `&draw_date=${dateFilter}` : ''}`,
        { signal: controller.signal }
      )
        .then((result) => {
          if (!controller.signal.aborted) {
            setData(result);
            setDates(result.dates);
          }
        })
        .catch((e) => {
          if (!controller.signal.aborted)
            setError(e instanceof Error ? e.message : 'Falha ao consultar apostas.');
        });
    return () => controller.abort();
  }, [online, page, filter, dateFilter, epoch, connection.summary?.revision]);
  const last = Math.max(0, Math.ceil((data?.total ?? 0) / 30) - 1);
  return (
    <div className="bets-page">
      <p className="analysis-context">
        Jogos que você confirmou como apostados, guardados no SQLite. Ao confirmar uma importação de
        resultados, os jogos pendentes desse concurso são conferidos automaticamente.
      </p>
      <form
        className="analysis-filters"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(0);
          setFilter(contest);
          setDateFilter(dateInput);
          setEpoch((n) => n + 1);
        }}
      >
        <label className="filter-field">
          Concurso da Aposta
          <input
            type="number"
            min="1"
            max="1000000"
            value={contest}
            onChange={(e) => setContest(e.target.value)}
            placeholder="Todos"
          />
        </label>
        <label className="filter-field">
          Data Prevista
          <select
            value={dateInput}
            disabled={!online}
            onChange={(e) => setDateInput(e.target.value)}
          >
            <option value="">Todas as Datas</option>
            {dates.map((value) => (
              <option key={value} value={value}>
                {date(value)}
              </option>
            ))}
          </select>
        </label>
        <button className="button button-secondary" disabled={!online}>
          Buscar Apostas
        </button>
      </form>
      {error && (
        <p role="alert" className="generation-error">
          {error}
        </p>
      )}
      {!online ? (
        <p role="status">Conecte o serviço para consultar as apostas.</p>
      ) : !data && !error ? (
        <p role="status">Consultando apostas…</p>
      ) : null}
      {data && (
        <section className="analysis-section" aria-labelledby="bets-heading">
          <div className="analysis-section-heading">
            <h2 id="bets-heading">Apostas Registradas</h2>
            <span>{data.total.toLocaleString('pt-BR')} jogos</span>
          </div>
          {!data.total ? (
            <p className="generation-body">
              Nenhuma aposta registrada{filter || dateFilter ? ' para os filtros selecionados' : ''}
              . Gere os jogos, selecione os que apostou e confirme o registro em Gerar Jogos.
            </p>
          ) : (
            <>
              <div
                className="combo-table"
                role="region"
                aria-label="Apostas e acertos, tabela com rolagem horizontal"
                tabIndex={0}
              >
                <table>
                  <thead>
                    <tr>
                      <th>Dezenas Jogadas</th>
                      <th>Concurso</th>
                      <th>Data Prevista</th>
                      <th>Data do Sorteio</th>
                      <th>Acertos</th>
                      <th>Registrada em</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((b) => (
                      <tr key={b.id}>
                        <td>
                          <div className="bet-numbers">
                            {b.numbers.map((n) => (
                              <span
                                key={n}
                                className={b.matched.includes(n) ? 'is-hit' : ''}
                                aria-label={
                                  b.hits === null
                                    ? undefined
                                    : `${String(n).padStart(2, '0')}: ${b.matched.includes(n) ? 'acertada' : 'não sorteada'}`
                                }
                              >
                                {String(n).padStart(2, '0')}
                              </span>
                            ))}
                          </div>
                          {b.hits !== null && (
                            <div className="bet-missed">
                              <small>Sorteadas que faltaram:</small>
                              {b.missed.length ? (
                                <div
                                  className="bet-numbers"
                                  aria-label="Dezenas sorteadas que não foram apostadas"
                                >
                                  {b.missed.map((n) => (
                                    <span key={n}>{String(n).padStart(2, '0')}</span>
                                  ))}
                                </div>
                              ) : (
                                <small>Nenhuma — todas as 15 foram acertadas.</small>
                              )}
                            </div>
                          )}
                        </td>
                        <td>{b.contest}</td>
                        <td>{date(b.draw_date)}</td>
                        <td>{b.actual_date ? date(b.actual_date) : '—'}</td>
                        <td>{b.hits === null ? 'Aguardando Resultado' : `${b.hits} acertos`}</td>
                        <td>{timestamp(b.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="generation-body">
                Dezenas acertadas têm fundo azul. A linha abaixo mostra as sorteadas que ficaram
                fora do jogo. Datas de registro no horário de Brasília. A conferência conta
                coincidências, sem calcular prêmios.
              </p>
              <div className="combo-pagination">
                <button
                  className="button button-secondary"
                  disabled={page === 0}
                  onClick={() => setPage(0)}
                >
                  Início
                </button>
                <button
                  className="button button-secondary"
                  disabled={page === 0}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Anterior
                </button>
                <span>
                  Página {page + 1} de {last + 1}
                </span>
                <button
                  className="button button-secondary"
                  disabled={page >= last}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próxima
                </button>
                <button
                  className="button button-secondary"
                  disabled={page >= last}
                  onClick={() => setPage(last)}
                >
                  Fim
                </button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
