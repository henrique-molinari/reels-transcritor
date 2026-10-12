import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  filtrarAlucinacoes, colapsarRepeticoes, montarParagrafos, posProcessarFala,
  deduplicarLinhas, linhaOcrValida, similaridade, montarTextoFinal, contarPalavras, SEM_CONTEUDO,
} from '../src/texto.js';
import { parseDuracao, parseVolume } from '../src/ffmpeg.js';

const seg = (texto, inicio, fim) => ({ texto, inicio, fim });

test('remove alucinações típicas curtas e mantém fala real', () => {
  const r = filtrarAlucinacoes([
    seg('Bom dia, hoje vou mostrar uma receita.', 0, 3),
    seg(' Legendas pela comunidade Amara.org', 3, 5),
    seg('Obrigado por assistir!', 5, 6),
    seg('Inscreva-se no canal', 6, 7),
    seg('♪ ♪', 7, 8),
    seg('Obrigado.', 8, 9), // fala legítima comum no fim de um Reel
  ]);
  assert.deepEqual(r.map((s) => s.texto), ['Bom dia, hoje vou mostrar uma receita.', 'Obrigado.']);
});

test('frase longa com termo suspeito só sai quando o áudio tem pouca energia', () => {
  const longo = seg('Então pessoal, obrigado por assistir até aqui porque isso é muito importante para todo mundo', 0, 6);
  assert.equal(filtrarAlucinacoes([longo]).length, 1);
  assert.equal(filtrarAlucinacoes([longo], { poucaEnergia: true }).length, 0);
});

test('colapsa 3+ segmentos idênticos seguidos, mas não 2', () => {
  const r = colapsarRepeticoes([
    seg('Olá.', 0, 1), seg('Isso é bom.', 1, 2), seg('isso é bom', 2, 3), seg('Isso é bom!', 3, 4), seg('Fim.', 4, 5),
  ]);
  assert.deepEqual(r.map((s) => s.texto), ['Olá.', 'Isso é bom.', 'Fim.']);
  assert.equal(r[1].fim, 4);
  const dois = colapsarRepeticoes([seg('Sim.', 0, 1), seg('Sim.', 1, 2)]);
  assert.equal(dois.length, 2);
});

test('quebra parágrafo em pausas maiores que 1,5 s e normaliza espaços', () => {
  const p = montarParagrafos([
    seg('  Primeira   frase .', 0, 2), seg('Segunda frase.', 2.5, 4), seg('Depois da pausa.', 6, 8), seg('Fim', null, null),
  ]);
  assert.deepEqual(p, ['Primeira frase. Segunda frase.', 'Depois da pausa. Fim']);
});

test('pós-processamento completo não deixa timestamps', () => {
  const t = posProcessarFala([seg(' Oi gente.', 0, 1), seg('Legendas pela comunidade Amara.org', 1, 2), seg('Tchau.', 4, 5)]);
  assert.equal(t, 'Oi gente.\n\nTchau.');
  assert.doesNotMatch(t, /\d+:\d+|\[\d/);
});

test('OCR: filtra linhas ruins', () => {
  assert.equal(linhaOcrValida('Educação financeira'), true);
  assert.equal(linhaOcrValida('ab'), false);
  assert.equal(linhaOcrValida('|||--__'), false);
  assert.equal(linhaOcrValida('1234 5678'), false);
  assert.equal(linhaOcrValida('3 hábitos'), true);
});

test('OCR: remove duplicatas exatas e aproximadas preservando a ordem', () => {
  const r = deduplicarLinhas([
    'Educação financeira', 'EDUCACAO FINANCEIRA', 'Educaçao  financeíra', 'Ação e decisão já!',
    'Educação financeira', 'Acao e decisao ja', 'Terceira linha nova', 'Ação e decisão já! Agora',
  ]);
  assert.deepEqual(r, ['Educação financeira', 'Ação e decisão já! Agora', 'Terceira linha nova']);
});

test('similaridade ignora acentos e maiúsculas', () => {
  assert.equal(similaridade('AÇÃO', 'acao'), 1);
  assert.ok(similaridade('Educação financeira', 'Educacao finance1ra') > 0.9);
  assert.ok(similaridade('gato', 'cachorro') < 0.5);
});

test('monta o texto final no formato exato', () => {
  assert.equal(
    montarTextoFinal({ fala: 'Parágrafo um.\n\nParágrafo dois.', linhasTela: ['Linha A', 'Linha B'] }),
    'FALA\nParágrafo um.\n\nParágrafo dois.\n\nTEXTO NA TELA\nLinha A\nLinha B',
  );
  assert.equal(montarTextoFinal({ fala: 'Só fala.', linhasTela: [] }), 'FALA\nSó fala.');
  assert.equal(montarTextoFinal({ fala: '', linhasTela: ['Só tela'] }), 'TEXTO NA TELA\nSó tela');
  assert.equal(montarTextoFinal({ fala: '  ', linhasTela: [' '] }), SEM_CONTEUDO);
  assert.equal(SEM_CONTEUDO, 'Nenhuma fala ou texto detectado neste vídeo.');
});

test('conta palavras com acentos e hífens', () => {
  assert.equal(contarPalavras('Olá, mundo! Guarda-chuva e 3 reais.'), 6);
  assert.equal(contarPalavras(''), 0);
});

test('lê duração e volume da saída do ffmpeg', () => {
  assert.equal(parseDuracao('  Duration: 00:01:05.50, start: 0.000000, bitrate: 1 kb/s'), 65.5);
  assert.equal(parseDuracao('sem duração'), null);
  assert.deepEqual(parseVolume('[Parsed_volumedetect_0] mean_volume: -23.4 dB\n[Parsed_volumedetect_0] max_volume: -2.0 dB'), { mediaDb: -23.4, maxDb: -2 });
  assert.deepEqual(parseVolume('mean_volume: -inf dB\nmax_volume: -inf dB'), { mediaDb: -Infinity, maxDb: -Infinity });
});
