#!/usr/bin/env node
// Gancho da fila do Quanto Custava? (docs/jogos/quanto-custava/PLANO.md, seção 6).
//
//   CSV (curadoria) → regras → correção pelo IPCA → relatório → api/_lib/jogos/quanto-custava/fila.gerada.js (cifrado)
//
// Uso (npm run jogos:fila -- quanto-custava <opções>): as opções comuns (--rascunho, --csv=, --saida=, --relatorio=,
// --forcar, --verificar) estão em ../fila-base.mjs. Daqui:
//   --atualizar-ipca   busca a série do IPCA no IBGE e grava scripts/jogos/quanto-custava/ipca.json (só a série; não toca na fila)
//   --verificar        também confere se os links das fontes dos dias que faltam ainda abrem (rede)
//
// O terminal nunca mostra conteúdo (D-28): as mensagens citam linha e coluna, o conteúdo vai para o relatório (fora do git).
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { diaValido, diaDeBrasilia, diasEntre, somarDias } from '../../../src/jogos/diario/dia.js';
import { lerCsv } from '../disco-de-ouro/csv.mjs';
import { criarEntradaESaida, executarFilaDiaria } from '../fila-base.mjs';
import { normalizar, urlValida, validarFila, DIAS_MINIMOS_FINAL, PRECO_MAXIMO, PRECO_MINIMO } from '../../../api/_lib/jogos/quanto-custava/validar-fila.js';
import { formatarReais } from '../../../src/jogos/quanto-custava/valor.js';
import { ARQUIVO_IPCA, RE_PERIODO_IPCA, atualizarIpca, corrigirPreco, indiceDoPeriodo, validarSerie } from './ipca.mjs';

export const SLUG = 'quanto-custava';
export const COLUNAS_OBRIGATORIAS = Object.freeze([
  'id', 'dia', 'item', 'unidade', 'local', 'periodo', 'periodo_ipca', 'ano', 'preco', 'fonte', 'url', 'como', 'confianca',
  'conferido_em', 'enunciado', 'explicacao_fim', 'revisado',
]);
export const COLUNAS_OPCIONAIS = Object.freeze(['nota']);
const SUFIXOS_OFICIAIS = ['.gov.br', '.leg.br', '.jus.br', '.mp.br', '.def.br', '.org.br'];
const ANO_MINIMO = 1994;
const DIAS_CONFERIDO_VELHO = 180;
const TEMPO_LINK_MS = 10000;
const CONFIANCAS = ['alta', 'media', 'baixa'];

/** @param {string} s @returns {number} NaN se não for inteiro sem sinal */
const inteiro = (s) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : Number.NaN);

/**
 * "12.34" → 1234, por texto (nunca por float). null se não for `^\d{1,7}\.\d{2}$`.
 * @param {string} texto
 */
export function precoEmCentavos(texto) {
  const m = /^(\d{1,7})\.(\d{2})$/.exec(texto);
  return m ? Number(m[1]) * 100 + Number(m[2]) : null;
}

/** Formas em que o preço poderia aparecer escrito no enunciado. @param {number} centavos */
function formasDoPreco(centavos) {
  const reais = Math.floor(centavos / 100);
  const cc = String(centavos % 100).padStart(2, '0');
  const milhar = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sem0 = cc.endsWith('0') ? cc.slice(0, 1) : null;
  return [...new Set([`${reais},${cc}`, `${reais}.${cc}`, `${milhar},${cc}`, ...(sem0 ? [`${reais},${sem0}`, `${milhar},${sem0}`] : [])])];
}

/** O enunciado traz o preço (como 12,34 ou 12.34)? @param {string} enunciado @param {number} centavos */
export function enunciadoTrazOPreco(enunciado, centavos) {
  return formasDoPreco(centavos).some((f) => {
    const re = new RegExp(`(?<![\\d.,])${f.replace(/\./g, '\\.')}(?!\\d)`);
    return re.test(enunciado);
  });
}

/** @param {string} url */
const anfitriao = (url) => { try { return new URL(url).hostname.toLowerCase(); } catch { return ''; } };

/**
 * Lê o texto do CSV. As mensagens citam coluna, nunca o conteúdo.
 * @param {string} texto
 */
export function lerLinhas(texto) {
  /** @type {string[]} */
  const erros = [];
  let csv;
  try {
    csv = lerCsv(texto);
  } catch (erro) {
    return { linhas: [], erros: [/** @type {Error} */ (erro).message] };
  }
  const faltando = COLUNAS_OBRIGATORIAS.filter((c) => !csv.cabecalho.includes(c));
  const conhecidas = new Set([...COLUNAS_OBRIGATORIAS, ...COLUNAS_OPCIONAIS]);
  const desconhecidas = csv.cabecalho.filter((c) => !conhecidas.has(c));
  if (faltando.length) erros.push(`cabeçalho sem coluna obrigatória: ${faltando.join(', ')}`);
  if (desconhecidas.length) erros.push(`cabeçalho com coluna desconhecida: ${desconhecidas.join(', ')}`);
  if (erros.length) return { linhas: [], erros };
  const linhas = csv.linhas.map(({ numero, valores: v }) => ({
    numero,
    bruto: v,
    id: inteiro(v.id),
    dia: v.dia.trim() === '' ? null : inteiro(v.dia),
    item: v.item, unidade: v.unidade, local: v.local, periodo: v.periodo, periodoIpca: v.periodo_ipca.trim(),
    ano: inteiro(v.ano),
    centavos: precoEmCentavos(v.preco),
    fonte: v.fonte, url: v.url, como: v.como, confianca: v.confianca.trim().toLowerCase(), conferidoEm: v.conferido_em.trim(),
    enunciado: v.enunciado, explicacao: v.explicacao_fim, revisado: v.revisado.trim().toLowerCase(),
  }));
  return { linhas, erros };
}

/** @typedef {ReturnType<typeof lerLinhas>['linhas'][number]} LinhaFila */

/**
 * Regras do CSV (seção 6): campos, repetição e sequência de dias.
 * @param {LinhaFila[]} linhas
 * @param {{ modo: 'final' | 'parcial', anoAtual: number, hoje: string, chavesExemplo: string[] }} ctx
 * @param {{ ultimoMes: string, indices: Record<string, number> }} serie
 */
export function validarLinhas(linhas, { modo, anoAtual, hoje, chavesExemplo }, serie) {
  /** @type {string[]} */
  const erros = [];
  /** @type {string[]} */
  const avisos = [];
  const final = modo === 'final';
  const doExemplo = new Set(chavesExemplo);
  const texto = (/** @type {string} */ v, /** @type {number} */ min, /** @type {number} */ max) => v.trim() === v && v.length >= min && v.length <= max;

  for (const l of linhas) {
    const erro = (/** @type {string} */ coluna, /** @type {string} */ msg) => erros.push(`linha ${l.numero}, coluna ${coluna}: ${msg}`);
    const aviso = (/** @type {string} */ coluna, /** @type {string} */ msg) => avisos.push(`linha ${l.numero}, coluna ${coluna}: ${msg}`);
    if (!Number.isSafeInteger(l.id) || l.id < 1) erro('id', 'deve ser um número inteiro a partir de 1');
    if (l.dia !== null && (!Number.isSafeInteger(l.dia) || l.dia < 1 || l.dia > 400)) erro('dia', 'deve ser vazio (reserva) ou um inteiro de 1 a 400');
    for (const c of /** @type {const} */ (['item', 'unidade', 'local', 'periodo'])) {
      if (!texto(l[c], 1, 120)) erro(c, 'deve ter de 1 a 120 caracteres, sem espaço nas pontas');
    }
    if (!Number.isSafeInteger(l.ano) || l.ano < ANO_MINIMO || l.ano > anoAtual) erro('ano', `deve ser um inteiro de ${ANO_MINIMO} até ${anoAtual}`);
    else if (l.ano === ANO_MINIMO) aviso('ano', 'é 1994: confira que o período é de 1º/7/1994 em diante (Real)');
    if (l.centavos === null) erro('preco', 'deve ter ponto decimal e 2 casas, como 12.34');
    else if (l.centavos < PRECO_MINIMO || l.centavos > PRECO_MAXIMO) erro('preco', 'fora de 0.20 a 9000000.00 (abaixo de 20 centavos, 5% é menos de 1 centavo)');
    if (!texto(l.fonte, 1, 160)) erro('fonte', 'deve ter de 1 a 160 caracteres');
    if (!urlValida(l.url)) erro('url', 'deve começar com https://, ter até 300 caracteres, sem usuário nem senha');
    else if (!SUFIXOS_OFICIAIS.some((s) => anfitriao(l.url).endsWith(s))) aviso('url', 'o endereço não é de domínio oficial (.gov.br etc.): confira se é a fonte oficial');
    if (!texto(l.como, 1, 500)) erro('como', 'deve ter de 1 a 500 caracteres');
    if (!CONFIANCAS.includes(l.confianca)) erro('confianca', 'deve ser alta, media ou baixa');
    else if (l.confianca === 'baixa' && final) erro('confianca', 'baixa não vale no modo final: troque o item ou rode com --rascunho');
    if (!diaValido(l.conferidoEm)) erro('conferido_em', 'deve ser uma data AAAA-MM-DD válida');
    else if (diasEntre(hoje, l.conferidoEm) > 0) erro('conferido_em', 'não pode ser no futuro');
    else if (diasEntre(l.conferidoEm, hoje) > DIAS_CONFERIDO_VELHO) aviso('conferido_em', `tem mais de ${DIAS_CONFERIDO_VELHO} dias: confira de novo`);
    if (!texto(l.enunciado, 10, 200)) erro('enunciado', 'deve ter de 10 a 200 caracteres, sem espaço nas pontas');
    else {
      if (/R\$/i.test(l.enunciado)) erro('enunciado', 'o enunciado não pode trazer "R$"');
      if (l.centavos !== null && enunciadoTrazOPreco(l.enunciado, l.centavos)) erro('enunciado', 'o enunciado não pode trazer o preço');
      if (Number.isSafeInteger(l.ano) && !l.enunciado.includes(String(l.ano))) aviso('enunciado', 'não traz o ano');
      if (doExemplo.has(`enunciado:${normalizar(l.enunciado)}`)) erro('enunciado', 'repete item da fila de exemplo pública; troque o item');
    }
    if (!texto(l.explicacao, 1, 500)) erro('explicacao_fim', 'deve ter de 1 a 500 caracteres');
    else if (l.explicacao.length > 300) aviso('explicacao_fim', 'tem mais de 300 caracteres: fica longa na tela');
    if (l.revisado !== 'sim' && l.revisado !== 'nao') erro('revisado', 'deve ser "sim" ou "nao"');
    else if (l.revisado === 'nao' && final) erro('revisado', 'linha não revisada: revise e marque sim, ou rode com --rascunho');

    // Período do IPCA: precisa existir na série e ser do mesmo ano do item.
    const p = RE_PERIODO_IPCA.exec(l.periodoIpca);
    if (!p) erro('periodo_ipca', 'deve ser AAAA (média anual) ou AAAA-MM (um mês)');
    else if (Number.isSafeInteger(l.ano) && Number(p[1]) !== l.ano) erro('periodo_ipca', 'o ano não é o da coluna ano');
    else if (l.periodoIpca === '1994' || (p[1] === '1994' && l.periodoIpca < '1994-07')) erro('periodo_ipca', 'antes de julho de 1994 a moeda não era o real; use 1994-07 a 1994-12');
    else if (indiceDoPeriodo(serie.indices, l.periodoIpca) === null) erro('periodo_ipca', 'o período não tem índice do IPCA na série (confira o ano, o mês e se a série está atualizada)');
    else if ((p[2] ? l.periodoIpca : `${p[1]}-12`) >= serie.ultimoMes) erro('periodo_ipca', 'o período não é anterior ao último mês da série');
  }

  // Ids e dias únicos.
  const ids = new Map();
  const porDia = new Map();
  for (const l of linhas) {
    if (Number.isSafeInteger(l.id)) {
      if (ids.has(l.id)) erros.push(`linha ${l.numero}, coluna id: repetido (já na linha ${ids.get(l.id)})`);
      else ids.set(l.id, l.numero);
    }
    if (l.dia !== null && Number.isSafeInteger(l.dia)) {
      if (porDia.has(l.dia)) erros.push(`linha ${l.numero}, coluna dia: dia ${l.dia} repetido (já na linha ${porDia.get(l.dia).numero})`);
      else porDia.set(l.dia, l);
    }
  }
  const ordenadas = [...porDia.values()].sort((a, b) => a.dia - b.dia);
  const maior = ordenadas.length ? ordenadas[ordenadas.length - 1].dia : 0;
  const lacunas = [];
  for (let d = 1; d <= maior; d++) if (!porDia.has(d)) lacunas.push(d);
  if (lacunas.length) erros.push(`faltam os dias: ${lacunas.join(', ')} (a sequência é 1, 2, 3… sem lacuna)`);
  if (final && ordenadas.length < DIAS_MINIMOS_FINAL) erros.push(`modo final: a fila tem ${ordenadas.length} dias e precisa de pelo menos ${DIAS_MINIMOS_FINAL}`);

  // Repetição entre todas as linhas (fila e reservas).
  const enunciados = new Map();
  const chaves = new Map();
  for (const l of linhas) {
    if (l.enunciado.trim() !== '') {
      const k = normalizar(l.enunciado);
      if (enunciados.has(k)) erros.push(`linha ${l.numero}, coluna enunciado: repete o enunciado da linha ${enunciados.get(k)}`);
      else enunciados.set(k, l.numero);
    }
    if (l.item && l.local && Number.isSafeInteger(l.ano)) {
      const k = `${normalizar(l.item)}|${normalizar(l.local)}|${l.ano}`;
      if (chaves.has(k)) erros.push(`linha ${l.numero}, colunas item, local e ano: repetem os da linha ${chaves.get(k)}`);
      else chaves.set(k, l.numero);
    }
  }
  // O mesmo item em 7 dias seguidos.
  ordenadas.forEach((l, i) => {
    const recentes = ordenadas.slice(Math.max(0, i - 6), i);
    const igual = recentes.find((r) => normalizar(r.item) === normalizar(l.item));
    if (igual) avisos.push(`linha ${l.numero}, coluna item: o mesmo item do dia ${igual.dia}, a menos de 7 dias`);
  });
  return { erros, avisos, linhasOrdenadas: ordenadas };
}

/**
 * Faz HEAD (e GET, se o servidor recusar o HEAD) em cada link dos dias de hoje em diante. Mensagens só com o dia e o código.
 * @param {any} fila
 * @param {{ hoje: string, inicio: string, log: (m: string) => void }} ctx
 * @param {typeof fetch} fetchFn
 * @returns {Promise<string[]>}
 */
export async function conferirLinks(fila, { hoje, inicio }, fetchFn) {
  /** @type {string[]} */
  const problemas = [];
  const opcoes = (/** @type {string} */ method) => ({
    method, redirect: 'follow', signal: AbortSignal.timeout(TEMPO_LINK_MS), headers: { 'user-agent': 'Mozilla/5.0 (compatible; verificador-de-links)' },
  });
  for (const d of fila.dias ?? []) {
    if (diasEntre(hoje, somarDias(inicio, d.dia - 1)) < 0) continue; // já passou
    try {
      /** @type {{ ok: boolean, status: number, body?: any } | null} */
      let r = null;
      try {
        r = await fetchFn(d.url, opcoes('HEAD'));
      } catch {
        r = null; // alguns servidores derrubam o HEAD: tenta o GET
      }
      if (!r || !r.ok) {
        r = await fetchFn(d.url, opcoes('GET'));
        await r.body?.cancel?.();
      }
      if (!r.ok) problemas.push(`dia ${d.dia}: o link da fonte respondeu ${r.status}`);
    } catch {
      problemas.push(`dia ${d.dia}: o link da fonte não respondeu`);
    }
  }
  return problemas;
}

/**
 * Descrição do jogo para o executarFilaDiaria.
 * @param {{ serie: { ultimoMes: string, indices: Record<string, number> }, fetchFn?: typeof fetch }} p
 * @returns {import('../fila-base.mjs').JogoDiarioFila}
 */
export function criarJogo({ serie, fetchFn = globalThis.fetch }) {
  return {
    slug: SLUG,
    titulo: 'Quanto Custava?',
    lerCsv: (texto) => lerLinhas(texto),
    validarLinhas: (linhas, ctx) => validarLinhas(linhas, ctx, serie),
    montarDia: (linha, ctx) => {
      const c = corrigirPreco(linha.centavos, serie, linha.periodoIpca);
      if (!c) ctx.erros.push('não consegui corrigir o preço pelo IPCA');
      return {
        dia: linha.dia, enunciado: linha.enunciado, preco: linha.centavos, explicacao: linha.explicacao, fonte: linha.fonte, url: linha.url,
        corrigidoCentavos: c?.corrigidoCentavos ?? 0, refCorrecao: c?.refCorrecao ?? '',
      };
    },
    validarFila,
    itensDoDia: (d) => [`enunciado:${normalizar(d.enunciado)}`],
    // O valor corrigido muda quando a série do IPCA é atualizada; isso não conta como mudança de dia já publicado.
    formaDoDia: (d) => ({ enunciado: d.enunciado, preco: d.preco, explicacao: d.explicacao, fonte: d.fonte, url: d.url }),
    relatorioDia: (d) => [
      `Enunciado: ${d.enunciado}`,
      `Preço: ${formatarReais(d.preco)} · corrigido pelo IPCA: ${formatarReais(d.corrigidoCentavos)} em ${d.refCorrecao}`,
      `Fonte: ${d.fonte} · ${d.url}`,
      `Explicação: ${d.explicacao}`,
    ],
    conferirPublicada: (fila, ctx) => conferirLinks(fila, ctx, fetchFn),
  };
}

/**
 * @param {string[]} argv
 * @param {Record<string, any>} [deps] trocas para os testes: lerIpca, fetchFn, gravarArquivo, agora, log e as de executarFilaDiaria
 * @returns {Promise<number>} código de saída
 */
export async function executar(argv, deps = {}) {
  const log = deps.log || ((/** @type {string} */ m) => console.log(m));
  const es = criarEntradaESaida(deps);
  const lerAtual = async () => {
    if (deps.lerIpca) return deps.lerIpca();
    const t = await es.lerOpcional(ARQUIVO_IPCA);
    return t === null ? null : JSON.parse(t);
  };
  if (argv.includes('--atualizar-ipca')) {
    const agora = deps.agora || new Date();
    return atualizarIpca({
      fetchFn: deps.fetchFn || globalThis.fetch, gravar: es.gravarArquivo, lerAtual: () => lerAtual().catch(() => null), hoje: diaDeBrasilia(agora.getTime()), log,
    });
  }
  let serie;
  try {
    serie = await lerAtual();
  } catch {
    serie = undefined;
  }
  const problemas = serie === null || serie === undefined ? ['arquivo não encontrado ou ilegível'] : validarSerie(serie);
  if (problemas.length) {
    log(`✖ A série do IPCA (${ARQUIVO_IPCA}) não serve: ${problemas[0]}. Rode "npm run jogos:fila -- quanto-custava --atualizar-ipca".`);
    return 1;
  }
  return executarFilaDiaria(argv, criarJogo({ serie, fetchFn: deps.fetchFn }), deps);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  executar(process.argv.slice(2)).then((c) => { process.exitCode = c; }, () => {
    console.error('✖ Erro inesperado no script de fila.');
    process.exitCode = 1;
  });
}
