// Fila de jobs (um por vez) e distribuição dos eventos via SSE.
import { randomUUID } from 'node:crypto';

const RETENCAO_MS = 30 * 60_000;
const jobs = new Map();
const fila = [];
let rodando = null;

function enviar(res, evento) {
  res.write(`event: ${evento.tipo}\ndata: ${JSON.stringify(evento.dados)}\n\n`);
}

function emitir(job, tipo, dados) {
  const evento = { tipo, dados };
  // Guarda só o último progresso + eventos finais, para quem conectar depois.
  job.historico = job.historico.filter((e) => e.tipo !== 'progresso');
  job.historico.push(evento);
  for (const res of job.clientes) enviar(res, evento);
  if (tipo === 'resultado' || tipo === 'erro') {
    job.finalizado = true;
    for (const res of job.clientes) res.end();
    job.clientes.clear();
    setTimeout(() => jobs.delete(job.id), RETENCAO_MS).unref();
  }
}

function avisarPosicoes() {
  fila.forEach((job, i) =>
    emitir(job, 'progresso', { etapa: 'fila', mensagem: `Na fila (posição ${i + 1}). Aguardando o vídeo anterior terminar...`, percentual: 0 }),
  );
}

async function proximo() {
  if (rodando || !fila.length) return;
  rodando = fila.shift();
  avisarPosicoes();
  const job = rodando;
  try {
    const resultado = await job.executar((dados) => emitir(job, 'progresso', dados));
    emitir(job, 'resultado', resultado);
  } catch (e) {
    if (!e.amigavel) console.error(`[job ${job.id}] erro inesperado:`, e.detalhe || e);
    emitir(job, 'erro', {
      mensagem: e.amigavel ? e.message : 'Ocorreu um erro inesperado ao processar o vídeo. Tente de novo; se persistir, reinicie o programa e veja o terminal.',
    });
  } finally {
    rodando = null;
    proximo();
  }
}

/** Enfileira `executar(aoProgredir)` → Promise<{texto, palavras}>. Retorna o id. */
export function criarJob(executar) {
  const job = { id: randomUUID(), executar, historico: [], clientes: new Set(), finalizado: false };
  jobs.set(job.id, job);
  fila.push(job);
  if (rodando) avisarPosicoes();
  queueMicrotask(proximo);
  return job.id;
}

/** Conecta uma resposta HTTP ao stream SSE do job. Retorna false se o job não existir. */
export function conectarSse(id, req, res) {
  const job = jobs.get(id);
  if (!job) return false;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n');
  for (const e of job.historico) enviar(res, e);
  if (job.finalizado) return res.end(), true;
  job.clientes.add(res);
  const ping = setInterval(() => res.write(': ping\n\n'), 15_000);
  req.on('close', () => {
    clearInterval(ping);
    job.clientes.delete(res);
  });
  return true;
}

export function tamanhoDaFila() {
  return fila.length + (rodando ? 1 : 0);
}
