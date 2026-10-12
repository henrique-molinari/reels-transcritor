// Testes que dependem de internet. Rode com: TESTE_REDE=1 npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { garantirYtdlp, baixarVideo } from '../src/ytdlp.js';
import { inspecionar } from '../src/ffmpeg.js';
import { iniciarServidor, lerEventos } from './ajuda.js';

const pular = process.env.TESTE_REDE === '1' ? false : 'defina TESTE_REDE=1 para rodar testes com internet';

test('yt-dlp baixa um vídeo público curto (YouTube "Me at the zoo")', { skip: pular, timeout: 300_000 }, async () => {
  await garantirYtdlp(() => {});
  const pasta = await fsp.mkdtemp(path.join(os.tmpdir(), 'reels-rede-'));
  try {
    const arquivo = await baixarVideo({ url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw', pastaSaida: pasta, log: () => {} });
    const info = await inspecionar(arquivo);
    assert.ok(info.temAudio && info.temVideo);
    assert.ok(info.duracao > 15 && info.duracao < 25);
  } finally {
    await fsp.rm(pasta, { recursive: true, force: true });
  }
});

test('link real do Instagram sem cookies: falha com mensagem amigável (ou funciona)', { skip: pular, timeout: 300_000 }, async (t) => {
  const srv = await iniciarServidor({ SEM_AQUECIMENTO: '1' });
  try {
    // Espera o yt-dlp ficar pronto no servidor.
    for (let i = 0; i < 60 && !(await (await fetch(`${srv.url}/api/health`)).json()).ytdlp; i++) await new Promise((r) => setTimeout(r, 1000));
    const r = await fetch(`${srv.url}/api/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://www.instagram.com/reel/C5tO5mZuQ2t/?igsh=teste', ocr: false, qualidade: 'rapida' }),
    });
    assert.equal(r.status, 202);
    const ev = await lerEventos(srv.url, (await r.json()).jobId);
    if (ev.erro) {
      t.diagnostic(`mensagem recebida: ${ev.erro.mensagem}`);
      assert.match(ev.erro.mensagem, /login|privado|limitou|rede|yt-dlp/i);
      assert.doesNotMatch(ev.erro.mensagem, /ERROR|Traceback/);
    } else {
      t.diagnostic('o Instagram liberou o download sem login');
      assert.ok(ev.resultado.texto.length > 0);
    }
  } finally {
    await srv.parar();
  }
});
