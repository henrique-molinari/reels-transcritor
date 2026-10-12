import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { traduzirErroYtdlp } from '../src/ytdlp-erros.js';
import { argumentosDownload, nomeDoBinario } from '../src/ytdlp.js';

// Mensagens reais (ou no formato real) do yt-dlp.
const CASOS = [
  ['login', 'WARNING: [Instagram] C5tO5mZuQ2t: Instagram API is not granting access\nERROR: [Instagram] C5tO5mZuQ2t: Instagram sent an empty media response. Check if this post is accessible in your browser without being logged-in. If it is not, then use --cookies-from-browser or --cookies for the authentication.'],
  ['login', 'ERROR: [Instagram] abc: Requested content is not available, rate-limit reached or login required. Use --cookies, --cookies-from-browser, --username and --password, --netrc-cmd, or --netrc (instagram) to provide account credentials'],
  ['login', 'ERROR: [Instagram] abc: Main webpage is locked behind the login page. Login required'],
  ['cookies', 'ERROR: Could not copy Chrome cookie database. See  https://github.com/yt-dlp/yt-dlp/issues/7271  for more info'],
  ['cookies', 'ERROR: Failed to decrypt with DPAPI. See  https://github.com/yt-dlp/yt-dlp/issues/10927  for more info'],
  ['limite', 'ERROR: [Instagram] abc: Unable to download JSON metadata: HTTP Error 429: Too Many Requests'],
  ['indisponivel', 'ERROR: [Instagram] abc: This content is not available. It may have been removed or is private'],
  ['indisponivel', 'ERROR: [Instagram] abc: Unable to download webpage: HTTP Error 404: Not Found'],
  ['rede', 'ERROR: [Instagram] abc: Unable to download webpage: <urlopen error [Errno 11001] getaddrinfo failed> (caused by URLError(gaierror(11001, \'getaddrinfo failed\')))'],
  ['rede', 'ERROR: [Instagram] abc: Unable to download webpage: The read operation timed out'],
  ['desatualizado', 'ERROR: [Instagram] abc: Unable to extract video info; please report this issue on  https://github.com/yt-dlp/yt-dlp/issues?q= , filling out the appropriate issue template. Confirm you are on the latest version using  yt-dlp -U'],
  ['desconhecido', 'ERROR: algo totalmente inesperado'],
  ['desconhecido', ''],
];

test('traduz erros do yt-dlp para português', () => {
  for (const [codigo, stderr] of CASOS) {
    const r = traduzirErroYtdlp(stderr);
    assert.equal(r.codigo, codigo, stderr);
    assert.ok(r.mensagem.length > 20);
    assert.doesNotMatch(r.mensagem, /ERROR|yt-dlp -U/);
  }
});

test('erro de login sugere Firefox, cookies.txt e upload, e avisa sobre o Chrome', () => {
  const { mensagem } = traduzirErroYtdlp(CASOS[0][1]);
  assert.match(mensagem, /Firefox/);
  assert.match(mensagem, /cookies\.txt/);
  assert.match(mensagem, /Enviar arquivo de vídeo/);
  assert.match(mensagem, /Chrome/);
});

test('argumentos: URL depois de "--", opções obrigatórias e cookies só de navegadores conhecidos', () => {
  const base = { url: 'https://www.instagram.com/reel/abc/', pastaSaida: path.join('tmp', 'x'), duracaoMaximaS: 600 };
  const args = argumentosDownload(base);
  assert.deepEqual(args.slice(-2), ['--', base.url]);
  for (const o of ['--no-playlist', '--socket-timeout', '--retries', '--merge-output-format']) assert.ok(args.includes(o), o);
  assert.ok(!args.includes('--cookies-from-browser'));

  const comFirefox = argumentosDownload({ ...base, navegadorCookies: 'firefox' });
  assert.equal(comFirefox[comFirefox.indexOf('--cookies-from-browser') + 1], 'firefox');

  const malicioso = argumentosDownload({ ...base, navegadorCookies: 'firefox; calc' });
  assert.ok(!malicioso.includes('--cookies-from-browser'));
});

test('escolhe o binário certo por sistema e arquitetura', () => {
  assert.equal(nomeDoBinario('win32', 'x64'), 'yt-dlp.exe');
  assert.equal(nomeDoBinario('darwin', 'arm64'), 'yt-dlp_macos');
  assert.equal(nomeDoBinario('linux', 'x64'), 'yt-dlp_linux');
  assert.equal(nomeDoBinario('linux', 'arm64'), 'yt-dlp_linux_aarch64');
  assert.throws(() => nomeDoBinario('aix', 'ppc64'));
});
