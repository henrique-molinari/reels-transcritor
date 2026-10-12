// Benchmark: carrega um modelo Whisper e transcreve os primeiros 20 s de um áudio.
// Uso: node scripts/benchmark-whisper.js <modelo> <dtype-encoder> <dtype-decoder> [arquivo]
import { pipeline, env } from '@huggingface/transformers';
import { extrairAudio } from '../src/ffmpeg.js';
import { MODELS_DIR } from '../src/config.js';
import { preBaixarModelo } from '../src/modelo-download.js';

env.cacheDir = MODELS_DIR;
env.localModelPath = MODELS_DIR;

const [modelo = 'onnx-community/whisper-small', enc = 'fp32', dec = 'q8', arquivo = 'tmp/teste/fala.wav'] = process.argv.slice(2);
const audio = (await extrairAudio(arquivo)).subarray(0, 20 * 16000);
const segundos = audio.length / 16000;
const dtype = { encoder_model: enc, decoder_model_merged: dec };

await preBaixarModelo({ id: modelo, dtype }, (f) => process.stderr.write(`\rdownload ${(f * 100).toFixed(0)}%`));

let t = performance.now();
const asr = await pipeline('automatic-speech-recognition', modelo, { device: 'cpu', dtype });
const carga = (performance.now() - t) / 1000;

t = performance.now();
const out = await asr(audio, { language: 'portuguese', task: 'transcribe', chunk_length_s: 30, stride_length_s: 5, return_timestamps: true });
const tempo = (performance.now() - t) / 1000;

console.log(JSON.stringify({
  modelo, enc, dec, segundos,
  cargaS: +carga.toFixed(1),
  transcricaoS: +tempo.toFixed(1),
  fatorTempoReal: +(tempo / segundos).toFixed(2),
  rssMB: Math.round(process.memoryUsage().rss / 1e6),
  texto: out.text,
}, null, 1));
