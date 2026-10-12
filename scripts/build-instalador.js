// Gera dist/Transcritor-de-Reels-Setup-<versão>.exe (Windows x64, instalação por usuário, sem admin).
// Uso: npm run build:instalador
// Etapas: Node.js portátil oficial (SHA-256 conferido) + app com dependências de produção → Inno Setup.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/config.js';
import { gerarIcone } from './gerar-icone.js';

const run = promisify(execFile);
const NODE_VERSAO = process.env.NODE_RUNTIME_VERSION || '24.21.0'; // LTS "Krypton" mais recente em 2026-10-11
const BUILD = path.join(ROOT, 'build');
const CACHE = path.join(BUILD, 'cache');
const STAGE = path.join(BUILD, 'app');
const DIST = path.join(ROOT, 'dist');
const ISCC = path.join(ROOT, 'node_modules', 'innosetup-compiler', 'bin', 'ISCC.exe');
const TAR_WINDOWS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'); // bsdtar, lê .zip
const COPIAR = ['src', 'public', 'package.json', 'package-lock.json', 'README.md'];

function etapa(msg) {
  console.log(`\n▶ ${msg}`);
}

async function baixar(url) {
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`);
  return Buffer.from(await r.arrayBuffer());
}

async function nodePortatil() {
  const nome = `node-v${NODE_VERSAO}-win-x64`;
  const zip = path.join(CACHE, `${nome}.zip`);
  const base = `https://nodejs.org/dist/v${NODE_VERSAO}/`;
  const somas = (await baixar(base + 'SHASUMS256.txt')).toString('utf8');
  const esperado = somas.split('\n').map((l) => l.trim().split(/\s+/)).find((p) => p[1] === `${nome}.zip`)?.[0];
  if (!esperado) throw new Error(`${nome}.zip não está no SHASUMS256.txt`);
  const hash = async () => createHash('sha256').update(await fs.readFile(zip)).digest('hex');
  if (!existsSync(zip) || (await hash()) !== esperado) {
    console.log(`  baixando ${nome}.zip...`);
    await fs.mkdir(CACHE, { recursive: true });
    await fs.writeFile(zip, await baixar(base + `${nome}.zip`));
    if ((await hash()) !== esperado) throw new Error('SHA-256 do Node.js não confere; download descartado.');
  }
  const destino = path.join(STAGE, 'runtime');
  await fs.mkdir(destino, { recursive: true });
  await run(TAR_WINDOWS, ['-xf', zip, '-C', CACHE, `${nome}/node.exe`, `${nome}/LICENSE`]);
  await fs.copyFile(path.join(CACHE, nome, 'node.exe'), path.join(destino, 'node.exe'));
  await fs.copyFile(path.join(CACHE, nome, 'LICENSE'), path.join(destino, 'LICENSE-node.txt'));
  const { stdout } = await run(path.join(destino, 'node.exe'), ['--version']);
  console.log(`  Node.js portátil ${stdout.trim()} conferido (SHA-256 ok)`);
}

async function instalarDependencias() {
  // Chama o npm pelo próprio Node (rodar npm.cmd sem shell não é permitido no Windows).
  const npmCli = process.env.npm_execpath?.endsWith('.js')
    ? process.env.npm_execpath
    : path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  await run(process.execPath, [npmCli, 'ci', '--omit=dev', '--no-audit', '--no-fund'], { cwd: STAGE, maxBuffer: 50e6 });
  if (!existsSync(path.join(STAGE, 'node_modules', 'ffmpeg-static', 'ffmpeg.exe'))) {
    throw new Error('ffmpeg.exe não foi baixado pelo ffmpeg-static (script de instalação bloqueado?).');
  }
  // Binários de outros sistemas não servem no instalador Windows x64.
  const onnx = path.join(STAGE, 'node_modules', 'onnxruntime-node', 'bin', 'napi-v6');
  for (const pasta of ['darwin', 'linux', path.join('win32', 'arm64')]) {
    await fs.rm(path.join(onnx, pasta), { recursive: true, force: true });
  }
  // Em Node o Transformers.js só usa dist/; src/ e types/ têm os caminhos mais longos do pacote
  // (o Windows limita caminhos a 260 caracteres).
  for (const pasta of ['src', 'types']) {
    await fs.rm(path.join(STAGE, 'node_modules', '@huggingface', 'transformers', pasta), { recursive: true, force: true });
  }
}

/** Maior caminho relativo dentro do app: a pasta de instalação pode ter até 259 menos isso. */
async function maiorCaminho(dir, base = dir) {
  let maior = '';
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    const candidato = e.isDirectory() ? await maiorCaminho(p, base) : path.relative(base, p);
    if (candidato.length > maior.length) maior = candidato;
  }
  return maior;
}

async function main() {
  if (process.platform !== 'win32') throw new Error('O instalador .exe só pode ser gerado no Windows.');
  const { version } = JSON.parse(await fs.readFile(path.join(ROOT, 'package.json'), 'utf8'));

  etapa('Limpando build/app');
  await fs.rm(STAGE, { recursive: true, force: true, maxRetries: 3 });
  await fs.mkdir(STAGE, { recursive: true });

  etapa('Copiando o aplicativo');
  for (const item of COPIAR) await fs.cp(path.join(ROOT, item), path.join(STAGE, item), { recursive: true });
  await gerarIcone(path.join(STAGE, 'public', 'icone.ico'));

  etapa('Instalando dependências de produção (npm ci --omit=dev)');
  await instalarDependencias();

  etapa(`Node.js portátil v${NODE_VERSAO}`);
  await nodePortatil();

  const longo = await maiorCaminho(STAGE);
  console.log(`\n  Maior caminho relativo: ${longo.length} caracteres (pasta de instalação pode ter até ${258 - longo.length})`);

  etapa('Compilando o instalador com o Inno Setup');
  await fs.mkdir(DIST, { recursive: true });
  await run(ISCC, [`/DAppVersion=${version}`, `/DStageDir=${STAGE}`, `/DOutDir=${DIST}`, '/Q',
    path.join(ROOT, 'instalador', 'transcritor.iss')], { maxBuffer: 50e6 });

  const exe = path.join(DIST, `Transcritor-de-Reels-Setup-${version}.exe`);
  const { size } = await fs.stat(exe);
  console.log(`\n✔ Instalador gerado: ${exe} (${(size / 1e6).toFixed(0)} MB)`);
}

main().catch((e) => {
  console.error(`\n✖ ${e.message}`);
  if (e.stderr) console.error(String(e.stderr).slice(-3000));
  process.exit(1);
});
