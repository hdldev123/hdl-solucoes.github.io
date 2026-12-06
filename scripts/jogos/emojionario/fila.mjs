#!/usr/bin/env node
// Gancho da fila do Emojionário (docs/jogos/emojionario/PLANO.md, seção 6).
//
//   CSV (curadoria) → regras → fila → relatório → api/_lib/jogos/emojionario/fila.gerada.js (cifrado)
//
// Uso: npm run jogos:fila -- emojionario [--rascunho] [--csv=] [--saida=] [--relatorio=] [--forcar] [--verificar]
// O terminal nunca mostra conteúdo: as mensagens citam linha, coluna e posição do símbolo, nunca o símbolo.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { lerCsv as lerCsvGenerico } from '../disco-de-ouro/csv.mjs';
import { executarFilaDiaria } from '../fila-base.mjs';
import { ordenarComChave } from '../ordem.mjs';
import { CATEGORIAS } from '../../../src/jogos/emojionario/regras.js';
import { normalizar, validarFila } from '../../../api/_lib/jogos/emojionario/validar-fila.js';

const SLUG = 'emojionario';
const COLUNAS = ['id', 'dia', 'categoria', 'emojis', 'emojis_extra', 'resposta', 'opcao_1', 'opcao_2', 'opcao_3', 'opcao_4', 'porque', 'revisado'];
const MAX_DIA = 400;
const MIN_DIAS_FINAL = 30;

/**
 * Pontos de código de emoji do Unicode 13.0 em diante (EM-05), do emoji-data.txt. Mais novo que o Emoji 12.1, que é o
 * que Android 10 e Windows 10 (1903 em diante) mostram. Faixas [início, fim].
 */
export const EMOJI_NOVOS_DEMAIS = Object.freeze([
  [0x1fa70, 0x1faff], // bloco inteiro; abaixo, as exceções do Emoji 12
  [0x1f6d6, 0x1f6df], [0x1f6fb, 0x1f6ff], [0x1f7ec, 0x1f7ff], [0x1f90c, 0x1f90c], [0x1f972, 0x1f972],
  [0x1f977, 0x1f979], [0x1f9a3, 0x1f9a4], [0x1f9ab, 0x1f9ad], [0x1f9cb, 0x1f9cc], [0x26a7, 0x26a7],
]);
// Faixas inteiras negadas (também as vazias no Emoji 12.1): um ponto novo que o Node reconhece não passa por um buraco da lista.

/** Apertar a mão (1F91D) e beijo/casal com coração (1F48F, 1F491) com tom de pele são do Emoji 13.1/14. */
const BASES_COM_TOM_NOVO = Object.freeze([0x1f91d, 0x1f48f, 0x1f491]);
const ehTom = (/** @type {number} */ cp) => cp >= 0x1f3fb && cp <= 0x1f3ff;
/** @param {number[]} cps */
const temTomNovo = (cps) => cps.some((cp, i) => BASES_COM_TOM_NOVO.includes(cp) && ehTom(cps[i + 1] ?? 0));
/** Emojis do Emoji 12 dentro do bloco 1FA70–1FAFF. */
const EMOJI_12_NO_BLOCO = Object.freeze([[0x1fa70, 0x1fa73], [0x1fa78, 0x1fa7a], [0x1fa80, 0x1fa82], [0x1fa90, 0x1fa95]]);

/** @param {number} cp @param {readonly (readonly number[])[]} faixas */
const emFaixa = (cp, faixas) => faixas.some(([a, b]) => cp >= a && cp <= b);
/** @param {number} cp */
export const ehEmojiNovoDemais = (cp) => emFaixa(cp, EMOJI_NOVOS_DEMAIS) && !emFaixa(cp, EMOJI_12_NO_BLOCO);
/** @param {number} cp */
const ehBandeira = (cp) => (cp >= 0x1f1e6 && cp <= 0x1f1ff) || (cp >= 0xe0020 && cp <= 0xe007f);

const SEGMENTADOR = new Intl.Segmenter('pt', { granularity: 'grapheme' });
const RE_RGI = new RegExp('^\\p{RGI_Emoji}$', 'v');
const FE0F = '\uFE0F';

/**
 * Acrescenta U+FE0F aos caracteres com apresentação de texto que vieram sem o seletor (passo 2 do PLANO).
 * Não acrescenta antes de um modificador de tom de pele.
 * @param {string} grafema
 */
function qualificar(grafema) {
  const cps = [...grafema];
  let saida = '';
  cps.forEach((c, i) => {
    saida += c;
    const proximo = cps[i + 1];
    if (/^\p{Emoji}$/u.test(c) && !/^\p{Emoji_Presentation}$/u.test(c) && proximo !== FE0F && !(proximo && /^\p{Emoji_Modifier}$/u.test(proximo))) saida += FE0F;
  });
  return saida;
}

/**
 * Confere uma sequência de emojis. Devolve os problemas por posição (sem o símbolo), o texto normalizado e a contagem.
 * @param {string} texto
 * @returns {{ erros: string[], avisos: string[], normalizado: string, total: number, simbolos: string[] }}
 */
export function conferirEmojis(texto) {
  /** @type {string[]} */ const erros = [];
  /** @type {string[]} */ const avisos = [];
  const aparado = texto.trim();
  if (/[^\S ]/.test(aparado) || /  /.test(aparado)) erros.push('espaço que não é simples (use no máximo um espaço entre os emojis)');
  let posicao = 0;
  const partes = [];
  /** @type {string[]} */ const simbolos = [];
  for (const { segment } of SEGMENTADOR.segment(aparado)) {
    if (segment === ' ') {
      partes.push(' ');
      continue;
    }
    posicao += 1;
    const g = qualificar(segment);
    const cps = [...g].map((c) => /** @type {number} */ (c.codePointAt(0)));
    partes.push(g);
    simbolos.push(g.replace(/\uFE0F/g, ''));
    if (cps.some(ehBandeira)) erros.push(`o ${posicao}º símbolo é uma bandeira, que não aparece em todos os aparelhos`);
    else if (cps.some(ehEmojiNovoDemais) || temTomNovo(cps)) erros.push(`o ${posicao}º símbolo é de uma versão de emoji nova demais`);
    else if (!RE_RGI.test(g)) erros.push(`o ${posicao}º símbolo não é um emoji reconhecido`);
    else if (cps.includes(0x200d)) avisos.push(`o ${posicao}º símbolo usa sequência com ZWJ: conferir em Android antigo e no Windows 10`);
  }
  return { erros, avisos, normalizado: partes.join(''), total: posicao, simbolos };
}

/** Sequência sem FE0F e sem espaço, para comparar com o exemplo. @param {string} s */
const chaveDeEmojis = (s) => s.replace(/[\uFE0F ]/g, '');

/** @param {string[]} opcoes @param {string} emojis */
const itens = (opcoes, emojis) => [...opcoes.map((o) => `texto:${normalizar(o)}`), `emojis:${chaveDeEmojis(emojis)}`];

/** Lê o CSV: um objeto por linha, com o número da linha do arquivo. @param {string} texto */
function lerCsv(texto) {
  /** @type {string[]} */ const erros = [];
  let bruto;
  try {
    bruto = lerCsvGenerico(texto);
  } catch (e) {
    return { linhas: [], erros: [`CSV inválido: ${/** @type {Error} */ (e).message.replace(/^CSV: /, '')}`] };
  }
  const falta = COLUNAS.filter((c) => !bruto.cabecalho.includes(c));
  if (falta.length) return { linhas: [], erros: [`cabeçalho sem a(s) coluna(s) obrigatória(s): ${falta.join(', ')}`] };
  const linhas = bruto.linhas.map(({ numero, valores: v }) => {
    const t = (/** @type {string} */ c) => (v[c] ?? '').trim();
    return {
      numero, id: t('id'), dia: t('dia'), categoria: t('categoria'), emojis: t('emojis'), extra: t('emojis_extra'), resposta: t('resposta'),
      opcoes: [t('opcao_1'), t('opcao_2'), t('opcao_3'), t('opcao_4')], porque: t('porque'), revisado: t('revisado').toLowerCase(),
    };
  });
  if (!linhas.length) erros.push('o CSV não tem nenhuma linha');
  return { linhas, erros };
}

/**
 * @param {any[]} linhas
 * @param {{ modo: 'final' | 'parcial', chavesExemplo: string[] }} ctx
 */
function validarLinhas(linhas, { modo, chavesExemplo }) {
  /** @type {string[]} */ const erros = [];
  /** @type {string[]} */ const avisos = [];
  const exemplo = new Set(chavesExemplo);
  const ids = new Set();
  const diasVistos = new Set();
  const respostas = new Map();
  const sequencias = new Map();
  for (const l of linhas) {
    const e = (/** @type {string} */ coluna, /** @type {string} */ m) => erros.push(`linha ${l.numero}, coluna ${coluna}: ${m}`);
    const a = (/** @type {string} */ coluna, /** @type {string} */ m) => avisos.push(`linha ${l.numero}, coluna ${coluna}: ${m}`);
    if (!/^\d+$/.test(l.id) || Number(l.id) < 1) e('id', 'deve ser inteiro a partir de 1');
    else if (ids.has(Number(l.id))) e('id', 'repetido');
    else ids.add(Number(l.id));
    l.reserva = l.dia === '';
    if (!l.reserva) {
      if (!/^\d+$/.test(l.dia) || Number(l.dia) < 1 || Number(l.dia) > MAX_DIA) e('dia', `deve ser vazio (reserva) ou inteiro de 1 a ${MAX_DIA}`);
      else if (diasVistos.has(Number(l.dia))) e('dia', 'repetido');
      else diasVistos.add(Number(l.dia));
      l.diaNumero = Number(l.dia);
    }
    if (!CATEGORIAS.includes(l.categoria)) e('categoria', `deve ser uma de: ${CATEGORIAS.join(', ')}`);
    /** @type {Record<string, ReturnType<typeof conferirEmojis>>} */ const conferidos = {};
    for (const [coluna, texto, min, max, avisoAcima] of /** @type {[string, string, number, number, number][]} */ ([
      ['emojis', l.emojis, 2, 10, 8], ['emojis_extra', l.extra, 1, 6, 6],
    ])) {
      if (!texto) {
        e(coluna, 'vazio');
        continue;
      }
      const r = conferirEmojis(texto);
      conferidos[coluna] = r;
      r.erros.forEach((m) => e(coluna, m));
      r.avisos.forEach((m) => a(coluna, m));
      if (!r.erros.length && (r.total < min || r.total > max)) e(coluna, `deve ter de ${min} a ${max} emojis (tem ${r.total})`);
      else if (r.total > avisoAcima) a(coluna, `tem ${r.total} emojis (acima de ${avisoAcima})`);
    }
    if (conferidos.emojis && conferidos.emojis_extra && !conferidos.emojis.erros.length && !conferidos.emojis_extra.erros.length) {
      const base = new Set(conferidos.emojis.simbolos);
      if (conferidos.emojis_extra.simbolos.some((c) => base.has(c))) a('emojis_extra', 'repete símbolo de emojis');
    }
    l.opcoes.forEach((/** @type {string} */ o, /** @type {number} */ i) => {
      if (o.length < 1 || o.length > 60) e(`opcao_${i + 1}`, 'deve ter de 1 a 60 caracteres');
      else if (o.length > 41) a(`opcao_${i + 1}`, 'tem mais de 41 caracteres (pode quebrar em 3 linhas no celular)');
    });
    if (new Set(l.opcoes.map(normalizar)).size !== 4) e('opcao_1 a opcao_4', 'devem ser distintas depois de normalizar');
    const casam = l.opcoes.filter((/** @type {string} */ o) => o === l.resposta).length;
    if (casam !== 1) e('resposta', casam === 0 ? 'não é igual a nenhuma das 4 opções' : 'é igual a mais de uma opção');
    if (l.porque.length < 1 || l.porque.length > 300) e('porque', 'deve ter de 1 a 300 caracteres');
    else if (l.porque.length > 200) a('porque', 'tem mais de 200 caracteres');
    if (l.revisado !== 'sim' && l.revisado !== 'nao') e('revisado', 'deve ser sim ou nao');
    else if (l.revisado !== 'sim' && modo === 'final') (l.reserva ? a : e)('revisado', l.reserva ? 'reserva ainda não revisada' : 'o modo final exige sim');
    const chaveResposta = normalizar(l.resposta);
    if (chaveResposta) {
      if (respostas.has(chaveResposta)) e('resposta', `repete a da linha ${respostas.get(chaveResposta)}`);
      else respostas.set(chaveResposta, l.numero);
    }
    const chaveSeq = chaveDeEmojis(l.emojis);
    if (chaveSeq) {
      if (sequencias.has(chaveSeq)) e('emojis', `repete a sequência da linha ${sequencias.get(chaveSeq)}`);
      else sequencias.set(chaveSeq, l.numero);
    }
    if (l.opcoes.some((/** @type {string} */ o) => exemplo.has(`texto:${normalizar(o)}`))) e('opcao_1 a opcao_4', 'repete opção da fila de exemplo pública; troque o item');
    if (exemplo.has(`emojis:${chaveDeEmojis(l.emojis)}`)) e('emojis', 'repete a sequência da fila de exemplo pública; troque o item');
  }
  // Opção que é a resposta de outro item: o jogador pode achar que é a certa de hoje.
  for (const l of linhas) {
    l.opcoes.forEach((/** @type {string} */ o, /** @type {number} */ i) => {
      const dono = respostas.get(normalizar(o));
      if (dono !== undefined && dono !== l.numero) avisos.push(`linha ${l.numero}, coluna opcao_${i + 1}: é a resposta da linha ${dono}`);
    });
  }
  const ordenadas = linhas.filter((l) => !l.reserva && l.diaNumero !== undefined).sort((x, y) => x.diaNumero - y.diaNumero);
  let lacuna = false;
  ordenadas.forEach((l, i) => {
    if (!lacuna && l.diaNumero !== i + 1) {
      lacuna = true;
      erros.push(`linha ${l.numero}, coluna dia: lacuna na sequência (esperado o dia ${i + 1})`);
    }
    if (i >= 2 && [1, 2].every((k) => ordenadas[i - k].categoria === l.categoria)) {
      avisos.push(`linha ${l.numero}, coluna categoria: a mesma categoria em 3 dias seguidos`);
    }
  });
  if (modo === 'final' && ordenadas.length < MIN_DIAS_FINAL) erros.push(`o modo final precisa de pelo menos ${MIN_DIAS_FINAL} dias (tem ${ordenadas.length})`);
  return { erros, avisos, linhasOrdenadas: ordenadas };
}

/** @param {any} linha @param {{ chave: string }} ctx */
function montarDia(linha, { chave }) {
  const { itens: opcoes } = ordenarComChave(chave, SLUG, `opcoes:${linha.diaNumero}`, linha.opcoes);
  return {
    dia: linha.diaNumero,
    categoria: linha.categoria,
    emojis: conferirEmojis(linha.emojis).normalizado,
    extra: conferirEmojis(linha.extra).normalizado,
    opcoes,
    certa: opcoes.indexOf(linha.resposta),
    porque: linha.porque,
  };
}

/** @type {import('../fila-base.mjs').JogoDiarioFila} */
export const JOGO = {
  slug: SLUG,
  titulo: 'Emojionário',
  lerCsv,
  validarLinhas,
  montarDia,
  validarFila,
  itensDoDia: (d) => itens(d.opcoes, d.emojis),
  relatorioDia: (d) => [
    `Categoria: ${d.categoria}`, `Emojis: ${d.emojis}`, `Extras: ${d.extra}`,
    ...d.opcoes.map((/** @type {string} */ o, /** @type {number} */ i) => `Opção ${i + 1}${i === d.certa ? ' (certa)' : ''}: ${o}`),
    `Por que: ${d.porque}`,
  ],
};

/** @param {string[]} argv @param {Record<string, any>} [deps] */
export const executar = (argv, deps) => executarFilaDiaria(argv, JOGO, deps);

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  executar(process.argv.slice(2)).then((c) => { process.exitCode = c; });
}
