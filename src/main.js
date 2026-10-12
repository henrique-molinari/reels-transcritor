import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { TMP_DIR, config } from './config.js';
import { criarApp } from './app.js';
import { garantirYtdlp } from './ytdlp.js';
import { carregarModelo, QUALIDADE_PADRAO } from './whisper.js';
import { iniciarLog, LOG_FILE } from './log.js';

process.title = 'Transcritor de Reels';

// Uma falha em segundo plano (ex.: rede caiu durante um download) não deve derrubar o servidor.
process.on('unhandledRejection', (e) => console.error('Erro em segundo plano:', e?.stack || e));

/**
 * Erro do qual não dá para se recuperar. Aberto pelo atalho, o terminal fecharia na hora sem mostrar nada,
 * então a mensagem fica na tela até o usuário apertar Enter.
 */
function falhaFatal(mensagem, erro) {
  console.error(`\n${mensagem}`);
  if (erro) console.error(erro?.stack || erro);
  console.error(`\nDetalhes salvos em: ${LOG_FILE}`);
  if (!process.stdin.isTTY) process.exit(1);
  console.error('Pressione Enter para fechar esta janela.');
  process.stdin.resume();
  process.stdin.once('data', () => process.exit(1));
}

process.on('uncaughtException', (e) =>
  falhaFatal('O Transcritor de Reels encontrou um erro e precisa ser fechado. Abra o programa de novo: downloads interrompidos continuam de onde pararam.', e),
);

function ouvir(app, porta) {
  return new Promise((resolve, reject) => {
    const server = app.listen(porta, config.host);
    server.once('listening', () => resolve(server));
    server.once('error', reject);
  });
}

const abrir = process.env.ABRIR_NAVEGADOR === '1' || process.argv.includes('--abrir-navegador');

/** Procura uma instância já aberta deste programa nas portas configuradas. */
async function instanciaAberta() {
  for (let porta = config.portaInicial; porta <= config.portaFinal; porta++) {
    const url = `http://${config.host}:${porta}`;
    try {
      const r = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(800) });
      if ((await r.json()).app === 'transcritor-de-reels') return url;
    } catch {
      // porta livre ou ocupada por outro programa
    }
  }
  return null;
}

async function iniciar() {
  // Clicar no atalho com o programa já aberto só abre o navegador (e não apaga o tmp/ de um job em andamento).
  const existente = await instanciaAberta();
  if (existente) {
    console.log(`O Transcritor de Reels já está aberto em ${existente}.`);
    if (abrir) abrirNavegador(existente);
    setTimeout(() => process.exit(0), 1500);
    return;
  }
  iniciarLog();

  // Restos de execuções anteriores interrompidas.
  await fs.rm(TMP_DIR, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
  await fs.mkdir(TMP_DIR, { recursive: true });

  const app = criarApp();
  let server;
  for (let porta = config.portaInicial; porta <= config.portaFinal; porta++) {
    try {
      server = await ouvir(app, porta);
      break;
    } catch (e) {
      if (e.code !== 'EADDRINUSE') throw e;
      console.log(`Porta ${porta} ocupada, tentando a próxima...`);
    }
  }
  if (!server) {
    return falhaFatal(`Nenhuma porta livre entre ${config.portaInicial} e ${config.portaFinal}. Feche outros programas ou defina PORT.`);
  }
  const url = `http://${config.host}:${server.address().port}`;
  console.log(`\nTranscritor de Reels rodando em: ${url}`);
  console.log('Mantenha esta janela aberta enquanto usa o programa: fechar a janela encerra o Transcritor.');
  console.log('Se o navegador não abrir sozinho, copie o endereço acima para o navegador.\n');
  if (abrir) abrirNavegador(url);

  // Preparação em segundo plano: o servidor já responde enquanto isso.
  garantirYtdlp().then((v) => console.log(`yt-dlp pronto (versão ${v}).`))
    .catch((e) => console.error(`Não foi possível preparar o yt-dlp: ${e.message}. Links do Instagram não vão funcionar; o envio de arquivo continua disponível.`));
  if (process.env.SEM_AQUECIMENTO !== '1') carregarModelo(QUALIDADE_PADRAO).catch(() => {});
}

function abrirNavegador(url) {
  // A URL é montada por nós (127.0.0.1 + porta), nunca vem do usuário.
  const [cmd, args] =
    process.platform === 'win32' ? ['explorer.exe', [url]]
    : process.platform === 'darwin' ? ['open', [url]]
    : ['xdg-open', [url]];
  try {
    spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  } catch {
    // Sem navegador: o usuário abre a URL impressa no terminal.
  }
}

iniciar().catch((e) => falhaFatal('Falha ao iniciar o Transcritor de Reels.', e));
