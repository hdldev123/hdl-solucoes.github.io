#!/usr/bin/env node
// Gancho da fila do Rumo Certo (docs/jogos/rumo-certo/PLANO.md, seção 7).
//
//   dados/fila.csv + dados/turisticas.csv (curadoria, fora do git) + tabela pública → regras → relatório →
//   api/_lib/jogos/rumo-certo/fila.gerada.js (cifrado)
//
// Uso (npm run jogos:fila -- rumo-certo <opções>): as opções comuns (--rascunho, --csv=, --saida=, --relatorio=, --forcar,
// --verificar) estão em ../fila-base.mjs. Daqui:
//   --atualizar-municipios   baixa as fontes do IBGE e regera a tabela pública (municipios.mjs); `--sem-baixar` usa fontes/ como está
//   --respostas              mostra só a contagem do conjunto de respostas (capitais, 100 mil ou mais e turísticas)
//
// O terminal nunca mostra conteúdo (D-28): as mensagens citam linha e coluna, nunca o valor da célula.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lerCsv } from '../disco-de-ouro/csv.mjs';
import { criarEntradaESaida, executarFilaDiaria } from '../fila-base.mjs';
import { CAPITAIS, numeroDaRegiao, regiaoDoCodigo } from '../../../src/jogos/rumo-certo/geo.js';
import { normalizarNome } from '../../../src/jogos/rumo-certo/busca.js';
import { montarIndice } from '../../../src/jogos/rumo-certo/tabela.js';
import { formatarPopulacao } from '../../../src/jogos/rumo-certo/textos.js';
import { DIAS_MINIMOS_FINAL, validarFila } from '../../../api/_lib/jogos/rumo-certo/validar-fila.js';
import { ARQUIVO_POLOS, atualizarMunicipios } from './municipios.mjs';

export const SLUG = 'rumo-certo';
export const ARQUIVO_TURISTICAS = 'scripts/jogos/rumo-certo/dados/turisticas.csv';
export const COLUNAS_OBRIGATORIAS = Object.freeze(['id', 'dia', 'codigo', 'municipio', 'uf', 'criterio', 'revisado']);
export const COLUNAS_OPCIONAIS = Object.freeze(['nota']);
export const COLUNAS_TURISTICAS = Object.freeze(['codigo', 'municipio', 'uf', 'justificativa', 'revisado']);
export const CRITERIOS = Object.freeze(['capital', '100mil', 'turistica']);
/** Mínimo por região nos 30 primeiros dias, no modo final (Norte, Nordeste, Sudeste, Sul, Centro-Oeste). */
export const MINIMO_POR_REGIAO = Object.freeze({ 1: 3, 2: 6, 3: 6, 4: 4, 5: 3 });
const POP_CEM_MIL = 100000;
const POP_DUZENTOS_MIL = 200000;
const POP_MINIMA_TURISTICA = 5000;
const DIAS_DA_JANELA = 30;

/** @param {string} s @returns {number} NaN se não for inteiro sem sinal */
const inteiro = (s) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : Number.NaN);
/** Código de 7 dígitos, por texto. @param {string} s */
const codigoDe = (s) => (/^\d{7}$/.test(s.trim()) ? Number(s.trim()) : Number.NaN);

/**
 * Lê um CSV conferindo o cabeçalho. As mensagens citam coluna, nunca o conteúdo.
 * @param {string} texto
 * @param {readonly string[]} obrigatorias
 * @param {readonly string[]} opcionais
 * @param {string} origem prefixo das mensagens (vazio na fila)
 */
function lerComCabecalho(texto, obrigatorias, opcionais, origem) {
  /** @type {string[]} */
  const erros = [];
  let csv;
  try {
    csv = lerCsv(texto);
  } catch (erro) {
    return { csv: null, erros: [`${origem}${/** @type {Error} */ (erro).message}`] };
  }
  const faltando = obrigatorias.filter((c) => !csv.cabecalho.includes(c));
  const conhecidas = new Set([...obrigatorias, ...opcionais]);
  const desconhecidas = csv.cabecalho.filter((c) => !conhecidas.has(c));
  if (faltando.length) erros.push(`${origem}cabeçalho sem coluna obrigatória: ${faltando.join(', ')}`);
  if (desconhecidas.length) erros.push(`${origem}cabeçalho com coluna desconhecida: ${desconhecidas.join(', ')}`);
  return { csv: erros.length ? null : csv, erros };
}

/**
 * Lê o texto de `dados/fila.csv`.
 * @param {string} texto
 */
export function lerLinhas(texto) {
  const { csv, erros } = lerComCabecalho(texto, COLUNAS_OBRIGATORIAS, COLUNAS_OPCIONAIS, '');
  if (!csv) return { linhas: [], erros };
  const linhas = csv.linhas.map(({ numero, valores: v }) => ({
    numero,
    id: inteiro(v.id),
    dia: v.dia.trim() === '' ? null : inteiro(v.dia),
    codigo: codigoDe(v.codigo),
    municipio: v.municipio, uf: v.uf.trim(), criterio: v.criterio.trim().toLowerCase(), revisado: v.revisado.trim().toLowerCase(), nota: (v.nota ?? '').trim(),
  }));
  return { linhas, erros };
}

/** @typedef {ReturnType<typeof lerLinhas>['linhas'][number]} LinhaFila */

/**
 * Lê o texto de `dados/turisticas.csv`.
 * @param {string} texto
 */
export function lerTuristicas(texto) {
  const origem = 'turisticas.csv: ';
  const { csv, erros } = lerComCabecalho(texto, COLUNAS_TURISTICAS, [], origem);
  if (!csv) return { linhas: [], erros };
  const linhas = csv.linhas.map(({ numero, valores: v }) => ({
    numero, codigo: codigoDe(v.codigo), municipio: v.municipio, uf: v.uf.trim(), justificativa: v.justificativa, revisado: v.revisado.trim().toLowerCase(),
  }));
  return { linhas, erros };
}

/** Nome e UF conferem com o município da tabela? @param {{ nome: string, uf: string }} m @param {string} nome @param {string} uf */
const confere = (m, nome, uf) => normalizarNome(m.nome) === normalizarNome(nome) && m.uf === uf.trim().toUpperCase();

/**
 * Regras do `turisticas.csv` (seção 7).
 * @param {ReturnType<typeof lerTuristicas>['linhas']} linhas
 * @param {import('../../../src/jogos/rumo-certo/tabela.js').Indice} indice
 */
export function validarTuristicas(linhas, indice) {
  /** @type {string[]} */
  const erros = [];
  /** @type {string[]} */
  const avisos = [];
  /** @type {Map<number, 'sim' | 'nao'>} */
  const revisadas = new Map();
  /** @type {Map<number, number>} */
  const vistos = new Map();
  for (const l of linhas) {
    const erro = (/** @type {string} */ coluna, /** @type {string} */ msg) => erros.push(`turisticas.csv, linha ${l.numero}, coluna ${coluna}: ${msg}`);
    const aviso = (/** @type {string} */ coluna, /** @type {string} */ msg) => avisos.push(`turisticas.csv, linha ${l.numero}, coluna ${coluna}: ${msg}`);
    const m = Number.isNaN(l.codigo) ? undefined : indice.porCodigo.get(l.codigo);
    if (!m) erro('codigo', 'deve ser um código de 7 dígitos que existe na tabela de municípios');
    else {
      if (!confere(m, l.municipio, l.uf)) erro('codigo', 'o código não confere com o município e a UF');
      if (vistos.has(l.codigo)) erro('codigo', `repetido (já na linha ${vistos.get(l.codigo)})`);
      else vistos.set(l.codigo, l.numero);
      if (CAPITAIS.includes(l.codigo) || m.pop >= POP_CEM_MIL) aviso('codigo', 'já está no conjunto de respostas por ser capital ou ter 100 mil habitantes ou mais: a linha sobra');
      else if (m.pop < POP_MINIMA_TURISTICA) aviso('codigo', `tem menos de ${POP_MINIMA_TURISTICA} habitantes: confira se é mesmo um destino conhecido`);
    }
    if (l.justificativa.trim() !== l.justificativa || l.justificativa.length < 10 || l.justificativa.length > 200) {
      erro('justificativa', 'deve ter de 10 a 200 caracteres, sem espaço nas pontas');
    }
    if (l.revisado !== 'sim' && l.revisado !== 'nao') erro('revisado', 'deve ser "sim" ou "nao"');
    else if (m && !revisadas.has(l.codigo)) revisadas.set(l.codigo, l.revisado);
  }
  return { erros, avisos, revisadas };
}

/**
 * Conjunto de respostas possíveis (RC-11): capitais, 100 mil ou mais e turísticas revisadas.
 * @param {import('../../../src/jogos/rumo-certo/tabela.js').Indice} indice
 * @param {Map<number, 'sim' | 'nao'>} turisticas
 */
export function conjuntoDeRespostas(indice, turisticas) {
  const capitais = new Set(CAPITAIS);
  const cem = new Set(indice.lista.filter((m) => m.pop >= POP_CEM_MIL).map((m) => m.codigo));
  const turisticasNovas = [...turisticas].filter(([c, r]) => r === 'sim' && !capitais.has(c) && !cem.has(c)).map(([c]) => c);
  const semRevisao = [...turisticas].filter(([, r]) => r === 'nao').length;
  const todos = new Set([...capitais, ...cem, ...turisticasNovas]);
  return { total: todos.size, capitais: capitais.size, cemMil: cem.size, turisticas: turisticasNovas.length, semRevisao, todos };
}

/**
 * Regras do CSV da fila (seção 7). Mensagens com linha e coluna, nunca com o valor.
 * @param {LinhaFila[]} linhas
 * @param {{ modo: 'final' | 'parcial' }} ctx
 * @param {{ indice: import('../../../src/jogos/rumo-certo/tabela.js').Indice, polos: Set<number>, turisticas: Map<number, 'sim' | 'nao'> }} base
 */
export function validarLinhas(linhas, { modo }, { indice, polos, turisticas }) {
  /** @type {string[]} */
  const erros = [];
  /** @type {string[]} */
  const avisos = [];
  const final = modo === 'final';
  const capitais = new Set(CAPITAIS);

  for (const l of linhas) {
    const erro = (/** @type {string} */ coluna, /** @type {string} */ msg) => erros.push(`linha ${l.numero}, coluna ${coluna}: ${msg}`);
    const aviso = (/** @type {string} */ coluna, /** @type {string} */ msg) => avisos.push(`linha ${l.numero}, coluna ${coluna}: ${msg}`);
    if (!Number.isSafeInteger(l.id) || l.id < 1) erro('id', 'deve ser um número inteiro a partir de 1');
    if (l.dia !== null && (!Number.isSafeInteger(l.dia) || l.dia < 1 || l.dia > 400)) erro('dia', 'deve ser vazio (reserva) ou um inteiro de 1 a 400');
    const m = Number.isNaN(l.codigo) ? undefined : indice.porCodigo.get(l.codigo);
    if (!m) {
      erro('codigo', 'deve ter 7 dígitos e existir na tabela de municípios');
    } else {
      if (!confere(m, l.municipio, l.uf)) erro('codigo', 'o código não confere com o município e a UF');
      if (!CRITERIOS.includes(l.criterio)) erro('criterio', 'deve ser capital, 100mil ou turistica');
      else if (l.criterio === 'capital' && !capitais.has(l.codigo)) erro('criterio', 'o município não é capital');
      else if (l.criterio === '100mil' && m.pop < POP_CEM_MIL) erro('criterio', 'o município tem menos de 100 mil habitantes na tabela');
      else if (l.criterio === 'turistica' && turisticas.get(l.codigo) !== 'sim') erro('criterio', 'o município não está em turisticas.csv com revisado = sim');
      // RC-14: cidade de 100 mil ou mais que não é capital nem polo e tem menos de 200 mil habitantes.
      if (m.pop >= POP_CEM_MIL && m.pop < POP_DUZENTOS_MIL && !capitais.has(l.codigo) && !polos.has(l.codigo) && l.nota === '') {
        aviso('nota', 'cidade de 100 a 200 mil habitantes que não é capital nem polo: pode ser pouco conhecida; justifique na coluna nota');
      }
    }
    if (l.revisado !== 'sim' && l.revisado !== 'nao') erro('revisado', 'deve ser "sim" ou "nao"');
    else if (l.revisado === 'nao' && final) erro('revisado', 'linha não revisada: revise e marque sim, ou rode com --rascunho');
  }

  // Ids, dias e códigos únicos (fila e reservas).
  const ids = new Map();
  const porDia = new Map();
  const codigos = new Map();
  for (const l of linhas) {
    if (Number.isSafeInteger(l.id)) {
      if (ids.has(l.id)) erros.push(`linha ${l.numero}, coluna id: repetido (já na linha ${ids.get(l.id)})`);
      else ids.set(l.id, l.numero);
    }
    if (l.dia !== null && Number.isSafeInteger(l.dia)) {
      if (porDia.has(l.dia)) erros.push(`linha ${l.numero}, coluna dia: dia ${l.dia} repetido (já na linha ${porDia.get(l.dia).numero})`);
      else porDia.set(l.dia, l);
    }
    if (!Number.isNaN(l.codigo)) {
      if (codigos.has(l.codigo)) erros.push(`linha ${l.numero}, coluna codigo: repetido (já na linha ${codigos.get(l.codigo)})`);
      else codigos.set(l.codigo, l.numero);
    }
  }
  const ordenadas = [...porDia.values()].sort((a, b) => a.dia - b.dia);
  const maior = ordenadas.length ? ordenadas[ordenadas.length - 1].dia : 0;
  if (final) {
    const lacunas = [];
    for (let d = 1; d <= maior; d++) if (!porDia.has(d)) lacunas.push(d);
    if (lacunas.length) erros.push(`faltam os dias: ${lacunas.join(', ')} (a sequência é 1, 2, 3… sem lacuna)`);
    if (ordenadas.length < DIAS_MINIMOS_FINAL) erros.push(`modo final: a fila tem ${ordenadas.length} dias e precisa de pelo menos ${DIAS_MINIMOS_FINAL}`);
  }

  // Mistura: a mesma UF em 2 dias seguidos e a mesma região em 3 dias seguidos.
  ordenadas.forEach((l, i) => {
    const m = indice.porCodigo.get(l.codigo);
    const ant = i > 0 && ordenadas[i - 1].dia === l.dia - 1 ? indice.porCodigo.get(ordenadas[i - 1].codigo) : undefined;
    const ant2 = ant && i > 1 && ordenadas[i - 2].dia === l.dia - 2 ? indice.porCodigo.get(ordenadas[i - 2].codigo) : undefined;
    if (!m || !ant) return;
    if (m.uf === ant.uf) erros.push(`linha ${l.numero}, coluna uf: a mesma UF do dia anterior`);
    if (ant2 && numeroDaRegiao(m.codigo) === numeroDaRegiao(ant.codigo) && numeroDaRegiao(m.codigo) === numeroDaRegiao(ant2.codigo)) {
      erros.push(`linha ${l.numero}, coluna codigo: a mesma região em 3 dias seguidos`);
    }
  });

  // Mínimo por região e avisos de equilíbrio, nos 30 primeiros dias.
  const janela = ordenadas.filter((l) => l.dia <= DIAS_DA_JANELA);
  if (final) {
    for (const [regiao, minimo] of Object.entries(MINIMO_POR_REGIAO)) {
      const n = janela.filter((l) => numeroDaRegiao(l.codigo) === Number(regiao)).length;
      if (n < minimo) erros.push(`${DIAS_DA_JANELA} primeiros dias: região ${regiaoDoCodigo(Number(regiao) * 1000000)} com ${n} dia(s) e o mínimo é ${minimo}`);
    }
  }
  const nCapitais = janela.filter((l) => l.criterio === 'capital').length;
  const nTuristicas = janela.filter((l) => l.criterio === 'turistica').length;
  if (nCapitais > 10) avisos.push(`${DIAS_DA_JANELA} primeiros dias: ${nCapitais} capitais (o ideal é no máximo 10)`);
  if (final && janela.length >= DIAS_DA_JANELA && (nTuristicas < 3 || nTuristicas > 10)) {
    avisos.push(`${DIAS_DA_JANELA} primeiros dias: ${nTuristicas} turísticas (o ideal é de 3 a 10)`);
  }
  return { erros, avisos, linhasOrdenadas: ordenadas };
}

/**
 * Descrição do jogo para o executarFilaDiaria.
 * @param {{
 *   indice: import('../../../src/jogos/rumo-certo/tabela.js').Indice, polos: Set<number>, turisticasTexto: string | null
 * }} p
 * @returns {import('../fila-base.mjs').JogoDiarioFila}
 */
export function criarJogo({ indice, polos, turisticasTexto }) {
  const lidas = turisticasTexto === null ? { linhas: [], erros: [] } : lerTuristicas(turisticasTexto);
  const turisticas = validarTuristicas(lidas.linhas, indice);
  const capitais = new Set(CAPITAIS);
  return {
    slug: SLUG,
    titulo: 'Rumo Certo',
    lerCsv: (texto) => lerLinhas(texto),
    validarLinhas: (linhas, ctx) => {
      const r = validarLinhas(linhas, ctx, { indice, polos, turisticas: turisticas.revisadas });
      return { ...r, erros: [...lidas.erros, ...turisticas.erros, ...r.erros], avisos: [...turisticas.avisos, ...r.avisos] };
    },
    montarDia: (linha) => ({ dia: linha.dia, codigo: linha.codigo }),
    validarFila,
    itensDoDia: (d) => [`codigo:${d.codigo}`],
    relatorioDia: (d) => {
      const m = indice.porCodigo.get(d.codigo);
      if (!m) return ['Município fora da tabela'];
      const criterios = [capitais.has(d.codigo) && 'capital', m.pop >= POP_CEM_MIL && '100mil', turisticas.revisadas.get(d.codigo) === 'sim' && 'turistica'].filter(Boolean);
      return [
        `Município: ${m.nome} (${m.uf}) · código ${m.codigo}`,
        `Região: ${m.regiao} · população ${formatarPopulacao(m.pop)}${m.estimada ? ' (estimativa)' : ''} · litoral: ${m.litoral ? 'sim' : 'não'}`,
        `Critério: ${criterios.join(', ') || 'nenhum'}`,
      ];
    },
  };
}




/**
 * @param {string[]} argv
 * @param {Record<string, any>} [deps] trocas para os testes: tabela, polos, fetchFn, log e as de executarFilaDiaria
 * @returns {Promise<number>} código de saída
 */
export async function executar(argv, deps = {}) {
  const log = deps.log || ((/** @type {string} */ m) => console.log(m));
  const es = criarEntradaESaida(deps);
  if (argv.includes('--atualizar-municipios')) {
    return atualizarMunicipios({ semBaixar: argv.includes('--sem-baixar'), fetchFn: deps.fetchFn, log, agora: deps.agora, ler: deps.lerBinario, gravar: deps.gravarBinario });
  }
  const tabela = deps.tabela ?? (await import('../../../src/jogos/rumo-certo/municipios.gerado.js')).default;
  const indice = montarIndice(tabela);
  const textoPolos = await es.lerOpcional(ARQUIVO_POLOS);
  /** @type {Set<number>} */
  const polos = new Set(deps.polos ?? (textoPolos === null ? [] : JSON.parse(textoPolos).codigos));
  const turisticasTexto = await es.lerOpcional(ARQUIVO_TURISTICAS);

  if (argv.includes('--respostas')) {
    if (turisticasTexto === null) {
      log(`✖ ${ARQUIVO_TURISTICAS} não existe.`);
      return 1;
    }
    const lidas = lerTuristicas(turisticasTexto);
    const t = validarTuristicas(lidas.linhas, indice);
    if (lidas.erros.length || t.erros.length) {
      log(`✖ turisticas.csv tem ${lidas.erros.length + t.erros.length} erro(s); rode a fila (--rascunho) e veja o relatório.`);
      return 1;
    }
    const c = conjuntoDeRespostas(indice, t.revisadas);
    log(`Respostas possíveis: ${c.total} (${c.capitais} capitais, ${c.cemMil} com 100 mil+, ${c.turisticas} ${c.turisticas === 1 ? 'turística' : 'turísticas'})${c.semRevisao ? `; ${c.semRevisao} ${c.semRevisao === 1 ? 'turística sem revisão' : 'turísticas sem revisão'}` : ''}`);
    return 0;
  }
  return executarFilaDiaria(argv, criarJogo({ indice, polos, turisticasTexto }), deps);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  executar(process.argv.slice(2)).then((c) => { process.exitCode = c; }, () => {
    console.error('✖ Erro inesperado no script de fila.');
    process.exitCode = 1;
  });
}
