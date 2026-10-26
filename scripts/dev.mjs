import { createRequire } from 'node:module';
import path from 'node:path';
import { cargo, launch, root, terminate } from './runtime.mjs';

const require = createRequire(import.meta.url);
const vite = path.join(path.dirname(require.resolve('vite/package.json')), 'bin/vite.js');
const children = [
  launch(cargo, ['run', '--manifest-path', 'backend/Cargo.toml', '--release']),
  launch(process.execPath, [vite], path.join(root, 'frontend')),
];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) terminate(child);
}
for (const child of children) {
  child.on('error', (error) => {
    console.error(`Falha ao iniciar: ${error.message}. Consulte Docs/INSTALACAO.md.`);
    stop(1);
  });
  child.on('exit', (code) => {
    if (!stopping) stop(code ?? 1);
  });
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop());
