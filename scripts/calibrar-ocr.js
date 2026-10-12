// Compara PSM 6 e 11 e mostra a confiança de cada linha no frame de teste (e em frames extras).
// Uso: node scripts/calibrar-ocr.js
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { createWorker } from 'tesseract.js';
import { TMP_DIR } from '../src/config.js';
import { preprocessar, linhasDaImagem, TESSERACT_DIR } from '../src/ocr.js';
import { gerarFrame, TEXTO_TELA } from './midia-teste.js';

const pasta = path.join(TMP_DIR, 'calibracao');
await fs.mkdir(pasta, { recursive: true });

// Frame 1: texto branco sobre gradiente (o mesmo do teste ponta a ponta).
const f1 = await gerarFrame(TEXTO_TELA, path.join(pasta, 'f1.png'));
// Frame 2: legenda estilo Reels (texto preto em caixa branca) sobre fundo "foto" com ruído, em 540 px.
const ruido = Buffer.alloc(540 * 960 * 3);
for (let i = 0; i < ruido.length; i++) ruido[i] = (Math.random() * 120 + (i % 3) * 40) | 0;
const legenda = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="540" height="960">
  <rect x="40" y="700" width="460" height="70" rx="12" fill="#fff"/>
  <text x="270" y="748" text-anchor="middle" font-family="Arial" font-size="34" font-weight="bold" fill="#111">Não perca essa dica</text>
  <text x="270" y="140" text-anchor="middle" font-family="Arial" font-size="40" font-weight="bold" fill="#ff0" stroke="#000" stroke-width="2">3 hábitos simples</text></svg>`);
const f2 = path.join(pasta, 'f2.png');
await sharp(ruido, { raw: { width: 540, height: 960, channels: 3 } }).composite([{ input: legenda }]).png().toFile(f2);

await fs.mkdir(TESSERACT_DIR, { recursive: true });
const worker = await createWorker('por', 1, { cachePath: TESSERACT_DIR });
await worker.setParameters({ user_defined_dpi: '300' });
for (const f of [f1, f2]) {
  const img = await preprocessar(f);
  for (const psm of ['6', '11']) {
    const t = performance.now();
    const linhas = await linhasDaImagem(worker, img, psm);
    console.log(`\n${path.basename(f)} PSM ${psm} (${Math.round(performance.now() - t)} ms)`);
    for (const l of linhas) console.log(`  ${l.confianca.toFixed(0).padStart(3)}  ${JSON.stringify(l.texto)}`);
  }
}
await worker.terminate();
