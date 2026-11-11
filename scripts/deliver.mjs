import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { root } from './runtime.mjs';

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function runStep(title, command, args) {
  console.log(`\n==> ${title}`);
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    windowsHide: true,
    shell: process.platform === 'win32' && command.endsWith('.cmd'),
  });
  if (result.status !== 0) {
    console.error(`Falha na etapa "${title}" (código ${result.status ?? 1}).`);
    process.exit(result.status ?? 1);
  }
}

if (process.platform === 'win32') {
  console.log('\n==> Parando instância local do LotoFácil (se ativa)');
  spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      path.join(root, 'Iniciar-LotoFacil.ps1'),
      '-ProjectPath',
      root,
      '-Parar',
    ],
    { cwd: root, stdio: 'inherit', windowsHide: true }
  );
}

runStep('Carimbando versão de auditoria (VERSION)', process.execPath, [
  path.join(root, 'scripts', 'stamp-version.mjs'),
]);
runStep('Verificando tipos TypeScript (frontend)', npmCmd, ['run', 'check']);
runStep('Verificando formatação (Prettier)', npmCmd, ['run', 'format:check']);
runStep('Verificando lint do backend (cargo clippy)', process.execPath, [
  path.join(root, 'scripts', 'backend.mjs'),
  'clippy',
  '--release',
  '--all-targets',
  '--',
  '-D',
  'warnings',
]);
runStep('Compilando frontend (Vite)', npmCmd, ['run', 'build']);
runStep('Compilando backend (cargo build --release)', process.execPath, [
  path.join(root, 'scripts', 'backend.mjs'),
  'build',
  '--release',
]);

console.log('\nEntrega pronta para auditoria.');
