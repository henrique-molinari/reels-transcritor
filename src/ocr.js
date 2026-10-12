// OCR do texto na tela: frames → filtro de frames repetidos (dHash) → pré-processamento → Tesseract.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { createWorker } from 'tesseract.js';
import { MODELS_DIR, config } from './config.js';
import { extrairFrames } from './ffmpeg.js';
import { deduplicarLinhas, linhaOcrValida } from './texto.js';

// PSM escolhido na calibração (scripts/calibrar-ocr.js): ver DECISOES.md.
export const PSM_PADRAO = '6';

/** Hash perceptual de diferença (dHash) de 64 bits como string binária. */
export async function dHash(arquivo) {
  const px = await sharp(arquivo).grayscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer();
  let bits = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += px[y * 9 + x] > px[y * 9 + x + 1] ? '1' : '0';
  return bits;
}

export function distanciaHamming(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d;
}

/** Mantém só frames que mudaram em relação ao último frame mantido. */
export async function filtrarFramesRepetidos(frames, limiar = 5) {
  const mantidos = [];
  let ultimo = null;
  for (const f of frames) {
    const h = await dHash(f.arquivo);
    if (ultimo === null || distanciaHamming(h, ultimo) > limiar) {
      mantidos.push(f);
      ultimo = h;
    }
  }
  return mantidos;
}

/** Escala de cinza, contraste esticado e ampliação se o frame for pequeno. */
export async function preprocessar(arquivo) {
  const img = sharp(arquivo);
  const { width = 0 } = await img.metadata();
  let p = img.grayscale().normalize();
  if (width && width < 1000) p = p.resize({ width: Math.min(width * 2, 1440) });
  return p.png().toBuffer();
}

export const TESSERACT_DIR = path.join(MODELS_DIR, 'tesseract');

export async function criarWorkerOcr() {
  // O tesseract.js só grava o cache do idioma se a pasta já existir; sem ela, baixaria a cada job.
  await fs.mkdir(TESSERACT_DIR, { recursive: true });
  const worker = await createWorker('por', 1, { cachePath: TESSERACT_DIR });
  await worker.setParameters({ tessedit_pageseg_mode: PSM_PADRAO, preserve_interword_spaces: '1', user_defined_dpi: '300' });
  return worker;
}

/** Extrai as linhas (texto + confiança) de uma imagem. */
export async function linhasDaImagem(worker, imagem, psm = PSM_PADRAO) {
  const { data } = await worker.recognize(imagem, { tessedit_pageseg_mode: psm }, { blocks: true, text: false });
  const linhas = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
    linhas.push({ texto: l.text.trim(), confianca: l.confidence });
  }
  return linhas;
}

export function filtrarLinhas(linhas, confiancaMinima = config.ocrConfiancaMinima) {
  return linhas.filter((l) => l.confianca >= confiancaMinima && linhaOcrValida(l.texto)).map((l) => l.texto);
}

/**
 * OCR completo do vídeo. Retorna a lista de linhas únicas na ordem em que apareceram.
 * aoProgredir(fração 0..1)
 */
export async function lerTextoDaTela(video, pastaFrames, { duracao, aoProgredir = () => {}, sinalCancelado = () => false } = {}) {
  const frames = await extrairFrames(video, pastaFrames, { duracao, fps: config.ocrFps, maxFrames: config.ocrMaxFrames });
  const unicos = await filtrarFramesRepetidos(frames);
  if (!unicos.length) return [];
  const worker = await criarWorkerOcr();
  try {
    const todas = [];
    for (let i = 0; i < unicos.length; i++) {
      if (sinalCancelado()) break;
      const img = await preprocessar(unicos[i].arquivo);
      todas.push(...filtrarLinhas(await linhasDaImagem(worker, img)));
      aoProgredir((i + 1) / unicos.length);
    }
    return deduplicarLinhas(todas);
  } finally {
    await worker.terminate();
  }
}
