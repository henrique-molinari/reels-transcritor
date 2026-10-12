// Processamento de um job: download → áudio → Whisper → OCR → texto final. Sempre limpa os temporários.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { inspecionar, medirVolume, extrairAudio } from './ffmpeg.js';
import { baixarVideo } from './ytdlp.js';
import { transcrever, carregarModelo, modeloPronto, estadoModelo, resolverModelo } from './whisper.js';
import { lerTextoDaTela } from './ocr.js';
import { posProcessarFala, montarTextoFinal, contarPalavras } from './texto.js';

export class ErroAmigavel extends Error {
  constructor(mensagem) {
    super(mensagem);
    this.amigavel = true;
  }
}

/** Transcrição com barra de progresso estimada pelo tempo (o Whisper não reporta progresso por trecho). */
async function transcreverComProgresso(audio, qualidade, progresso, de, ate) {
  const duracao = audio.length / 16000;
  const estimadoS = Math.max(3, duracao * resolverModelo(qualidade).fatorTempoReal);
  const inicio = Date.now();
  const timer = setInterval(() => {
    const frac = Math.min(0.95, (Date.now() - inicio) / 1000 / estimadoS);
    progresso({ etapa: 'fala', mensagem: 'Transcrevendo a fala...', percentual: Math.round(de + (ate - de) * frac) });
  }, 1000);
  try {
    return await transcrever(audio, qualidade);
  } finally {
    clearInterval(timer);
  }
}

async function esperarModelo(qualidade, progresso, percentual) {
  if (modeloPronto(qualidade)) return;
  const carregando = carregarModelo(qualidade);
  const timer = setInterval(() => {
    const { progressoDownload } = estadoModelo();
    progresso({
      etapa: 'modelo',
      mensagem: `Preparando o modelo de voz (só na primeira vez)... ${progressoDownload < 100 ? `download ${progressoDownload}%` : 'carregando'}`,
      percentual,
    });
  }, 1000);
  try {
    await carregando;
  } catch (e) {
    throw Object.assign(new ErroAmigavel('Não foi possível preparar o modelo de voz. Verifique a internet (o download é feito só na primeira vez) e reinicie o programa.'), { detalhe: e });
  } finally {
    clearInterval(timer);
  }
}

/**
 * Executa um job.
 * entrada: { url?, arquivo?, ocr, qualidade, navegadorCookies, pastaJob }
 * progresso({ etapa, mensagem, percentual })
 */
export async function processar(entrada, progresso) {
  const { pastaJob, ocr, qualidade } = entrada;
  await fs.mkdir(pastaJob, { recursive: true });
  try {
    let video = entrada.arquivo;
    if (entrada.url) {
      progresso({ etapa: 'download', mensagem: 'Baixando vídeo...', percentual: 3 });
      video = await baixarVideo({ url: entrada.url, pastaSaida: pastaJob, navegadorCookies: entrada.navegadorCookies });
    }

    progresso({ etapa: 'audio', mensagem: 'Extraindo áudio...', percentual: 15 });
    let info;
    try {
      info = await inspecionar(video);
    } catch {
      throw new ErroAmigavel('Não foi possível ler este arquivo. Envie um vídeo ou áudio válido (mp4, mov, webm, mkv, m4a ou mp3).');
    }
    if (info.duracao && info.duracao > config.duracaoMaximaS) {
      const min = Math.floor(info.duracao / 60);
      const seg = Math.round(info.duracao % 60);
      throw new ErroAmigavel(`O vídeo tem ${min} min ${seg} s e passa do limite de ${config.duracaoMaximaS / 60} minutos. Use um vídeo mais curto ou aumente MAX_DURACAO_MIN.`);
    }
    if (!info.temAudio && !info.temVideo) throw new ErroAmigavel('O arquivo não tem áudio nem vídeo.');

    const fazerOcr = ocr && info.temVideo;
    const fimFala = fazerOcr ? 72 : 97;
    let fala = '';
    if (info.temAudio) {
      const volume = await medirVolume(video);
      const mudo = volume.maxDb == null || volume.maxDb === -Infinity || volume.mediaDb < config.silencioMediaDb;
      if (mudo) {
        progresso({ etapa: 'fala', mensagem: 'Nenhuma fala detectada.', percentual: fimFala });
      } else {
        const audio = await extrairAudio(video);
        await esperarModelo(qualidade, progresso, 20);
        progresso({ etapa: 'fala', mensagem: 'Transcrevendo a fala...', percentual: 22 });
        const segmentos = await transcreverComProgresso(audio, qualidade, progresso, 22, fimFala);
        fala = posProcessarFala(segmentos, { poucaEnergia: volume.mediaDb < -35 });
        if (!fala) progresso({ etapa: 'fala', mensagem: 'Nenhuma fala detectada.', percentual: fimFala });
      }
    } else {
      progresso({ etapa: 'fala', mensagem: 'O vídeo não tem áudio. Nenhuma fala detectada.', percentual: fimFala });
    }

    let linhasTela = [];
    if (fazerOcr) {
      progresso({ etapa: 'ocr', mensagem: 'Lendo o texto da tela...', percentual: fimFala });
      linhasTela = await lerTextoDaTela(video, path.join(pastaJob, 'frames'), {
        duracao: info.duracao,
        aoProgredir: (f) => progresso({ etapa: 'ocr', mensagem: 'Lendo o texto da tela...', percentual: Math.round(fimFala + (97 - fimFala) * f) }),
      });
    }

    const texto = montarTextoFinal({ fala, linhasTela });
    progresso({ etapa: 'pronto', mensagem: 'Pronto!', percentual: 100 });
    return { texto, palavras: contarPalavras(texto) };
  } finally {
    await fs.rm(pastaJob, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    if (entrada.arquivo) await fs.rm(entrada.arquivo, { force: true }).catch(() => {});
  }
}
