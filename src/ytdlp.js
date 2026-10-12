// Gerencia o binário standalone do yt-dlp (download, atualização) e o download de vídeos.
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { BIN_DIR, COOKIES_FILE, config } from './config.js';
import { ffmpegPath } from './ffmpeg.js';
import { traduzirErroYtdlp } from './ytdlp-erros.js';

const execFileP = promisify(execFile);
const BASE = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/';
export const NAVEGADORES = ['chrome', 'edge', 'firefox', 'brave', 'safari'];

let versaoAtual = null;

export function nomeDoBinario(plataforma = process.platform, arq = process.arch) {
  if (plataforma === 'win32') return arq === 'arm64' ? 'yt-dlp_arm64.exe' : 'yt-dlp.exe';
  if (plataforma === 'darwin') return 'yt-dlp_macos';
  if (plataforma === 'linux') return arq === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
  throw new Error(`Sistema não suportado pelo yt-dlp standalone: ${plataforma}/${arq}`);
}

export function caminhoYtdlp() {
  return path.join(BIN_DIR, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
}

export function versaoYtdlp() {
  return versaoAtual;
}

async function baixar(url) {
  const resp = await fetch(url, { redirect: 'follow' });
  if (!resp.ok) throw new Error(`HTTP ${resp.status} ao baixar ${url}`);
  return Buffer.from(await resp.arrayBuffer());
}

async function baixarBinario(log) {
  const nome = nomeDoBinario();
  log(`Baixando yt-dlp (${nome}) do GitHub oficial...`);
  const [bin, somas] = await Promise.all([baixar(BASE + nome), baixar(BASE + 'SHA2-256SUMS')]);
  const esperado = somas.toString('utf8').split(/\r?\n/).map((l) => l.trim().split(/\s+/)).find((p) => p[1] === nome)?.[0];
  const obtido = createHash('sha256').update(bin).digest('hex');
  if (!esperado || esperado.toLowerCase() !== obtido) throw new Error('Checksum SHA-256 do yt-dlp não confere; download descartado.');
  await fs.mkdir(BIN_DIR, { recursive: true });
  const destino = caminhoYtdlp();
  const temp = destino + '.download';
  await fs.writeFile(temp, bin);
  if (process.platform !== 'win32') await fs.chmod(temp, 0o755);
  await fs.rename(temp, destino);
}

async function lerVersao() {
  const { stdout } = await execFileP(caminhoYtdlp(), ['--version'], { timeout: 60_000, windowsHide: true });
  versaoAtual = stdout.trim();
  return versaoAtual;
}

/** Roda `yt-dlp -U` e marca a data de verificação. */
export async function atualizarYtdlp(log = console.log) {
  try {
    const { stdout } = await execFileP(caminhoYtdlp(), ['-U'], { timeout: 120_000, windowsHide: true });
    log(stdout.trim().split(/\r?\n/).pop());
    const agora = new Date();
    await fs.utimes(caminhoYtdlp(), agora, agora);
  } catch (e) {
    log(`Aviso: falha ao atualizar o yt-dlp (${e.message.split('\n')[0]}). Seguindo com a versão atual.`);
  }
  return lerVersao();
}

/** Garante que o binário existe, está atualizado (máx. 3 dias) e responde a --version. */
export async function garantirYtdlp(log = console.log) {
  const destino = caminhoYtdlp();
  if (!existsSync(destino)) {
    await baixarBinario(log);
  } else {
    const { mtimeMs } = await fs.stat(destino);
    if (Date.now() - mtimeMs > config.ytdlpIdadeMaximaMs) {
      log('yt-dlp tem mais de 3 dias; verificando atualização...');
      await atualizarYtdlp(log);
    }
  }
  try {
    return await lerVersao();
  } catch {
    // Binário corrompido: baixa de novo uma vez.
    await baixarBinario(log);
    return lerVersao();
  }
}

/** Monta os argumentos do yt-dlp. A URL já deve ter sido validada. */
export function argumentosDownload({ url, pastaSaida, navegadorCookies, duracaoMaximaS }) {
  const args = [
    '--no-playlist', '--no-progress', '--newline', '--no-mtime', '--no-cache-dir',
    '--socket-timeout', '20', '--retries', '3', '--fragment-retries', '3',
    '-f', 'b[ext=mp4]/bv*[ext=mp4]+ba[ext=m4a]/bv*+ba/b',
    '--merge-output-format', 'mp4',
    '--max-filesize', '300M',
    '--match-filters', `duration <=? ${duracaoMaximaS}`,
    '-o', path.join(pastaSaida, 'video.%(ext)s'),
  ];
  if (ffmpegPath) args.push('--ffmpeg-location', ffmpegPath);
  if (navegadorCookies && NAVEGADORES.includes(navegadorCookies)) args.push('--cookies-from-browser', navegadorCookies);
  else if (existsSync(COOKIES_FILE)) args.push('--cookies', COOKIES_FILE);
  args.push('--', url);
  return args;
}

function rodarYtdlp(args, { sinal } = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(caminhoYtdlp(), args, { windowsHide: true });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (d) => (stdout += d));
    proc.stderr.on('data', (d) => (stderr += d));
    const timer = setTimeout(() => proc.kill(), 10 * 60_000);
    sinal?.addEventListener('abort', () => proc.kill());
    proc.on('error', reject);
    proc.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

export class ErroDownload extends Error {
  constructor({ codigo, mensagem }, detalhe) {
    super(mensagem);
    this.codigo = codigo;
    this.detalhe = detalhe;
    this.amigavel = true;
  }
}

/**
 * Baixa o vídeo para `pastaSaida`. Em erro de extrator, roda `yt-dlp -U` e tenta mais uma vez.
 * Retorna o caminho do arquivo baixado.
 */
export async function baixarVideo({ url, pastaSaida, navegadorCookies, log = console.log }) {
  const args = argumentosDownload({ url, pastaSaida, navegadorCookies, duracaoMaximaS: config.duracaoMaximaS });
  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    const { code, stdout, stderr } = await rodarYtdlp(args);
    if (code === 0) {
      if (/does not pass filter/i.test(stdout + stderr)) {
        throw new ErroDownload({
          codigo: 'longo',
          mensagem: `O vídeo passa do limite de ${config.duracaoMaximaS / 60} minutos. Use um vídeo mais curto ou aumente MAX_DURACAO_MIN.`,
        });
      }
      if (/File is larger than max-filesize|max-filesize/i.test(stdout + stderr)) {
        throw new ErroDownload({ codigo: 'grande', mensagem: 'O vídeo passa do limite de 300 MB.' });
      }
      const arquivo = (await fs.readdir(pastaSaida)).find((n) => n.startsWith('video.') && !n.endsWith('.part'));
      if (arquivo) return path.join(pastaSaida, arquivo);
      throw new ErroDownload({ codigo: 'desconhecido', mensagem: 'O download terminou, mas nenhum vídeo foi encontrado. Tente de novo.' }, stdout + stderr);
    }
    const erro = traduzirErroYtdlp(stderr);
    log(`yt-dlp falhou (${erro.codigo}): ${stderr.trim().split(/\r?\n/).slice(-3).join(' | ')}`);
    if (erro.codigo === 'desatualizado' && tentativa === 1) {
      log('Erro de extrator: atualizando o yt-dlp e tentando de novo...');
      await atualizarYtdlp(log);
      continue;
    }
    throw new ErroDownload(erro, stderr);
  }
}
