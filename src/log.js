// Copia tudo o que vai para o terminal em logs/servidor.log, para diagnosticar problemas depois.
import fs from 'node:fs';
import path from 'node:path';
import { format } from 'node:util';
import { ROOT } from './config.js';

export const LOG_DIR = path.join(ROOT, 'logs');
export const LOG_FILE = path.join(LOG_DIR, 'servidor.log');

export function iniciarLog() {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    if (fs.existsSync(LOG_FILE)) fs.renameSync(LOG_FILE, path.join(LOG_DIR, 'servidor-anterior.log'));
  } catch {
    return; // sem permissão de escrita: segue só com o terminal
  }
  for (const nivel of ['log', 'warn', 'error']) {
    const original = console[nivel].bind(console);
    console[nivel] = (...args) => {
      original(...args);
      try {
        // Síncrono de propósito: as últimas linhas antes de um erro fatal precisam chegar ao arquivo.
        fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${format(...args)}\n`);
      } catch {
        // disco cheio ou arquivo bloqueado: não derruba o servidor por causa do log
      }
    };
  }
}
