import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { root } from './runtime.mjs';

const includeIsolated = process.argv.includes('--all') || process.argv.includes('--isolated');
const port = process.env.LOTOFACIL_PORT || '4780';
const baseUrl = process.env.LOTOFACIL_BASE_URL || `http://127.0.0.1:${port}`;
const apiUrl = process.env.LOTOFACIL_API_URL || `${baseUrl}/api`;
const pythonCmd = process.env.PYTHON || 'python';

const onlineScripts = [
  'tests/reference_analytics.py',
  'tests/reference_repetition.py',
  'tests/reference_combinations.py',
  'tests/reference_generation.py',
  'tests/reference_historical_overlap.py',
];

const isolatedScripts = [
  'tests/reference_dates.py',
  'tests/reference_simulations.py',
  'tests/reference_bets.py',
];

function runPython(script, extraEnv = {}) {
  console.log(`\n==> Executando ${script}`);
  const result = spawnSync(pythonCmd, [path.join(root, script)], {
    cwd: root,
    stdio: 'inherit',
    windowsHide: true,
    env: {
      ...process.env,
      LOTOFACIL_PORT: port,
      LOTOFACIL_BASE_URL: baseUrl,
      LOTOFACIL_API_URL: apiUrl,
      ...extraEnv,
    },
  });
  if (result.status !== 0) {
    console.error(`Falha em ${script} (código ${result.status ?? 1}).`);
    process.exit(result.status ?? 1);
  }
}

for (const script of onlineScripts) {
  runPython(script);
}

if (includeIsolated) {
  const isolatedPort = process.env.LOTOFACIL_ISOLATED_PORT || '4781';
  const isolatedBase = `http://127.0.0.1:${isolatedPort}`;
  for (const script of isolatedScripts) {
    runPython(script, {
      LOTOFACIL_PORT: isolatedPort,
      LOTOFACIL_BASE_URL: isolatedBase,
      LOTOFACIL_API_URL: `${isolatedBase}/api`,
    });
  }
}

console.log('\nTodos os oráculos de referência selecionados passaram com sucesso.');
