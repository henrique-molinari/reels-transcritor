import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BIN_DIR = path.join(ROOT, 'bin');
export const MODELS_DIR = path.join(ROOT, 'models');
export const TMP_DIR = path.join(ROOT, 'tmp');
export const PUBLIC_DIR = path.join(ROOT, 'public');
export const COOKIES_FILE = path.join(ROOT, 'cookies.txt');

function numeroEnv(nome, padrao) {
  const n = Number(process.env[nome]);
  return Number.isFinite(n) && n > 0 ? n : padrao;
}

export const config = {
  host: '127.0.0.1',
  portaInicial: numeroEnv('PORT', 3000),
  portaFinal: numeroEnv('PORT', 3000) + 10,
  duracaoMaximaS: numeroEnv('MAX_DURACAO_MIN', 10) * 60,
  uploadMaxBytes: 300 * 1024 * 1024,
  // Atualiza o yt-dlp se o binário tiver mais de 3 dias.
  ytdlpIdadeMaximaMs: 3 * 24 * 60 * 60 * 1000,
  // Abaixo deste volume médio (dBFS) o áudio é tratado como mudo.
  silencioMediaDb: -55,
  ocrConfiancaMinima: numeroEnv('OCR_CONFIANCA', 65),
  ocrMaxFrames: 120,
  ocrFps: 2,
};
