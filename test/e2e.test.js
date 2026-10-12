// Ponta a ponta pelo caminho de upload: vídeo sintético com voz pt-BR + texto acentuado na tela.
// Usa os modelos reais; é pulado se o modelo padrão ainda não foi baixado (rode o programa uma vez antes).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { iniciarServidor, lerEventos, semAcento } from './ajuda.js';
import { MODELS_DIR, TMP_DIR } from '../src/config.js';
import { MODELOS, QUALIDADE_PADRAO } from '../src/whisper.js';
import { arquivosOnnx } from '../src/modelo-download.js';
import { gerarVideoTeste, gerarFrame, gerarVideo } from '../scripts/midia-teste.js';

const padrao = MODELOS[QUALIDADE_PADRAO];
const modeloBaixado = arquivosOnnx(padrao.dtype).every((a) => fs.existsSync(path.join(MODELS_DIR, padrao.id, a)));
const pular = modeloBaixado ? false : `modelo ${padrao.id} ainda não baixado (inicie o programa uma vez)`;

let srv;
let pasta;
before(async () => {
  if (pular) return;
  pasta = await fsp.mkdtemp(path.join(os.tmpdir(), 'reels-e2e-'));
  srv = await iniciarServidor();
});
after(async () => {
  await srv?.parar();
  if (pasta) await fsp.rm(pasta, { recursive: true, force: true });
});

async function enviar(arquivo, campos) {
  const dados = new FormData();
  for (const [k, v] of Object.entries(campos)) dados.append(k, v);
  dados.append('arquivo', new Blob([await fsp.readFile(arquivo)]), path.basename(arquivo));
  const r = await fetch(`${srv.url}/api/transcribe-file`, { method: 'POST', body: dados });
  assert.equal(r.status, 202);
  return (await r.json()).jobId;
}

async function tmpVazio() {
  const restos = [];
  for (const n of await fsp.readdir(TMP_DIR).catch(() => [])) {
    const p = path.join(TMP_DIR, n);
    if ((await fsp.stat(p)).isDirectory()) restos.push(...(await fsp.readdir(p)).map((f) => `${n}/${f}`));
    else restos.push(n);
  }
  return restos;
}

test('vídeo com fala e texto na tela: palavras-chave aparecem no resultado', { skip: pular, timeout: 900_000 }, async (t) => {
  const midia = await gerarVideoTeste(path.join(pasta, 'v1'));
  const jobId = await enviar(midia.mp4, { ocr: 'true', qualidade: QUALIDADE_PADRAO });
  const ev = await lerEventos(srv.url, jobId);
  assert.equal(ev.erro, undefined, JSON.stringify(ev.erro));
  const etapas = new Set(ev.progresso.map((p) => p.etapa));
  for (const e of ['audio', 'fala', 'ocr', 'pronto']) assert.ok(etapas.has(e), `etapa ${e}`);

  const texto = ev.resultado.texto;
  const norm = semAcento(texto);
  assert.ok(texto.startsWith('FALA\n') || !midia.temVoz);
  if (midia.temVoz) {
    for (const p of ['educacao financeira', 'guardar dinheiro', 'independencia', 'economizar']) assert.ok(norm.includes(p), `fala: "${p}" em\n${texto}`);
  } else {
    t.diagnostic('sem voz pt-BR local: só o OCR foi verificado');
  }
  const tela = semAcento(texto.split('TEXTO NA TELA\n')[1] || '');
  assert.ok(tela.includes('educacao financeira'), `tela:\n${texto}`);
  assert.ok(tela.includes('acao e decisao ja'), `tela:\n${texto}`);
  assert.ok(ev.resultado.palavras > 10);
  assert.deepEqual(await tmpVazio(), [], 'nenhum arquivo temporário restante');
});

test('vídeo mudo com OCR desligado: "Nenhuma fala ou texto detectado"', { skip: pular, timeout: 300_000 }, async () => {
  const frame = await gerarFrame(['Texto ignorado'], path.join(pasta, 'mudo.png'));
  const mp4 = await gerarVideo({ frame, audio: null, saida: path.join(pasta, 'mudo.mp4'), duracaoSemAudio: 4 });
  const ev = await lerEventos(srv.url, await enviar(mp4, { ocr: 'false', qualidade: 'rapida' }));
  assert.equal(ev.resultado.texto, 'Nenhuma fala ou texto detectado neste vídeo.');
  assert.ok(ev.progresso.some((p) => /Nenhuma fala detectada/.test(p.mensagem)));
  assert.deepEqual(await tmpVazio(), []);
});

test('vídeo mudo com OCR ligado: só a seção TEXTO NA TELA', { skip: pular, timeout: 300_000 }, async () => {
  const frame = await gerarFrame(['Válido até sexta'], path.join(pasta, 'mudo2.png'));
  const mp4 = await gerarVideo({ frame, audio: null, saida: path.join(pasta, 'mudo2.mp4'), duracaoSemAudio: 4 });
  const ev = await lerEventos(srv.url, await enviar(mp4, { ocr: 'true' }));
  assert.match(ev.resultado.texto, /^TEXTO NA TELA\n/);
  assert.ok(semAcento(ev.resultado.texto).includes('valido ate sexta'), ev.resultado.texto);
  assert.deepEqual(await tmpVazio(), []);
});

test('fila: um job por vez; o segundo recebe "Na fila"', { skip: pular, timeout: 300_000 }, async () => {
  const frame = await gerarFrame(['Fila'], path.join(pasta, 'fila.png'));
  const mp4 = await gerarVideo({ frame, audio: null, saida: path.join(pasta, 'fila.mp4'), duracaoSemAudio: 4 });
  const [id1, id2] = await Promise.all([enviar(mp4, { ocr: 'true' }), enviar(mp4, { ocr: 'true' })]);
  const [ev1, ev2] = await Promise.all([lerEventos(srv.url, id1), lerEventos(srv.url, id2)]);
  assert.ok(ev1.resultado && ev2.resultado);
  const algumNaFila = [ev1, ev2].some((ev) => ev.progresso.some((p) => p.etapa === 'fila' && /Na fila/.test(p.mensagem)));
  assert.ok(algumNaFila, 'um dos jobs deve ter esperado na fila');
  assert.deepEqual(await tmpVazio(), []);
});

test('arquivo corrompido gera erro amigável e não deixa temporários', { skip: pular, timeout: 120_000 }, async () => {
  const falso = path.join(pasta, 'falso.mp4');
  await fsp.writeFile(falso, 'isto não é um vídeo');
  const ev = await lerEventos(srv.url, await enviar(falso, { ocr: 'true' }));
  assert.match(ev.erro.mensagem, /Não foi possível ler este arquivo/);
  assert.deepEqual(await tmpVazio(), []);
});
