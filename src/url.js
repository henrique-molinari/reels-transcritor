const HOSTS = new Set(['instagram.com', 'www.instagram.com', 'instagr.am']);
const CAMINHO = /^\/(reel|reels|p|tv)\/[A-Za-z0-9_-]+\/?$/;

export const MSG_URL_INVALIDA =
  'Link inválido. Cole o link completo de um Reel do Instagram, por exemplo: https://www.instagram.com/reel/ABC123/';

/**
 * Valida um link do Instagram. Retorna { ok: true, url } com a URL limpa (sem query nem fragmento)
 * ou { ok: false, mensagem }.
 */
export function validarUrlInstagram(entrada) {
  if (typeof entrada !== 'string') return { ok: false, mensagem: MSG_URL_INVALIDA };
  const bruto = entrada.trim();
  // Espaços, aspas, ponto e vírgula, crases etc. no meio do texto nunca fazem parte de um link válido.
  if (!bruto || bruto.length > 500 || /[\s"'`;<>\\|$(){}^]/.test(bruto)) {
    return { ok: false, mensagem: MSG_URL_INVALIDA };
  }
  let u;
  try {
    u = new URL(bruto);
  } catch {
    return { ok: false, mensagem: MSG_URL_INVALIDA };
  }
  if (u.protocol !== 'https:') {
    return { ok: false, mensagem: 'O link precisa começar com https://. Copie o link direto do Instagram e tente de novo.' };
  }
  if (u.username || u.password || u.port || !HOSTS.has(u.hostname.toLowerCase())) {
    return { ok: false, mensagem: 'Só são aceitos links do Instagram (instagram.com ou instagr.am).' };
  }
  if (!CAMINHO.test(u.pathname)) {
    return { ok: false, mensagem: 'Esse link do Instagram não parece ser de um Reel ou post. Ele deve conter /reel/, /reels/, /p/ ou /tv/.' };
  }
  return { ok: true, url: `https://${u.hostname.toLowerCase()}${u.pathname}` };
}
