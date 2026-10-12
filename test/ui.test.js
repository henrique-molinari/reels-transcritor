// Teste da interface num navegador de verdade (Edge/Chrome já instalados, via playwright-core).
// Pulado se não houver navegador Chromium instalado ou se o modelo padrão ainda não foi baixado.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { iniciarServidor } from './ajuda.js';
import { MODELS_DIR } from '../src/config.js';
import { MODELOS, QUALIDADE_PADRAO } from '../src/whisper.js';
import { arquivosOnnx } from '../src/modelo-download.js';
import { gerarVideoTeste } from '../scripts/midia-teste.js';

const CANDIDATOS = {
  win32: [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ],
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
  linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'],
};
const navegador = (CANDIDATOS[process.platform] || []).find((p) => fs.existsSync(p));
const padrao = MODELOS[QUALIDADE_PADRAO];
const modeloBaixado = arquivosOnnx(padrao.dtype).every((a) => fs.existsSync(path.join(MODELS_DIR, padrao.id, a)));
let playwright = null;
try {
  playwright = await import('playwright-core');
} catch { /* dependência de desenvolvimento ausente */ }
const pular = !playwright ? 'playwright-core não instalado' : !navegador ? 'nenhum navegador Chromium encontrado' : !modeloBaixado ? 'modelo padrão ainda não baixado' : false;

let srv, browser, pasta;
before(async () => {
  if (pular) return;
  pasta = await fsp.mkdtemp(path.join(os.tmpdir(), 'reels-ui-'));
  srv = await iniciarServidor();
  browser = await playwright.chromium.launch({ executablePath: navegador, headless: true });
});
after(async () => {
  await browser?.close();
  await srv?.parar();
  if (pasta) await fsp.rm(pasta, { recursive: true, force: true });
});

test('interface: validação, upload com progresso, resultado e botão Copiar', { skip: pular, timeout: 600_000 }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 1000 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: srv.url });
  const page = await ctx.newPage();
  const errosJs = [];
  page.on('pageerror', (e) => errosJs.push(e.message));
  await page.goto(srv.url);

  assert.equal(await page.title(), 'Transcritor de Reels');
  assert.equal(await page.isDisabled('#btn-transcrever'), true, 'desabilitado com campo vazio');
  await page.fill('#url', 'https://instagram.com.evil.com/reel/abc/');
  assert.equal(await page.isDisabled('#btn-transcrever'), false);
  await page.press('#url', 'Enter'); // Enter também envia
  await page.waitForSelector('#erro:not([hidden])');
  assert.match(await page.textContent('#erro-texto'), /Instagram/);

  // Upload pelo campo de arquivo (o mesmo usado pelo arrastar e soltar).
  const midia = await gerarVideoTeste(path.join(pasta, 'v'));
  await page.click('summary');
  await page.setInputFiles('#arquivo', midia.mp4);
  await page.waitForSelector('#progresso:not([hidden])');
  assert.equal(await page.isHidden('#erro'), true, 'erro anterior some ao começar');
  const percentuais = new Set();
  const amostrar = setInterval(() => page.textContent('#percentual').then((p) => percentuais.add(p)).catch(() => {}), 150);
  await page.waitForSelector('#resultado:not([hidden])', { timeout: 540_000 });
  clearInterval(amostrar);
  assert.ok(percentuais.size >= 2, `a barra de progresso avançou: ${[...percentuais].join(', ')}`);
  assert.equal(await page.textContent('#percentual'), '100%');
  assert.equal(await page.getAttribute('[data-etapa="pronto"]', 'class'), 'feita');

  const texto = await page.inputValue('#texto');
  assert.match(texto, /^FALA\n/);
  assert.match(texto, /TEXTO NA TELA\nEducação financeira/);
  assert.match(await page.textContent('#contador'), /^\d+ palavras$/);
  const altura = await page.$eval('#texto', (t) => t.getBoundingClientRect().height);
  assert.ok(altura >= 280, `altura do textarea: ${altura}`);

  // Edita o texto e copia: deve copiar a versão editada.
  await page.focus('#texto');
  await page.keyboard.press('Control+End');
  await page.keyboard.type('\nNota minha.');
  const editado = await page.inputValue('#texto');
  await page.click('#btn-copiar');
  await page.waitForFunction(() => document.getElementById('btn-copiar-texto').textContent === 'Copiado!', null, { timeout: 1500 });
  assert.equal(await page.isHidden('#erro'), true, 'cópia sem erro');
  // A área de transferência do Windows converte \n em \r\n.
  assert.equal((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n'), editado);
  await page.waitForFunction(() => document.getElementById('btn-copiar-texto').textContent === 'Copiar texto', null, { timeout: 3000 });

  if (process.env.UI_SCREENSHOT) await page.screenshot({ path: process.env.UI_SCREENSHOT, fullPage: true });
  assert.deepEqual(errosJs, []);
  await ctx.close();
});
