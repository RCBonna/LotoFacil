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
  ExternalLink,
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

type PageKey =
  'results' | 'analytics' | 'combinations' | 'generation' | 'simulations' | 'bets' | 'validation';

const VALID_PAGES: readonly PageKey[] = [
  'results',
  'analytics',
  'combinations',
  'generation',
  'simulations',
  'bets',
  'validation',
];

function pageFromLocation(): PageKey {
  const value = new URLSearchParams(window.location.search).get('page');
  return VALID_PAGES.includes(value as PageKey) ? (value as PageKey) : 'results';
}

function pageHref(target: PageKey): string {
  return `?page=${target}`;
}

export function App() {
  const { connection, verify } = useConnection();
  const [page, setPage] = useState<PageKey>(() => pageFromLocation());
  const navigate = useCallback((target: PageKey) => {
    setPage(target);
    const nextSearch = pageHref(target);
    if (window.location.search !== nextSearch) {
      window.history.pushState({ page: target }, '', `${window.location.pathname}${nextSearch}`);
    }
  }, []);
  useEffect(() => {
    const onPopState = () => setPage(pageFromLocation());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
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
          {(
            [
              { key: 'results', label: 'Resultados', icon: Database },
              { key: 'analytics', label: 'Análises', icon: ChartNoAxesCombined },
              { key: 'combinations', label: 'Combinações', icon: Layers },
              { key: 'generation', label: 'Gerar Jogos', icon: Sparkles },
              { key: 'simulations', label: 'Simulações', icon: FlaskConical },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <div key={key} className={`nav-row ${page === key ? 'is-current' : ''}`}>
              <button
                type="button"
                className={`nav-item ${page === key ? 'is-current' : ''}`}
                aria-current={page === key ? 'page' : undefined}
                onClick={() => navigate(key)}
              >
                <Icon size={18} />
                <span>{label}</span>
              </button>
              <a
                className="nav-new-tab"
                href={pageHref(key)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir ${label} em nova aba`}
                title={`Abrir ${label} em nova aba`}
              >
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </div>
          ))}
          <p className="nav-heading second-heading">Acompanhamento</p>
          {(
            [
              { key: 'bets', label: 'Minhas Apostas', icon: ClipboardCheck },
              { key: 'validation', label: 'Validar Esta Etapa', icon: ClipboardCheck },
            ] as const
          ).map(({ key, label, icon: Icon }) => (
            <div key={key} className={`nav-row ${page === key ? 'is-current' : ''}`}>
              <button
                type="button"
                className={`nav-item ${page === key ? 'is-current' : ''}`}
                aria-current={page === key ? 'page' : undefined}
                onClick={() => navigate(key)}
              >
                <Icon size={18} />
                <span>{label}</span>
              </button>
              <a
                className="nav-new-tab"
                href={pageHref(key)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir ${label} em nova aba`}
                title={`Abrir ${label} em nova aba`}
              >
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            </div>
          ))}
          <button type="button" className="nav-item" onClick={() => help.current?.showModal()}>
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
            <Analytics connection={connection} onResults={() => navigate('results')} />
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
