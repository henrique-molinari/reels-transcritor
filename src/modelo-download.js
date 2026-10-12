// Download robusto dos pesos ONNX do Whisper (centenas de MB): retoma com HTTP Range e tenta de novo.
// O Transformers.js não retoma downloads interrompidos; os arquivos ficam em models/<id>/onnx/,
// que é onde ele procura modelos locais (env.localModelPath).
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline as streamPipeline } from 'node:stream/promises';
import { MODELS_DIR } from './config.js';

// Mesmo mapeamento do Transformers.js (src/utils/dtypes.js).
const SUFIXOS = { fp32: '', fp16: '_fp16', int8: '_int8', uint8: '_uint8', q8: '_quantized', q4: '_q4', q4f16: '_q4f16', bnb4: '_bnb4' };
const COMPONENTES = ['encoder_model', 'decoder_model_merged'];

export function arquivosOnnx(dtype) {
  return COMPONENTES.map((c) => {
    const d = typeof dtype === 'string' ? dtype : dtype[c];
    if (!(d in SUFIXOS)) throw new Error(`dtype não suportado: ${d}`);
    return `onnx/${c}${SUFIXOS[d]}.onnx`;
  });
}

// Uma conexão pode "congelar" sem erro (nenhum byte chega). Sem vigia, o fetch esperaria minutos.
export const PARADO_MS = 20_000;
const FALHAS_SEGUIDAS_MAX = 8;

export async function baixarComRetomada(url, destino, aoProgredir, log, paradoMs = PARADO_MS) {
  if (fs.existsSync(destino)) return;
  await fsp.mkdir(path.dirname(destino), { recursive: true });
  const parcial = destino + '.parcial';
  // Só desiste depois de várias falhas seguidas SEM progresso; tentativas que avançam zeram a contagem.
  for (let falhas = 0; ; ) {
    const inicio = fs.existsSync(parcial) ? fs.statSync(parcial).size : 0;
    const ctrl = new AbortController();
    let vigia;
    const rearmar = () => {
      clearTimeout(vigia);
      vigia = setTimeout(() => ctrl.abort(new Error(`nenhum dado por ${paradoMs / 1000} s`)), paradoMs);
    };
    try {
      rearmar();
      const resp = await fetch(url, { headers: inicio ? { Range: `bytes=${inicio}-` } : {}, redirect: 'follow', signal: ctrl.signal });
      if (resp.status === 416) break; // já completo
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const retomou = resp.status === 206;
      const total = retomou
        ? Number(/\/(\d+)$/.exec(resp.headers.get('content-range') || '')?.[1] || 0)
        : Number(resp.headers.get('content-length') || 0);
      let recebido = retomou ? inicio : 0;
      const corpo = Readable.fromWeb(resp.body);
      corpo.on('data', (d) => {
        rearmar();
        recebido += d.length;
        if (total) aoProgredir(recebido, total);
      });
      await streamPipeline(corpo, fs.createWriteStream(parcial, { flags: retomou ? 'a' : 'w' }), { signal: ctrl.signal });
      if (total && fs.statSync(parcial).size !== total) throw new Error('download incompleto');
      break;
    } catch (e) {
      const avancou = (fs.existsSync(parcial) ? fs.statSync(parcial).size : 0) > inicio;
      falhas = avancou ? 1 : falhas + 1;
      const motivo = ctrl.signal.aborted ? ctrl.signal.reason?.message : e.message;
      if (falhas >= FALHAS_SEGUIDAS_MAX) {
        throw new Error(`Falha ao baixar ${path.basename(destino)} (${FALHAS_SEGUIDAS_MAX} tentativas seguidas sem progresso): ${motivo}`);
      }
      log(`Download de ${path.basename(destino)} interrompido (${motivo}); retomando...`);
      await new Promise((r) => setTimeout(r, avancou ? 500 : 2000 * falhas));
    } finally {
      clearTimeout(vigia);
    }
  }
  await fsp.rename(parcial, destino);
}

/** Garante que os pesos ONNX do modelo estão em disco. aoProgredir(fração 0..1). */
export async function preBaixarModelo({ id, dtype }, aoProgredir = () => {}, log = () => {}) {
  const arquivos = arquivosOnnx(dtype);
  const progresso = new Map();
  for (const arq of arquivos) {
    const url = `https://huggingface.co/${id}/resolve/main/${arq}`;
    await baixarComRetomada(url, path.join(MODELS_DIR, id, arq), (rec, tot) => {
      progresso.set(arq, rec / tot);
      aoProgredir([...progresso.values()].reduce((a, b) => a + b, 0) / arquivos.length);
    }, log);
    progresso.set(arq, 1);
  }
}
