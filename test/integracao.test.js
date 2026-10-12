import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { iniciarServidor, lerEventos } from './ajuda.js';
import { gerarFrame, gerarVideo } from '../scripts/midia-teste.js';

let srv;
before(async () => {
  srv = await iniciarServidor({ SEM_AQUECIMENTO: '1' });
});
after(() => srv?.parar());

test('escuta só em 127.0.0.1', () => {
  assert.match(srv.url, /^http:\/\/127\.0\.0\.1:\d+$/);
});

test('GET /api/health responde com estado do ffmpeg, yt-dlp e modelo', async () => {
  const r = await fetch(`${srv.url}/api/health`);
  assert.equal(r.status, 200);
  const s = await r.json();
  assert.equal(s.ok, true);
  assert.equal(s.ffmpeg, true);
  assert.ok('ytdlp' in s);
  assert.ok(['preparando', 'pronto', 'erro'].includes(s.modelo.status));
});

test('a página carrega', async () => {
  const r = await fetch(`${srv.url}/`);
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /Transcritor de Reels/);
  assert.match(html, /Copiar texto/);
});

test('POST /api/transcribe com URL inválida retorna 400 em português', async () => {
  for (const url of ['https://instagram.com.evil.com/reel/abc/', 'not a url"; rm -rf /', '', 'http://www.instagram.com/reel/abc/']) {
    const r = await fetch(`${srv.url}/api/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, ocr: true, qualidade: 'maxima' }),
    });
    assert.equal(r.status, 400, url);
    const corpo = await r.json();
    assert.match(corpo.erro, /link|Instagram/i);
    assert.match(corpo.erro, /[áéíóúãõç]/, 'mensagem com acentuação do português');
  }
});

test('POST com JSON malformado ou navegador inválido retorna 400', async () => {
  const r1 = await fetch(`${srv.url}/api/transcribe`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(r1.status, 400);
  const r2 = await fetch(`${srv.url}/api/transcribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://www.instagram.com/reel/abc/', navegadorCookies: 'firefox;calc' }),
  });
  assert.equal(r2.status, 400);
});

test('upload sem arquivo ou com extensão proibida retorna 400', async () => {
  const vazio = new FormData();
  vazio.append('ocr', 'true');
  assert.equal((await fetch(`${srv.url}/api/transcribe-file`, { method: 'POST', body: vazio })).status, 400);

  const txt = new FormData();
  txt.append('arquivo', new Blob(['oi']), 'virus.exe');
  const r = await fetch(`${srv.url}/api/transcribe-file`, { method: 'POST', body: txt });
  assert.equal(r.status, 400);
  assert.match((await r.json()).erro, /mp4/);
});

test('job inexistente retorna 404', async () => {
  const r = await fetch(`${srv.url}/api/jobs/nao-existe/events`);
  assert.equal(r.status, 404);
});

test('vídeo acima da duração máxima é recusado com mensagem clara', async () => {
  const pasta = await fsp.mkdtemp(path.join(os.tmpdir(), 'reels-dur-'));
  const curto = await iniciarServidor({ SEM_AQUECIMENTO: '1', MAX_DURACAO_MIN: '0.05' }); // 3 s
  try {
    const frame = await gerarFrame(['Longo'], path.join(pasta, 'f.png'));
    const mp4 = await gerarVideo({ frame, audio: null, saida: path.join(pasta, 'longo.mp4'), duracaoSemAudio: 8 });
    const dados = new FormData();
    dados.append('arquivo', new Blob([await fsp.readFile(mp4)]), 'longo.mp4');
    const r = await fetch(`${curto.url}/api/transcribe-file`, { method: 'POST', body: dados });
    const ev = await lerEventos(curto.url, (await r.json()).jobId, 60_000);
    assert.match(ev.erro.mensagem, /tem 0 min 8 s e passa do limite de 0\.05 minutos/);
  } finally {
    await curto.parar();
    await fsp.rm(pasta, { recursive: true, force: true });
  }
});
