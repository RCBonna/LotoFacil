import { cargo, launch, terminate } from './runtime.mjs';

const [command = 'run', ...flags] = process.argv.slice(2);
const child = launch(cargo, [command, '--manifest-path', 'backend/Cargo.toml', ...flags]);
child.on('error', (error) => {
  console.error(`Não foi possível executar Rust: ${error.message}. Consulte Docs/INSTALACAO.md.`);
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => terminate(child));
