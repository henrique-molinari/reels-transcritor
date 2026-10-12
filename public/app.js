const $ = (id) => document.getElementById(id);

const el = {
  form: $('form-url'),
  url: $('url'),
  btn: $('btn-transcrever'),
  ocr: $('ocr'),
  cookies: $('cookies'),
  arquivo: $('arquivo'),
  dropzone: $('dropzone'),
  avisoModelo: $('aviso-modelo'),
  avisoModeloTexto: $('aviso-modelo-texto'),
  erro: $('erro'),
  erroTexto: $('erro-texto'),
  progresso: $('progresso'),
  tituloProgresso: $('titulo-progresso'),
  barra: document.querySelector('.barra'),
  barraPreenchida: $('barra-preenchida'),
  percentual: $('percentual'),
  etapas: $('etapas'),
  status: $('status'),
  resultado: $('resultado'),
  texto: $('texto'),
  contador: $('contador'),
  copiar: $('btn-copiar'),
  copiarTexto: $('btn-copiar-texto'),
};

const ORDEM = ['download', 'audio', 'fala', 'ocr', 'pronto'];
const ETAPA_VISUAL = { fila: null, download: 'download', audio: 'audio', modelo: 'fala', fala: 'fala', ocr: 'ocr', pronto: 'pronto' };

let ocupado = false;
let fonte = null;

// ---------- Estado do modelo ----------

async function verificarSaude() {
  try {
    const r = await fetch('/api/health');
    const s = await r.json();
    const m = s.modelo || {};
    if (m.status === 'preparando') {
      const extra = m.progressoDownload > 0 && m.progressoDownload < 100 ? ` — download ${m.progressoDownload}%` : '';
      el.avisoModeloTexto.textContent = `Preparando o modelo de voz (só na primeira vez)${extra}`;
      el.avisoModelo.hidden = false;
    } else if (m.status === 'erro') {
      el.avisoModeloTexto.textContent = 'Não foi possível preparar o modelo de voz. Verifique a internet e reinicie o programa.';
      el.avisoModelo.hidden = false;
    } else {
      el.avisoModelo.hidden = true;
    }
    if (!verificarSaude.qualidadeAplicada && s.qualidadePadrao) {
      const radio = document.querySelector(`input[name="qualidade"][value="${s.qualidadePadrao}"]`);
      if (radio) radio.checked = true;
      verificarSaude.qualidadeAplicada = true;
    }
    if (m.status !== 'pronto') setTimeout(verificarSaude, 2000);
  } catch {
    setTimeout(verificarSaude, 4000);
  }
}

// ---------- UI ----------

function atualizarBotao() {
  el.btn.disabled = ocupado || el.url.value.trim() === '';
}

function mostrarErro(msg) {
  el.erroTexto.textContent = msg;
  el.erro.hidden = false;
}

function limparErro() {
  el.erro.hidden = true;
  el.erroTexto.textContent = '';
}

function definirOcupado(v) {
  ocupado = v;
  el.url.readOnly = v;
  el.arquivo.disabled = v;
  el.dropzone.setAttribute('aria-disabled', String(v));
  atualizarBotao();
}

function iniciarProgresso({ porArquivo, ocr }) {
  el.resultado.hidden = true;
  el.progresso.hidden = false;
  el.etapas.querySelector('[data-etapa="download"] .etapa-nome').textContent = porArquivo ? 'Enviando arquivo' : 'Baixando vídeo';
  for (const li of el.etapas.children) li.className = '';
  if (!ocr) el.etapas.querySelector('[data-etapa="ocr"]').className = 'pulada';
  definirPercentual(0);
  el.status.textContent = 'Iniciando...';
  el.tituloProgresso.textContent = 'Processando';
}

function definirPercentual(p) {
  const v = Math.max(0, Math.min(100, Math.round(p)));
  el.barraPreenchida.style.width = `${v}%`;
  el.percentual.textContent = `${v}%`;
  el.barra.setAttribute('aria-valuenow', String(v));
}

function marcarEtapa(etapa) {
  const visual = ETAPA_VISUAL[etapa];
  if (!visual) return;
  const idx = ORDEM.indexOf(visual);
  ORDEM.forEach((nome, i) => {
    const li = el.etapas.querySelector(`[data-etapa="${nome}"]`);
    if (li.classList.contains('pulada')) return;
    li.className = i < idx || (nome === 'pronto' && etapa === 'pronto') ? 'feita' : i === idx ? 'ativa' : '';
  });
}

function contarPalavras(t) {
  return (t.match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu) || []).length;
}

function atualizarContador() {
  const n = contarPalavras(el.texto.value);
  el.contador.textContent = `${n} ${n === 1 ? 'palavra' : 'palavras'}`;
}

function mostrarResultado({ texto }) {
  el.texto.value = texto;
  atualizarContador();
  el.resultado.hidden = false;
  el.resultado.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- Fluxo ----------

function acompanhar(jobId) {
  fonte?.close();
  fonte = new EventSource(`/api/jobs/${encodeURIComponent(jobId)}/events`);
  fonte.addEventListener('progresso', (ev) => {
    const d = JSON.parse(ev.data);
    marcarEtapa(d.etapa);
    if (typeof d.percentual === 'number') definirPercentual(d.percentual);
    el.status.textContent = d.mensagem || '';
  });
  fonte.addEventListener('resultado', (ev) => {
    fonte.close();
    marcarEtapa('pronto');
    definirPercentual(100);
    el.status.textContent = 'Pronto!';
    el.tituloProgresso.textContent = 'Concluído';
    mostrarResultado(JSON.parse(ev.data));
    definirOcupado(false);
  });
  fonte.addEventListener('erro', (ev) => {
    fonte.close();
    // Evento "erro" do servidor tem dados; erro de conexão do EventSource não.
    let msg = 'A conexão com o programa caiu. Verifique se a janela do terminal continua aberta e tente de novo.';
    if (ev.data) msg = JSON.parse(ev.data).mensagem;
    el.progresso.hidden = true;
    mostrarErro(msg);
    definirOcupado(false);
  });
  fonte.onerror = () => {
    if (fonte.readyState === EventSource.CLOSED && ocupado) {
      el.progresso.hidden = true;
      mostrarErro('A conexão com o programa caiu. Verifique se a janela do terminal continua aberta e tente de novo.');
      definirOcupado(false);
    }
  };
}

function opcoes() {
  return {
    ocr: el.ocr.checked,
    qualidade: document.querySelector('input[name="qualidade"]:checked')?.value || 'maxima',
  };
}

async function transcreverUrl() {
  const url = el.url.value.trim();
  if (!url || ocupado) return;
  limparErro();
  definirOcupado(true);
  const op = opcoes();
  iniciarProgresso({ porArquivo: false, ocr: op.ocr });
  try {
    const r = await fetch('/api/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, ...op, navegadorCookies: el.cookies.value }),
    });
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(corpo.erro || 'Não foi possível iniciar a transcrição. Tente de novo.');
    acompanhar(corpo.jobId);
  } catch (e) {
    el.progresso.hidden = true;
    mostrarErro(e instanceof TypeError ? 'Não foi possível falar com o programa. Verifique se ele continua aberto no terminal.' : e.message);
    definirOcupado(false);
  }
}

const EXTENSOES = ['.mp4', '.mov', '.webm', '.mkv', '.m4a', '.mp3'];

function transcreverArquivo(arquivo) {
  if (!arquivo || ocupado) return;
  limparErro();
  const nome = arquivo.name.toLowerCase();
  if (!EXTENSOES.some((ext) => nome.endsWith(ext))) {
    return mostrarErro('Formato não suportado. Envie um arquivo mp4, mov, webm, mkv, m4a ou mp3.');
  }
  if (arquivo.size > 300 * 1024 * 1024) {
    return mostrarErro('O arquivo passa do limite de 300 MB. Envie um vídeo menor ou corte o trecho que interessa.');
  }
  definirOcupado(true);
  const op = opcoes();
  iniciarProgresso({ porArquivo: true, ocr: op.ocr });
  marcarEtapa('download');

  const dados = new FormData();
  dados.append('ocr', String(op.ocr));
  dados.append('qualidade', op.qualidade);
  dados.append('arquivo', arquivo);

  // XMLHttpRequest para mostrar o progresso do envio.
  const xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/transcribe-file');
  xhr.upload.onprogress = (e) => {
    if (e.lengthComputable) {
      definirPercentual((e.loaded / e.total) * 12);
      el.status.textContent = `Enviando arquivo... ${Math.round((e.loaded / e.total) * 100)}%`;
    }
  };
  xhr.onload = () => {
    let corpo = {};
    try { corpo = JSON.parse(xhr.responseText); } catch { /* resposta vazia */ }
    if (xhr.status >= 200 && xhr.status < 300 && corpo.jobId) return acompanhar(corpo.jobId);
    el.progresso.hidden = true;
    mostrarErro(corpo.erro || 'Não foi possível enviar o arquivo. Tente de novo.');
    definirOcupado(false);
  };
  xhr.onerror = () => {
    el.progresso.hidden = true;
    mostrarErro('Não foi possível enviar o arquivo. Verifique se o programa continua aberto no terminal.');
    definirOcupado(false);
  };
  xhr.send(dados);
  el.arquivo.value = '';
}

// ---------- Copiar ----------

let timerCopiado;
async function copiar() {
  const texto = el.texto.value; // sempre o conteúdo atual, inclusive se o usuário editou
  let ok = false;
  try {
    await navigator.clipboard.writeText(texto);
    ok = true;
  } catch {
    const inicio = el.texto.selectionStart;
    const fim = el.texto.selectionEnd;
    el.texto.focus();
    el.texto.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    el.texto.setSelectionRange(inicio, fim);
  }
  if (!ok) return mostrarErro('Não foi possível copiar automaticamente. Selecione o texto (Ctrl+A) e copie com Ctrl+C.');
  el.copiarTexto.textContent = 'Copiado!';
  el.copiar.classList.add('copiado');
  clearTimeout(timerCopiado);
  timerCopiado = setTimeout(() => {
    el.copiarTexto.textContent = 'Copiar texto';
    el.copiar.classList.remove('copiado');
  }, 2000);
}

// ---------- Eventos ----------

el.url.addEventListener('input', atualizarBotao);
el.form.addEventListener('submit', (e) => {
  e.preventDefault();
  transcreverUrl();
});
el.arquivo.addEventListener('change', () => transcreverArquivo(el.arquivo.files[0]));
for (const tipo of ['dragenter', 'dragover']) {
  el.dropzone.addEventListener(tipo, (e) => {
    e.preventDefault();
    if (!ocupado) el.dropzone.classList.add('arrastando');
  });
}
for (const tipo of ['dragleave', 'drop']) el.dropzone.addEventListener(tipo, () => el.dropzone.classList.remove('arrastando'));
el.dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  transcreverArquivo(e.dataTransfer.files[0]);
});
// Evita que soltar um arquivo fora da área abra o vídeo no navegador.
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());
el.texto.addEventListener('input', atualizarContador);
el.copiar.addEventListener('click', copiar);

atualizarBotao();
verificarSaude();
