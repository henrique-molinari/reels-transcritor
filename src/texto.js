// Funções puras de texto: pós-processamento da fala, deduplicação do OCR e montagem do resultado.

/** Minúsculas, sem acentos, só letras/números e espaços simples. */
export function normalizar(s) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizarEspacos(s) {
  return s
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?…])/g, '$1')
    .trim();
}

// Frases que o Whisper costuma "inventar" em português em trechos de silêncio ou música.
const ALUCINACOES = [
  /legendas? (pela|por) (comunidade )?amara\.?org/,
  /legendas? (feitas? |geradas? )?(pela|por) .{0,40}/,
  /transcri[cç][aã]o (feita )?(pela|por) .{0,40}/,
  /obrigad[oa] (por|pela) (assistir|aten[cç][aã]o|ver)/,
  /inscreva-se( no canal)?/,
  /deixe? (o )?seu like/,
  /ative o sininho/,
  /amara\.org/,
  /www\.|https?:\/\//,
  /^\[?(m[uú]sica|aplausos|risos|sil[eê]ncio)\]?\.?$/,
  /^\.+$|^[♪♫\s]+$/,
];

export function ehAlucinacaoTipica(texto) {
  const t = texto.trim().toLowerCase();
  if (!t) return true;
  return ALUCINACOES.some((re) => re.test(t));
}

/**
 * Remove alucinações típicas. Um segmento suspeito só é removido se for curto
 * (≤ 8 palavras) ou se o áudio geral tiver pouca energia.
 * segmentos: [{ texto, inicio, fim }]
 */
export function filtrarAlucinacoes(segmentos, { poucaEnergia = false } = {}) {
  return segmentos.filter((s) => {
    const texto = s.texto.trim();
    if (!texto) return false;
    if (/^[♪♫\s.]+$/.test(texto)) return false;
    const curto = texto.split(/\s+/).length <= 8;
    return !((curto || poucaEnergia) && ehAlucinacaoTipica(texto));
  });
}

/** Colapsa 3 ou mais segmentos idênticos seguidos (comparação normalizada) em um só. */
export function colapsarRepeticoes(segmentos) {
  const saida = [];
  let i = 0;
  while (i < segmentos.length) {
    const chave = normalizar(segmentos[i].texto);
    let j = i + 1;
    while (j < segmentos.length && normalizar(segmentos[j].texto) === chave) j++;
    const repeticoes = j - i;
    if (repeticoes >= 3) saida.push({ ...segmentos[i], fim: segmentos[j - 1].fim });
    else saida.push(...segmentos.slice(i, j));
    i = j;
  }
  return saida;
}

/** Une segmentos em parágrafos, quebrando quando a pausa entre eles passa de `pausaS`. */
export function montarParagrafos(segmentos, pausaS = 1.5) {
  const paragrafos = [];
  let atual = [];
  let fimAnterior = null;
  for (const s of segmentos) {
    const pausa = fimAnterior != null && s.inicio != null ? s.inicio - fimAnterior : 0;
    if (atual.length && pausa > pausaS) {
      paragrafos.push(atual);
      atual = [];
    }
    atual.push(s.texto.trim());
    fimAnterior = s.fim ?? s.inicio ?? fimAnterior;
  }
  if (atual.length) paragrafos.push(atual);
  return paragrafos.map((p) => normalizarEspacos(p.join(' '))).filter(Boolean);
}

/** Pipeline completo de pós-processamento da fala. Retorna string (parágrafos separados por linha em branco). */
export function posProcessarFala(segmentos, opcoes = {}) {
  const limpos = segmentos.map((s) => ({ ...s, texto: normalizarEspacos(s.texto || '') }));
  const filtrados = colapsarRepeticoes(filtrarAlucinacoes(limpos, opcoes));
  return montarParagrafos(filtrados).join('\n\n');
}

// ---------- OCR ----------

/** Similaridade 0..1 baseada na distância de Levenshtein entre textos normalizados. */
export function similaridade(a, b) {
  const x = normalizar(a);
  const y = normalizar(b);
  if (x === y) return 1;
  if (!x.length || !y.length) return 0;
  let anterior = Array.from({ length: y.length + 1 }, (_, k) => k);
  for (let i = 1; i <= x.length; i++) {
    const linha = [i];
    for (let j = 1; j <= y.length; j++) {
      const custo = x[i - 1] === y[j - 1] ? 0 : 1;
      linha[j] = Math.min(anterior[j] + 1, linha[j - 1] + 1, anterior[j - 1] + custo);
    }
    anterior = linha;
  }
  return 1 - anterior[y.length] / Math.max(x.length, y.length);
}

/** Uma linha de OCR é útil se tiver ≥ 3 caracteres e maioria de letras. */
export function linhaOcrValida(texto) {
  const t = texto.trim();
  if (t.length < 3) return false;
  const semEspaco = t.replace(/\s/g, '');
  const letras = (semEspaco.match(/\p{L}/gu) || []).length;
  return letras / semEspaco.length > 0.5 && letras >= 2;
}

/**
 * Remove duplicatas exatas e aproximadas, preservando a ordem da primeira aparição.
 * Se a nova versão for parecida mas mais longa (texto ainda aparecendo na tela), substitui a anterior.
 */
export function deduplicarLinhas(linhas, limiar = 0.8) {
  const unicas = [];
  for (const bruta of linhas) {
    const linha = normalizarEspacos(bruta);
    if (!normalizar(linha)) continue;
    const idx = unicas.findIndex((u) => similaridade(u, linha) >= limiar || contemNormalizado(u, linha));
    if (idx === -1) unicas.push(linha);
    else if (normalizar(linha).length > normalizar(unicas[idx]).length) unicas[idx] = linha;
  }
  return unicas;
}

function contemNormalizado(a, b) {
  const x = normalizar(a);
  const y = normalizar(b);
  return x.length >= 6 && y.length >= 6 && (x.includes(y) || y.includes(x)) && Math.min(x.length, y.length) / Math.max(x.length, y.length) > 0.6;
}

// ---------- Resultado ----------

export const SEM_CONTEUDO = 'Nenhuma fala ou texto detectado neste vídeo.';

/** Monta o texto final exibido na caixa de texto. */
export function montarTextoFinal({ fala = '', linhasTela = [] } = {}) {
  const partes = [];
  const falaLimpa = fala.trim();
  const tela = linhasTela.map((l) => l.trim()).filter(Boolean);
  if (falaLimpa) partes.push(`FALA\n${falaLimpa}`);
  if (tela.length) partes.push(`TEXTO NA TELA\n${tela.join('\n')}`);
  return partes.length ? partes.join('\n\n') : SEM_CONTEUDO;
}

export function contarPalavras(texto) {
  return (texto.match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu) || []).length;
}
