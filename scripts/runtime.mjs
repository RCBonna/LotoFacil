import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const cargo = existsSync(
  path.join(homedir(), '.cargo', 'bin', process.platform === 'win32' ? 'cargo.exe' : 'cargo')
)
  ? path.join(homedir(), '.cargo', 'bin', process.platform === 'win32' ? 'cargo.exe' : 'cargo')
  : 'cargo';

export function launch(command, args, cwd = root) {
  const buildRoot = process.env.LOCALAPPDATA || path.join(homedir(), '.cache');
  return spawn(command, args, {
    cwd,
    stdio: 'inherit',
    windowsHide: true,
    env: {
      ...process.env,
      CARGO_TARGET_DIR:
        process.env.CARGO_TARGET_DIR || path.join(buildRoot, 'LotoFacil', 'build', 'target'),
    },
  });
}

export function terminate(child) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  if (process.platform === 'win32') {
    // cargo inicia o executável filho; encerrar a árvore evita deixar o servidor órfão.
    spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], {
      windowsHide: true,
      stdio: 'ignore',
    });
  } else {
    child.kill('SIGTERM');
  }
}
