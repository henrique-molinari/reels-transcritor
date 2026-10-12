import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import ffmpegPath from 'ffmpeg-static';

export { ffmpegPath };

/**
 * Executa o ffmpeg com um array de argumentos (nunca via shell).
 * Retorna { stdout: Buffer, stderr: string, code }.
 */
export function runFfmpeg(args, { aceitarErro = false } = {}) {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error('ffmpeg-static não encontrou um binário para este sistema.'));
    const proc = spawn(ffmpegPath, ['-hide_banner', '-nostdin', ...args], { windowsHide: true });
    const out = [];
    let stderr = '';
    proc.stdout.on('data', (d) => out.push(d));
    proc.stderr.on('data', (d) => {
      stderr += d;
      if (stderr.length > 2_000_000) stderr = stderr.slice(-1_000_000);
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      const res = { stdout: Buffer.concat(out), stderr, code };
      if (code !== 0 && !aceitarErro) {
        const err = new Error(`ffmpeg saiu com código ${code}`);
        err.detalhe = stderr.slice(-2000);
        return reject(err);
      }
      resolve(res);
    });
  });
}

/** Lê a duração (s) da saída do ffmpeg. Retorna null se não houver. */
export function parseDuracao(stderr) {
  const m = /Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(stderr);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** Informações básicas do arquivo: duração e se tem trilha de áudio/vídeo. */
export async function inspecionar(arquivo) {
  // Sem saída: o ffmpeg reclama e sai com código 1, mas imprime os metadados.
  const { stderr } = await runFfmpeg(['-i', arquivo], { aceitarErro: true });
  if (/Invalid data found|could not find codec|No such file/i.test(stderr) && !/Stream #/.test(stderr)) {
    throw Object.assign(new Error('Arquivo de mídia inválido'), { detalhe: stderr.slice(-1000) });
  }
  return {
    duracao: parseDuracao(stderr),
    temAudio: /Stream #.*Audio:/.test(stderr),
    temVideo: /Stream #.*Video:/.test(stderr) && !/Video: (mjpeg|png).*attached pic/.test(stderr),
  };
}

export function parseVolume(stderr) {
  const media = /mean_volume:\s*(-?[\d.]+|-inf) dB/.exec(stderr);
  const max = /max_volume:\s*(-?[\d.]+|-inf) dB/.exec(stderr);
  const num = (m) => (!m ? null : m[1] === '-inf' ? -Infinity : Number(m[1]));
  return { mediaDb: num(media), maxDb: num(max) };
}

/** Mede o volume com o filtro volumedetect. */
export async function medirVolume(arquivo) {
  const { stderr } = await runFfmpeg(['-i', arquivo, '-vn', '-af', 'volumedetect', '-f', 'null', '-']);
  return parseVolume(stderr);
}

/** Converte para PCM float32 little-endian, 16 kHz, mono e devolve um Float32Array. */
export async function extrairAudio(arquivo) {
  const { stdout } = await runFfmpeg(['-i', arquivo, '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-acodec', 'pcm_f32le', 'pipe:1']);
  // Copia para um buffer alinhado (Buffer.concat pode ter offset não múltiplo de 4).
  const alinhado = new ArrayBuffer(stdout.length - (stdout.length % 4));
  new Uint8Array(alinhado).set(stdout.subarray(0, alinhado.byteLength));
  return new Float32Array(alinhado);
}

/**
 * Extrai frames JPEG em `pasta`. Usa `fps` reduzido para nunca passar de `maxFrames`.
 * Retorna [{ arquivo, tempo }] em ordem.
 */
export async function extrairFrames(arquivo, pasta, { duracao, fps = 2, maxFrames = 120 }) {
  await fs.mkdir(pasta, { recursive: true });
  const efetivo = duracao && duracao * fps > maxFrames ? maxFrames / duracao : fps;
  await runFfmpeg(['-i', arquivo, '-an', '-vf', `fps=${efetivo.toFixed(4)}`, '-frames:v', String(maxFrames),
    '-q:v', '3', path.join(pasta, 'f_%04d.jpg')]);
  const nomes = (await fs.readdir(pasta)).filter((n) => /^f_\d+\.jpg$/.test(n)).sort();
  return nomes.map((n, i) => ({ arquivo: path.join(pasta, n), tempo: i / efetivo }));
}
