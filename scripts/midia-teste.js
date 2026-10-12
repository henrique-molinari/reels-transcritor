// Gera mídia sintética para testes: fala em pt-BR (voz local do sistema) e um vídeo
// com texto acentuado na tela. Usado pelo benchmark, pela calibração do OCR e pelo teste ponta a ponta.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import ffmpegPath from 'ffmpeg-static';

const run = promisify(execFile);

export const FALA_TESTE =
  'Olá, pessoal. Hoje vamos falar sobre a importância da educação financeira. ' +
  'Guardar dinheiro todo mês é o primeiro passo para conquistar a sua independência. ' +
  'Comece anotando todos os gastos e depois defina uma meta simples para economizar.';

export const FALA_LONGA =
  FALA_TESTE +
  ' Muita gente acredita que investir é complicado, mas não é verdade. ' +
  'Com pouco dinheiro já é possível começar, desde que você tenha disciplina e paciência.';

export const TEXTO_TELA = ['Educação financeira', 'Ação e decisão já!'];

/** Sintetiza `texto` em pt-BR num WAV. Retorna o caminho ou null se não houver voz local. */
export async function gerarFala(texto, saidaWav) {
  try {
    if (process.platform === 'win32') {
      // Texto vai por variável de ambiente: nada é interpolado no script.
      const script =
        'Add-Type -AssemblyName System.Speech;' +
        '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;' +
        '$v = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -eq "pt-BR" } | Select-Object -First 1;' +
        'if (-not $v) { exit 3 };' +
        '$s.SelectVoice($v.VoiceInfo.Name);' +
        '$s.SetOutputToWaveFile($env:TTS_SAIDA);' +
        '$s.Speak($env:TTS_TEXTO);' +
        '$s.Dispose()';
      await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
        env: { ...process.env, TTS_TEXTO: texto, TTS_SAIDA: saidaWav },
      });
    } else if (process.platform === 'darwin') {
      const aiff = saidaWav.replace(/\.wav$/, '.aiff');
      await run('say', ['-v', 'Luciana', '-o', aiff, texto]);
      await run(ffmpegPath, ['-y', '-i', aiff, saidaWav]);
      await fs.rm(aiff, { force: true });
    } else {
      await run('espeak-ng', ['-v', 'pt-br', '-w', saidaWav, texto]);
    }
    await fs.access(saidaWav);
    return saidaWav;
  } catch {
    return null;
  }
}

function escaparXml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Renderiza um frame 720x1280 (formato Reel) com as linhas de texto. */
export async function gerarFrame(linhas, saidaPng) {
  const tspans = linhas
    .map((l, i) => `<text x="360" y="${560 + i * 110}" text-anchor="middle">${escaparXml(l)}</text>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1f3b73"/><stop offset="1" stop-color="#3a1f5d"/></linearGradient></defs>
    <rect width="720" height="1280" fill="url(#g)"/>
    <g font-family="Arial, Helvetica, sans-serif" font-size="64" font-weight="bold" fill="#ffffff">${tspans}</g>
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(saidaPng);
  return saidaPng;
}

/** Gera um MP4 com o frame parado e o áudio (ou silêncio de `duracaoSemAudio` s). */
export async function gerarVideo({ frame, audio, saida, duracaoSemAudio = 6 }) {
  const args = ['-y', '-loop', '1', '-framerate', '2', '-i', frame];
  if (audio) args.push('-i', audio);
  else args.push('-f', 'lavfi', '-t', String(duracaoSemAudio), '-i', 'anullsrc=r=16000:cl=mono');
  args.push('-shortest', '-c:v', 'libx264', '-tune', 'stillimage', '-pix_fmt', 'yuv420p', '-r', '2',
    '-c:a', 'aac', '-b:a', '96k', saida);
  await run(ffmpegPath, args);
  return saida;
}

/** Atalho: gera fala + frame + vídeo dentro de `pasta`. */
export async function gerarVideoTeste(pasta, { fala = FALA_TESTE, linhas = TEXTO_TELA } = {}) {
  await fs.mkdir(pasta, { recursive: true });
  const wav = await gerarFala(fala, path.join(pasta, 'fala.wav'));
  const png = await gerarFrame(linhas, path.join(pasta, 'frame.png'));
  const mp4 = await gerarVideo({ frame: png, audio: wav, saida: path.join(pasta, 'video-teste.mp4') });
  return { wav, png, mp4, temVoz: Boolean(wav) };
}
