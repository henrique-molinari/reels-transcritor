// Gerencia os modelos Whisper (Transformers.js na CPU): aquecimento, troca de modelo e transcrição.
import { pipeline, env } from '@huggingface/transformers';
import { MODELS_DIR } from './config.js';
import { preBaixarModelo } from './modelo-download.js';

// Os pesos baixados por nós (com retomada) e os arquivos pequenos baixados pelo Transformers.js ficam na mesma pasta.
env.cacheDir = MODELS_DIR;
env.localModelPath = MODELS_DIR;

// Benchmark e escolha dos dtypes: ver DECISOES.md.
export const MODELOS = {
  maxima: {
    id: 'onnx-community/whisper-large-v3-turbo',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    rotulo: 'Máxima qualidade',
    fatorTempoReal: 0.5, // segundos de processamento por segundo de áudio (estimativa para a barra)
  },
  rapida: {
    id: 'onnx-community/whisper-small',
    dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' },
    rotulo: 'Rápida',
    fatorTempoReal: 0.25,
  },
};

// Opção usada quando a interface não escolhe (definida pelo benchmark).
export const QUALIDADE_PADRAO = 'maxima';

const estado = { modelo: null, status: 'preparando', erro: null, progresso: 0, pipe: null, carregando: null };

/** Resolve a qualidade pedida para a configuração de modelo (respeitando WHISPER_MODEL). */
export function resolverModelo(qualidade) {
  const base = MODELOS[qualidade] || MODELOS[QUALIDADE_PADRAO];
  const override = process.env.WHISPER_MODEL?.trim();
  if (!override) return { ...base, qualidade: MODELOS[qualidade] ? qualidade : QUALIDADE_PADRAO };
  // Modelo forçado pelo usuário: usa q8 em tudo, que existe em todos os repositórios onnx-community.
  return { id: override, dtype: 'q8', rotulo: override, fatorTempoReal: 0.6, qualidade: 'override' };
}

export function estadoModelo() {
  return { status: estado.status, modelo: estado.modelo, erro: estado.erro, progressoDownload: Math.round(estado.progresso * 100) };
}

export function modeloPronto(qualidade) {
  return estado.status === 'pronto' && estado.modelo === resolverModelo(qualidade).id;
}

/** Carrega (baixando na primeira vez) o modelo da qualidade pedida. Só um modelo fica na memória. */
export function carregarModelo(qualidade = QUALIDADE_PADRAO, log = console.log) {
  const cfg = resolverModelo(qualidade);
  if (estado.modelo === cfg.id && estado.pipe) return Promise.resolve(estado.pipe);
  if (estado.carregando?.id === cfg.id) return estado.carregando.promessa;

  const promessa = (async () => {
    // Espera um carregamento anterior terminar antes de trocar.
    if (estado.carregando) await estado.carregando.promessa.catch(() => {});
    if (estado.pipe) {
      await estado.pipe.dispose?.().catch(() => {});
      estado.pipe = null;
    }
    estado.status = 'preparando';
    estado.modelo = cfg.id;
    estado.erro = null;
    log(`Carregando o modelo de voz ${cfg.id} (o download acontece só na primeira vez)...`);
    const t = Date.now();
    try {
      estado.progresso = 0;
      for (let tentativa = 1; ; tentativa++) {
        try {
          let ultimoAviso = -1;
          await preBaixarModelo(cfg, (f) => {
            estado.progresso = f;
            // No terminal, a cada 5%: sem isso a janela fica parada por minutos e parece travada.
            const passo = Math.floor(f * 20);
            if (passo > ultimoAviso) {
              ultimoAviso = passo;
              log(`Baixando o modelo de voz: ${passo * 5}%`);
            }
          }, log);
          estado.pipe = await pipeline('automatic-speech-recognition', cfg.id, { device: 'cpu', dtype: cfg.dtype });
          break;
        } catch (e) {
          if (tentativa >= 3) throw e;
          log(`Tentativa ${tentativa} de carregar o modelo falhou (${e.message}); tentando de novo...`);
        }
      }
      estado.progresso = 1;
      estado.status = 'pronto';
      log(`Modelo ${cfg.id} pronto em ${((Date.now() - t) / 1000).toFixed(0)} s.`);
      return estado.pipe;
    } catch (e) {
      estado.status = 'erro';
      estado.erro = e.message;
      log(`Falha ao carregar ${cfg.id}: ${e.message}`);
      throw e;
    } finally {
      estado.carregando = null;
    }
  })();
  estado.carregando = { id: cfg.id, promessa };
  return promessa;
}

/**
 * Transcreve áudio PCM float32 16 kHz mono em português.
 * Retorna segmentos [{ texto, inicio, fim }].
 */
export async function transcrever(audio, qualidade) {
  const asr = await carregarModelo(qualidade);
  const out = await asr(audio, {
    language: 'portuguese',
    task: 'transcribe',
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: true,
  });
  const chunks = out.chunks?.length ? out.chunks : [{ text: out.text, timestamp: [0, audio.length / 16000] }];
  return chunks.map((c) => ({ texto: c.text, inicio: c.timestamp?.[0] ?? null, fim: c.timestamp?.[1] ?? null }));
}
