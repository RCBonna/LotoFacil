import { writeFileSync } from 'node:fs';
import { root } from './runtime.mjs';
import path from 'node:path';

const parts = Object.fromEntries(
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .formatToParts(new Date())
    .map(({ type, value }) => [type, value])
);
const version = `${parts.year}.${parts.month}.${parts.day} ${parts.hour}:${parts.minute}`;
writeFileSync(path.join(root, 'VERSION'), `${version}\n`);
console.log(`Versão: ${version}`);
