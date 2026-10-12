// Aplicação Express: rotas da API e arquivos estáticos.
import path from 'node:path';
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import express from 'express';
import multer from 'multer';
import { PUBLIC_DIR, TMP_DIR, config } from './config.js';
import { validarUrlInstagram } from './url.js';
import { criarJob, conectarSse } from './jobs.js';
import { processar } from './pipeline.js';
import { NAVEGADORES, versaoYtdlp } from './ytdlp.js';
import { ffmpegPath } from './ffmpeg.js';
import { estadoModelo, QUALIDADE_PADRAO, MODELOS } from './whisper.js';

const EXTENSOES = new Set(['.mp4', '.mov', '.webm', '.mkv', '.m4a', '.mp3']);
const UPLOADS = path.join(TMP_DIR, 'uploads');

function lerBooleano(v, padrao) {
  if (v === undefined || v === null || v === '') return padrao;
  return v === true || v === 'true' || v === '1' || v === 'on';
}

function lerQualidade(v) {
  return Object.hasOwn(MODELOS, v) ? v : QUALIDADE_PADRAO;
}

function novaPastaJob() {
  return path.join(TMP_DIR, `job-${Date.now()}-${randomBytes(4).toString('hex')}`);
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => fs.mkdir(UPLOADS, { recursive: true }, (err) => cb(err, UPLOADS)),
    // Nome gerado por nós; o nome original do cliente não é usado no disco.
    filename: (req, file, cb) => cb(null, `up-${randomBytes(8).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: config.uploadMaxBytes, files: 1, fields: 10 },
  fileFilter: (req, file, cb) => cb(null, EXTENSOES.has(path.extname(file.originalname).toLowerCase())),
});

export function criarApp({ processarJob = processar } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));
  app.use(express.static(PUBLIC_DIR));

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      app: 'transcritor-de-reels',
      ytdlp: versaoYtdlp(),
      ffmpeg: Boolean(ffmpegPath && fs.existsSync(ffmpegPath)),
      modelo: estadoModelo(),
      qualidadePadrao: QUALIDADE_PADRAO,
      duracaoMaximaMin: config.duracaoMaximaS / 60,
    });
  });

  app.post('/api/transcribe', (req, res) => {
    const corpo = req.body && typeof req.body === 'object' ? req.body : {};
    const v = validarUrlInstagram(corpo.url);
    if (!v.ok) return res.status(400).json({ erro: v.mensagem });
    const navegador = String(corpo.navegadorCookies || '').toLowerCase();
    if (navegador && navegador !== 'nenhum' && !NAVEGADORES.includes(navegador)) {
      return res.status(400).json({ erro: 'Navegador de cookies inválido. Use firefox, chrome, edge, brave ou safari.' });
    }
    const entrada = {
      url: v.url,
      ocr: lerBooleano(corpo.ocr, true),
      qualidade: lerQualidade(corpo.qualidade),
      navegadorCookies: NAVEGADORES.includes(navegador) ? navegador : null,
      pastaJob: novaPastaJob(),
    };
    res.status(202).json({ jobId: criarJob((progresso) => processarJob(entrada, progresso)) });
  });

  app.post('/api/transcribe-file', (req, res) => {
    upload.single('arquivo')(req, res, (err) => {
      if (err) {
        if (req.file) fs.rm(req.file.path, { force: true }, () => {});
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({ erro: 'O arquivo passa do limite de 300 MB. Envie um vídeo menor.' });
        }
        return res.status(400).json({ erro: 'Não foi possível receber o arquivo. Tente enviar de novo.' });
      }
      if (!req.file) {
        return res.status(400).json({ erro: 'Envie um arquivo de vídeo ou áudio (mp4, mov, webm, mkv, m4a ou mp3).' });
      }
      const entrada = {
        arquivo: req.file.path,
        ocr: lerBooleano(req.body?.ocr, true),
        qualidade: lerQualidade(req.body?.qualidade),
        pastaJob: novaPastaJob(),
      };
      res.status(202).json({ jobId: criarJob((progresso) => processarJob(entrada, progresso)) });
    });
  });

  app.get('/api/jobs/:id/events', (req, res) => {
    if (!conectarSse(req.params.id, req, res)) res.status(404).json({ erro: 'Tarefa não encontrada. Envie o vídeo de novo.' });
  });

  app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

  // JSON malformado e outros erros.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
      return res.status(400).json({ erro: 'Requisição inválida. Recarregue a página e tente de novo.' });
    }
    console.error(err);
    res.status(500).json({ erro: 'Erro interno. Veja o terminal para detalhes.' });
  });

  return app;
}
