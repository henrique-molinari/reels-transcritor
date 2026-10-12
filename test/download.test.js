import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { baixarComRetomada } from '../src/modelo-download.js';

test('download que congela no meio é retomado com Range e fica íntegro', async () => {
  const conteudo = randomBytes(3 * 1024 * 1024);
  const pedidos = [];
  const conexoes = new Set();
  const servidor = http.createServer((req, res) => {
    pedidos.push(req.headers.range || 'inteiro');
    const range = /bytes=(\d+)-/.exec(req.headers.range || '');
    if (!range) {
      // Primeira conexão: manda metade e congela (sem erro, sem fim), como aconteceu com o Hugging Face.
      res.writeHead(200, { 'Content-Length': conteudo.length });
      res.write(conteudo.subarray(0, conteudo.length / 2));
      return;
    }
    const inicio = Number(range[1]);
    res.writeHead(206, {
      'Content-Length': conteudo.length - inicio,
      'Content-Range': `bytes ${inicio}-${conteudo.length - 1}/${conteudo.length}`,
    });
    res.end(conteudo.subarray(inicio));
  });
  servidor.on('connection', (s) => {
    conexoes.add(s);
    s.on('close', () => conexoes.delete(s));
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const pasta = await fsp.mkdtemp(path.join(os.tmpdir(), 'reels-dl-'));
  const avisos = [];
  try {
    const destino = path.join(pasta, 'modelo.onnx');
    const url = `http://127.0.0.1:${servidor.address().port}/modelo.onnx`;
    let ultimaFracao = 0;
    await baixarComRetomada(url, destino, (rec, tot) => (ultimaFracao = rec / tot), (m) => avisos.push(m), 500);
    assert.deepEqual(await fsp.readFile(destino), conteudo);
    assert.equal(ultimaFracao, 1);
    assert.deepEqual(pedidos, ['inteiro', `bytes=${conteudo.length / 2}-`]);
    assert.match(avisos.join('\n'), /nenhum dado por 0\.5 s/);
    await assert.rejects(fsp.access(destino + '.parcial'));
  } finally {
    for (const s of conexoes) s.destroy();
    servidor.close();
    await fsp.rm(pasta, { recursive: true, force: true });
  }
});
