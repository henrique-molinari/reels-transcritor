import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarUrlInstagram } from '../src/url.js';

test('aceita links válidos e remove query e fragmento', () => {
  const casos = {
    'https://www.instagram.com/reel/C5tO5mZuQ2t/': 'https://www.instagram.com/reel/C5tO5mZuQ2t/',
    'https://www.instagram.com/reel/C5tO5mZuQ2t/?igsh=abc123&utm_source=ig': 'https://www.instagram.com/reel/C5tO5mZuQ2t/',
    'https://instagram.com/reels/abc_DEF-1': 'https://instagram.com/reels/abc_DEF-1',
    'https://www.instagram.com/p/XYZ123/#comentarios': 'https://www.instagram.com/p/XYZ123/',
    'https://instagr.am/tv/AbC/': 'https://instagr.am/tv/AbC/',
    '  https://WWW.Instagram.com/reel/Abc/  ': 'https://www.instagram.com/reel/Abc/',
  };
  for (const [entrada, esperado] of Object.entries(casos)) {
    const r = validarUrlInstagram(entrada);
    assert.equal(r.ok, true, entrada);
    assert.equal(r.url, esperado);
  }
});

test('rejeita esquemas, hosts e caminhos inválidos', () => {
  const invalidos = [
    '', '   ', null, undefined, 42, {},
    'http://www.instagram.com/reel/abc/',
    'ftp://instagram.com/reel/abc/',
    'www.instagram.com/reel/abc/',
    'https://instagram.com.evil.com/reel/abc/',
    'https://evil.com/instagram.com/reel/abc/',
    'https://evilinstagram.com/reel/abc/',
    'https://m.instagram.com/reel/abc/',
    'https://instagram.com@evil.com/reel/abc/',
    'https://user:senha@instagram.com/reel/abc/',
    'https://instagram.com:8080/reel/abc/',
    'https://www.instagram.com/',
    'https://www.instagram.com/usuario/',
    'https://www.instagram.com/stories/usuario/123/',
    'https://www.instagram.com/reel/',
    'https://www.instagram.com/reel/abc/../../etc/passwd',
    'https://www.youtube.com/watch?v=jNQXAC9IVRw',
    'https://www.instagram.com/reel/' + 'a'.repeat(600),
  ];
  for (const u of invalidos) {
    const r = validarUrlInstagram(u);
    assert.equal(r.ok, false, String(u));
    assert.match(r.mensagem, /[ãçéí]|link|Instagram/i, 'mensagem em português');
  }
});

test('rejeita tentativas de injeção', () => {
  const ataques = [
    'https://www.instagram.com/reel/abc/"; rm -rf /',
    "https://www.instagram.com/reel/abc/' && calc",
    'https://www.instagram.com/reel/abc/;ls',
    'https://www.instagram.com/reel/abc/ --exec calc',
    'https://www.instagram.com/reel/abc/`whoami`',
    'https://www.instagram.com/reel/abc/$(whoami)',
    'https://www.instagram.com/reel/abc/|calc',
    'https://www.instagram.com/reel/abc/\n--exec=calc',
    'https://www.instagram.com/reel/abc%20--exec/',
    'https://www.instagram.com/reel/abc%3Bls/',
    '--exec calc https://www.instagram.com/reel/abc/',
    'https://www.instagram.com/reel/<script>/',
  ];
  for (const u of ataques) assert.equal(validarUrlInstagram(u).ok, false, u);
});
