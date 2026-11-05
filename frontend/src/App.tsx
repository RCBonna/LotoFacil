import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChartNoAxesCombined,
  Check,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Database,
  FlaskConical,
  Grid2X2,
  Info,
  Layers,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Unplug,
  X,
} from 'lucide-react';
import { checkConnection, REVIEW_VERSION } from './api';
import type { Connection } from './api';
import { Results } from './Results';
import { Bets } from './Bets';
import { Analytics } from './Analytics';
import { Combinations } from './Combinations';
import { Generation } from './Generation';
import { Simulations } from './Simulations';

const validationItems = [
  'Cabeçalho e rodapé permanecem visíveis enquanto o conteúdo central rola.',
  'A versão no rodapé identifica esta entrega para auditoria.',
  'Cada alvo usa treinamento que termina antes do concurso avaliado.',
  'Estratégia e referência aleatória têm a mesma quantidade de jogos em cada alvo.',
  'O JSON registra regras, sementes, classes, jogos e acertos para conferência.',
  'Alvos ausentes, ignorados e entregas parciais têm quantidades e motivos explícitos.',
];

function useConnection() {
  const [connection, setConnection] = useState<Connection>({ state: 'checking' });
  const active = useRef<AbortController | null>(null);
  const verify = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setConnection((previous) => ({ ...previous, state: 'checking' }));
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const result = await checkConnection(controller.signal);
      if (active.current === controller)
        setConnection({ state: 'online', ...result, checkedAt: new Date() });
    } catch {
      controller.abort();
      if (active.current === controller)
        setConnection((previous) => ({ ...previous, state: 'offline', checkedAt: new Date() }));
    } finally {
      window.clearTimeout(timeout);
    }
  }, []);
  useEffect(() => {
    void verify();
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [verify]);
  return { connection, verify };
}

export function App() {
  const { connection, verify } = useConnection();
  const [page, setPage] = useState<
    'results' | 'analytics' | 'combinations' | 'generation' | 'simulations' | 'bets' | 'validation'
  >('results');
  const pageTitle =
    page === 'results'
      ? 'Resultados'
      : page === 'analytics'
        ? 'Análises'
        : page === 'combinations'
          ? 'Combinações'
          : page === 'generation'
            ? 'Gerar Jogos'
            : page === 'simulations'
              ? 'Simulações'
              : page === 'bets'
                ? 'Minhas Apostas'
                : 'Validar Esta Etapa';
  const [checked, setChecked] = useState<number[]>([]);
  const help = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const previousPage = useRef(page);
  const connected = connection.state === 'online';
  const checking = connection.state === 'checking';
  const statusLabel = checking
    ? 'Verificando serviço…'
    : connected
      ? 'Serviço conectado'
      : 'Serviço indisponível';
  useEffect(() => {
    document.title = `LotoFácil — ${pageTitle}`;
    if (previousPage.current !== page) {
      heading.current?.focus();
      document.getElementById('conteudo')?.scrollTo({ top: 0 });
    }
    previousPage.current = page;
  }, [page, pageTitle]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#conteudo">
        Ir para o conteúdo
      </a>
      <aside className="sidebar" aria-label="Área de trabalho">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <Grid2X2 size={21} />
          </div>
          <div>
            <span className="brand-name">
              LotoFácil<span className="brand-period">.</span>
            </span>
            <span className="brand-caption">Laboratório de jogos</span>
          </div>
        </div>
        <nav className="navigation" aria-label="Navegação principal">
          <p className="nav-heading">Área de Trabalho</p>
          <button
            className={`nav-item ${page === 'results' ? 'is-current' : ''}`}
            aria-current={page === 'results' ? 'page' : undefined}
            onClick={() => setPage('results')}
          >
            <Database size={18} />
            <span>Resultados</span>
            <ChevronRight className="nav-chevron" size={15} />
          </button>
          <button
            className={`nav-item ${page === 'analytics' ? 'is-current' : ''}`}
            aria-current={page === 'analytics' ? 'page' : undefined}
            onClick={() => setPage('analytics')}
          >
            <ChartNoAxesCombined size={18} />
            <span>Análises</span>
            <ChevronRight className="nav-chevron" size={15} />
          </button>
          <button
            className={`nav-item ${page === 'combinations' ? 'is-current' : ''}`}
            aria-current={page === 'combinations' ? 'page' : undefined}
            onClick={() => setPage('combinations')}
          >
            <Layers size={18} />
            <span>Combinações</span>
          </button>
          <button
            className={`nav-item ${page === 'generation' ? 'is-current' : ''}`}
            aria-current={page === 'generation' ? 'page' : undefined}
            onClick={() => setPage('generation')}
          >
            <Sparkles size={18} />
            <span>Gerar Jogos</span>
          </button>
          <button
            className={`nav-item ${page === 'simulations' ? 'is-current' : ''}`}
            aria-current={page === 'simulations' ? 'page' : undefined}
            onClick={() => setPage('simulations')}
          >
            <FlaskConical size={18} />
            <span>Simulações</span>
          </button>
          <p className="nav-heading second-heading">Acompanhamento</p>
          <button
            className={`nav-item ${page === 'bets' ? 'is-current' : ''}`}
            aria-current={page === 'bets' ? 'page' : undefined}
            onClick={() => setPage('bets')}
          >
            <ClipboardCheck size={18} />
            <span>Minhas Apostas</span>
          </button>
          <button
            className={`nav-item ${page === 'validation' ? 'is-current' : ''}`}
            aria-current={page === 'validation' ? 'page' : undefined}
            onClick={() => setPage('validation')}
          >
            <ClipboardCheck size={18} />
            <span>Validar Esta Etapa</span>
          </button>
          <button className="nav-item" onClick={() => help.current?.showModal()}>
            <BookOpen size={18} />
            <span>Como Usar</span>
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className={`service-label ${connection.state}`}>
            <span className="status-dot" aria-hidden="true" />
            {statusLabel}
          </div>
          <span className="local-label">Ambiente local · uso pessoal</span>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Área de Trabalho</span>
            <ChevronRight size={14} />
            <span>{pageTitle}</span>
          </div>
          <div className="topbar-actions">
            <span className="local-badge">
              <ShieldCheck size={14} />
              Somente neste computador
            </span>
            <button
              className="icon-button"
              aria-label="Abrir ajuda"
              onClick={() => help.current?.showModal()}
            >
              <CircleHelp size={19} />
            </button>
          </div>
        </header>
        <main id="conteudo" tabIndex={-1}>
          <div className="page-heading">
            <div>
              <h1 ref={heading} tabIndex={-1}>
                {pageTitle}
              </h1>
              <p>
                {page === 'results'
                  ? 'Histórico oficial, validado e guardado neste computador.'
                  : page === 'analytics'
                    ? 'Explore padrões e compare janelas do histórico.'
                    : page === 'combinations'
                      ? 'Investigue grupos de dezenas presentes nos mesmos concursos.'
                      : page === 'generation'
                        ? 'Descreva, confira as regras e gere jogos reproduzíveis.'
                        : page === 'simulations'
                          ? 'Compare regras com uma referência aleatória, usando apenas o passado.'
                          : page === 'bets'
                            ? 'Acompanhe seus jogos apostados e confira os acertos.'
                            : 'Confira os dados e o funcionamento desta entrega.'}
              </p>
            </div>
            <span className="phase-badge">Etapa 7 · Simulações</span>
          </div>
          <section
            className={`connection-strip ${connection.state}`}
            aria-label="Conexão com o serviço local"
          >
            <div className="connection-copy">
              {connected ? (
                <ShieldCheck size={18} />
              ) : checking ? (
                <RefreshCw size={18} />
              ) : (
                <Unplug size={18} />
              )}
              <div>
                <p role="status">{statusLabel}</p>
                <span>
                  {checking
                    ? 'Consultando o backend neste computador.'
                    : connected
                      ? `SQLite pronto · ${connection.summary?.total.toLocaleString('pt-BR') ?? 0} concursos na base local.`
                      : 'Inicie o backend da mesma versão e verifique novamente. O histórico foi preservado.'}
                </span>
              </div>
            </div>
            <button
              className="button button-secondary button-compact"
              disabled={checking}
              onClick={() => void verify()}
            >
              <RefreshCw size={14} />
              {checking ? 'Verificando…' : 'Verificar Conexão'}
            </button>
          </section>
          {page === 'results' ? (
            <Results connection={connection} onRefresh={verify} />
          ) : page === 'analytics' ? (
            <Analytics connection={connection} onResults={() => setPage('results')} />
          ) : page === 'combinations' ? (
            <Combinations connection={connection} />
          ) : page === 'generation' ? (
            <Generation connection={connection} />
          ) : page === 'bets' ? (
            <Bets connection={connection} />
          ) : page === 'simulations' ? (
            <Simulations connection={connection} />
          ) : (
            <section className="validation-panel" aria-labelledby="validation-heading">
              <div className="panel-heading">
                <div>
                  <h2 id="validation-heading">Roteiro de Validação Conjunta</h2>
                  <span>Marque apenas o que você verificou nesta entrega.</span>
                </div>
                <span className="subtle-badge">
                  {checked.length} de {validationItems.length}
                </span>
              </div>
              <div className="validation-list">
                {validationItems.map((item, index) => (
                  <label className="validation-item" key={item}>
                    <input
                      type="checkbox"
                      checked={checked.includes(index)}
                      onChange={(event) =>
                        setChecked((previous) =>
                          event.target.checked
                            ? [...previous, index]
                            : previous.filter((n) => n !== index)
                        )
                      }
                    />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
              <div className="validation-foot">
                <span>
                  <Info size={16} />
                  Marcações temporárias, válidas somente nesta sessão.
                </span>
                <button className="button button-secondary" onClick={() => setPage('results')}>
                  Voltar aos Resultados
                  <ArrowRight size={15} />
                </button>
              </div>
              <div className="validation-instructions">
                <h3>Validar a Simulação</h3>
                <p>
                  Em Simulações, avalie primeiro três concursos com poucos jogos. Confira nos
                  detalhes que o último treino é anterior a cada alvo, compare as quantidades dos
                  grupos e exporte o JSON. Repita com a mesma semente e confira os mesmos jogos e
                  acertos.
                </p>
                <p>
                  Para conferir a recuperação de falhas, execute frontend e backend separados
                  conforme o manual. A próxima etapa funcional aguarda sua validação.
                </p>
              </div>
            </section>
          )}
        </main>
        <footer className="workspace-footer">
          <span>LotoFácil · SQLite local</span>
          <span className="review-version">Versão: {REVIEW_VERSION}</span>
        </footer>
      </div>
      <dialog className="help-dialog" ref={help} aria-labelledby="help-heading">
        <div className="dialog-heading">
          <h2 id="help-heading">Como Usar o Laboratório</h2>
          <button
            className="icon-button"
            aria-label="Fechar ajuda"
            onClick={() => help.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <p>
          Busque o histórico oficial ou selecione o XLSX da Caixa. Os arquivos originais são
          preservados; o SQLite guarda o número do concurso, a data do sorteio e as 15 dezenas.
        </p>
        <ol className="help-list">
          <li>
            <Check size={17} />
            <span>Escolha a fonte e acompanhe a leitura.</span>
          </li>
          <li>
            <Check size={17} />
            <span>Confira novos, repetidos, inválidos e divergências antes de confirmar.</span>
          </li>
          <li>
            <Check size={17} />
            <span>
              Depois da carga inicial, use Atualizar Resultados para buscar somente novos concursos
              e lacunas.
            </span>
          </li>
        </ol>
        <p className="help-note">
          Em Análises, escolha a janela, confira frequências, indicadores e distribuições. As
          definições de cálculo ficam no final da tela. Nenhum indicador garante resultados futuros.
        </p>
        <button className="button button-primary" onClick={() => help.current?.close()}>
          Entendi
        </button>
      </dialog>
    </div>
  );
}
