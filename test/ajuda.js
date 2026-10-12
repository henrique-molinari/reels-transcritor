// Utilitários dos testes: sobe o servidor real como processo filho e lê eventos SSE.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { ROOT } from '../src/config.js';

// Portas espaçadas de 15 em 15: cada servidor procura instâncias abertas em PORT..PORT+10.
const slotInicial = Math.floor(Math.random() * 40);
let servidores = 0;

export async function iniciarServidor(env = {}) {
  const porta = 3300 + ((slotInicial + servidores++) % 40) * 15;
  const proc = spawn(process.execPath, [path.join(ROOT, 'src', 'server.js')], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(porta), ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`servidor não subiu:\n${log}`)), 30_000);
    const ler = (d) => {
      log += d;
      const m = /rodando em: (http:\/\/127\.0\.0\.1:\d+)/.exec(log);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    };
    proc.stdout.on('data', ler);
    proc.stderr.on('data', ler);
    proc.on('exit', (c) => reject(new Error(`servidor saiu (${c}):\n${log}`)));
  });
  return {
    url,
    log: () => log,
    parar: () => new Promise((r) => (proc.exitCode !== null ? r() : (proc.once('exit', r), proc.kill()))),
  };
}

/** Lê o stream SSE de um job até o evento final. Retorna { progresso: [], resultado?, erro? }. */
export async function lerEventos(url, jobId, timeoutMs = 600_000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const resp = await fetch(`${url}/api/jobs/${jobId}/events`, { signal: ctrl.signal });
  const saida = { progresso: [] };
  let buffer = '';
  const decoder = new TextDecoder();
  try {
    for await (const pedaco of resp.body) {
      buffer += decoder.decode(pedaco, { stream: true });
      let fim;
      while ((fim = buffer.indexOf('\n\n')) !== -1) {
        const bloco = buffer.slice(0, fim);
        buffer = buffer.slice(fim + 2);
        const tipo = /^event: (.+)$/m.exec(bloco)?.[1];
        const dados = /^data: (.+)$/m.exec(bloco)?.[1];
        if (!tipo || !dados) continue;
        const obj = JSON.parse(dados);
        if (tipo === 'progresso') saida.progresso.push(obj);
        else saida[tipo] = obj;
      }
      if (saida.resultado || saida.erro) break;
    }
  } finally {
    clearTimeout(timer);
    ctrl.abort();
  }
  return saida;
}

export function semAcento(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
