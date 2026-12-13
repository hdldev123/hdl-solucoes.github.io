#!/usr/bin/env node
// Gancho da fila do Termômetro (docs/jogos/termometro/PLANO.md, seção 8).
//
//   dados/fila.csv (curadoria, fora do git) + vocabulário v1 (público) + vetores (fontes/, fora do git) → ranking de cada dia →
//   relatório → api/_lib/jogos/termometro/fila.gerada.js (cifrado, sem a palavra: só a posição de cada palavra do vocabulário)
//
// Uso (npm run jogos:fila -- termometro <opções>): as opções comuns (--rascunho, --csv=, --saida=, --relatorio=, --forcar,
// --verificar) estão em ../fila-base.mjs. Daqui:
//   --atualizar-modelo   baixa o modelo do NILC (só as 100 mil primeiras linhas) e o PortiLexicon-UD para fontes/ (fora do git) e
//                        gera o vocabulário público; `--sem-baixar` usa fontes/ como está; `--nova-versao` cria a v2, v3… em vez de recusar
//   --exemplo            gera a fila de exemplo (aberta) e o vocabulário inventado dela, sem rede e sem chave
//   --estreia=AAAA-MM-DD define o início do jogo (módulo da fila e meta.js), para o PR de release; não precisa de chave
// Depois de gerar a fila, o `inicio: null` do módulo vira o marcador provisório 2099-01-01 (TM-14).
// O terminal nunca mostra conteúdo (D-28): só contagens, datas e caminhos.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lerCsv } from '../disco-de-ouro/csv.mjs';
import { RAIZ, criarEntradaESaida, executarFilaDiaria, lerArgs } from '../fila-base.mjs';
import { chaveValida, decifrar } from '../../../api/_lib/jogos/diario/cifra.js';
import { VARIAVEL_CHAVE_FILAS, aadDaFila } from '../../../api/_lib/jogos/diario/chaves.js';
import { diaDeBrasilia, diaValido } from '../../../src/jogos/diario/dia.js';
import { decodificarRanking } from '../../../src/jogos/termometro/regras.js';
import { validarFila } from '../../../api/_lib/jogos/termometro/validar-fila.js';
import {
  ARQUIVOS, BYTES_DO_CABECALHO, DIMENSOES, LINHAS_BAIXADAS, LINHAS_DO_MODELO, PASTA_FONTES, URL_MATRIZ, baixar,
} from './fontes.mjs';
import { lerCabecalho, lerLinhas as lerMatriz } from './safetensors.mjs';
import {
  BIT, LICENCAS, chaveSemAcento, moduloDeInfo, moduloDoVocabulario, montarVocabulario, sha256Das,
} from './vocabulario.mjs';
import { normalizarVetores, rankingDoDia } from './ranking.mjs';
import { estaBloqueada } from './bloqueio.mjs';
import { diasDoExemplo, lerVocabularioExemplo, moduloDaFilaExemplo, vetoresDeExemplo } from './exemplo.mjs';

export const SLUG = 'termometro';
export const ARQUIVO_FILA = 'api/_lib/jogos/termometro/fila.gerada.js';
export const ARQUIVO_EXEMPLO = 'api/_lib/jogos/termometro/fila.exemplo.js';
export const ARQUIVO_META = 'src/jogos/termometro/meta.js';
export const ARQUIVO_INFO = 'src/jogos/termometro/vocabulario-info.gerado.js';
export const ARQUIVO_VOCAB_EXEMPLO = 'src/jogos/termometro/vocabulario.exemplo.gerado.js';
export const CSV_EXEMPLO = 'scripts/jogos/termometro/dados/fila.exemplo.csv';
export const CSV_VOCAB_EXEMPLO = 'scripts/jogos/termometro/dados/vocabulario.exemplo.csv';
/** Início provisório (TM-14): no futuro, para a staging ficar em ensaio. O PR de release troca pela data real. */
export const MARCADOR_INICIO = '2099-01-01';
export const COLUNAS_OBRIGATORIAS = Object.freeze(['id', 'dia', 'palavra', 'tema', 'revisado']);
export const COLUNAS_OPCIONAIS = Object.freeze(['nota']);
export const TEMAS = Object.freeze([
  'comida', 'casa', 'natureza', 'animais', 'corpo', 'profissões', 'objetos', 'lugares', 'transporte', 'esporte e lazer', 'tempo e clima',
  'roupas', 'escola e trabalho', 'música e arte',
]);
const MAX_LINHA_COMUM = 10000;
const LINHA_POUCO_COMUM = 5000;
const SIMILARIDADE_FRACA = 0.4;
const VIZINHOS_NO_RELATORIO = 30;
const JANELA = 30;

export const nomeDoVocabulario = (/** @type {number} */ n) => `src/jogos/termometro/vocabulario.v${n}.gerado.js`;
const arquivoVetores = (/** @type {number} */ n) => `${PASTA_FONTES}/vetores.v${n}.bin`;
const arquivoMeta = (/** @type {number} */ n) => `${PASTA_FONTES}/meta.v${n}.json`;

/** @param {string} s @returns {number} NaN se não for inteiro sem sinal */
const inteiro = (s) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : Number.NaN);

/**
 * Lê o texto de `dados/fila.csv`. As mensagens citam coluna, nunca o conteúdo.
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
    id: inteiro(v.id),
    dia: v.dia.trim() === '' ? null : inteiro(v.dia),
    palavra: v.palavra.trim().normalize('NFC'),
    tema: v.tema.trim().normalize('NFC').toLowerCase(),
    revisado: v.revisado.trim().toLowerCase(),
    nota: (v.nota ?? '').trim(),
  }));
  return { linhas, erros };
}

/** @typedef {ReturnType<typeof lerLinhas>['linhas'][number]} LinhaFila */

/**
 * O que o gancho precisa de um vocabulário.
 * @typedef {{ versao: number, palavras: string[], linhas: number[], classes: number[], vetores: Float32Array, dims: number }} DadosDoVocabulario
 */

/**
 * Regras do CSV da fila (seção 8.2). Mensagens com linha e coluna, nunca com o valor.
 * @param {LinhaFila[]} linhas @param {{ modo: 'final' | 'parcial' }} ctx @param {DadosDoVocabulario | null} dados
 */
export function validarLinhas(linhas, { modo }, dados) {
  /** @type {string[]} */
  const erros = [];
  /** @type {string[]} */
  const avisos = [];
  const final = modo === 'final';
  if (!dados) return { erros: ['vocabulário não encontrado: rode "npm run jogos:fila -- termometro --atualizar-modelo"'], avisos, linhasOrdenadas: [] };
  const idDe = new Map(dados.palavras.map((p, i) => [p, i]));
  /** @type {Map<number, number>} */
  const ids = new Map();
  /** @type {Map<number, LinhaFila>} */
  const porDia = new Map();
  /** @type {Map<number, number>} */
  const palavrasVistas = new Map();

  for (const l of linhas) {
    const erro = (/** @type {string} */ coluna, /** @type {string} */ msg) => erros.push(`linha ${l.numero}, coluna ${coluna}: ${msg}`);
    const aviso = (/** @type {string} */ coluna, /** @type {string} */ msg) => avisos.push(`linha ${l.numero}, coluna ${coluna}: ${msg}`);
    if (!Number.isSafeInteger(l.id) || l.id < 1) erro('id', 'deve ser um número inteiro a partir de 1');
    else if (ids.has(l.id)) erro('id', `repetido (já na linha ${ids.get(l.id)})`);
    else ids.set(l.id, l.numero);
    if (l.dia !== null && (!Number.isSafeInteger(l.dia) || l.dia < 1 || l.dia > 400)) erro('dia', 'deve ser vazio (reserva) ou um inteiro de 1 a 400');
    else if (l.dia !== null) {
      if (porDia.has(l.dia)) erro('dia', `dia ${l.dia} repetido (já na linha ${porDia.get(l.dia)?.numero})`);
      else porDia.set(l.dia, l);
    }
    const id = idDe.get(l.palavra);
    if (id === undefined) erro('palavra', 'deve ser uma palavra do vocabulário, na forma exata (com acento)');
    else {
      if (!(dados.classes[id] & BIT.NOUN)) erro('palavra', 'deve ser substantivo no PortiLexicon-UD');
      if (dados.linhas[id] > MAX_LINHA_COMUM) erro('palavra', `deve estar entre as ${MAX_LINHA_COMUM} palavras mais frequentes do modelo`);
      else if (dados.linhas[id] > LINHA_POUCO_COMUM) aviso('palavra', 'pouco comum (acima da posição 5.000 de frequência)');
      if (estaBloqueada(l.palavra)) erro('palavra', 'palavra bloqueada');
      if (palavrasVistas.has(id)) erro('palavra', `repetida (já na linha ${palavrasVistas.get(id)})`);
      else palavrasVistas.set(id, l.numero);
    }
    if (!TEMAS.includes(l.tema)) erro('tema', `deve ser um destes: ${TEMAS.join(', ')}`);
    if (l.revisado !== 'sim' && l.revisado !== 'nao') erro('revisado', 'deve ser "sim" ou "nao"');
    else if (l.revisado === 'nao' && final) erro('revisado', 'linha não revisada: revise e marque sim, ou rode com --rascunho');
  }

  const ordenadas = [...porDia.values()].sort((a, b) => /** @type {number} */ (a.dia) - /** @type {number} */ (b.dia));
  const maior = ordenadas.length ? /** @type {number} */ (ordenadas[ordenadas.length - 1].dia) : 0;
  if (final) {
    const lacunas = [];
    for (let d = 1; d <= maior; d++) if (!porDia.has(d)) lacunas.push(d);
    if (lacunas.length) erros.push(`faltam os dias: ${lacunas.join(', ')} (a sequência é 1, 2, 3… sem lacuna)`);
    if (ordenadas.length < JANELA) erros.push(`modo final: a fila tem ${ordenadas.length} dias e precisa de pelo menos ${JANELA}`);
  }
  ordenadas.forEach((l, i) => {
    const ant = ordenadas[i - 1];
    if (ant && ant.dia === /** @type {number} */ (l.dia) - 1 && ant.tema === l.tema) erros.push(`linha ${l.numero}, coluna tema: o mesmo tema do dia anterior`);
  });
  const porTema = new Map();
  for (const l of ordenadas.filter((x) => /** @type {number} */ (x.dia) <= JANELA)) porTema.set(l.tema, (porTema.get(l.tema) ?? 0) + 1);
  for (const [tema, n] of porTema) if (n > 5) avisos.push(`${JANELA} primeiros dias: o tema "${tema}" aparece ${n} vezes (o ideal é no máximo 5)`);
  return { erros, avisos, linhasOrdenadas: ordenadas };
}

/**
 * Descrição do jogo para o executarFilaDiaria.
 * @param {{ dados: DadosDoVocabulario | null, palavrasDe?: (vocab: number) => readonly string[] | null }} p
 * @returns {import('../fila-base.mjs').JogoDiarioFila & { _tempoMs: () => number }}
 */
export function criarJogo({ dados, palavrasDe = () => null }) {
  /** @type {Map<number, string[]>} */
  const relatorios = new Map();
  let tempo = 0;
  const palavraDoDia = (/** @type {any} */ d) => {
    const lista = d.vocab === dados?.versao ? dados.palavras : palavrasDe(d.vocab);
    if (!lista) throw new Error(`dia ${d.dia}: a lista do vocabulário usado por ele não está disponível`);
    const posicao = decodificarRanking(d.ranking, lista.length);
    const id = posicao ? posicao.indexOf(1) : -1;
    return id >= 0 ? lista[id] : null;
  };
  return {
    slug: SLUG,
    titulo: 'Termômetro',
    lerCsv: (texto) => lerLinhas(texto),
    validarLinhas: (linhas, ctx) => validarLinhas(linhas, ctx, dados),
    montarDia: (linha, ctx) => {
      const d = /** @type {DadosDoVocabulario} */ (dados);
      const secreta = d.palavras.indexOf(linha.palavra);
      const inicio = performance.now();
      const r = rankingDoDia(d.vetores, d.palavras.length, d.dims, secreta);
      tempo += performance.now() - inicio;
      const vizinhos = Array.from(r.ordem.subarray(1, VIZINHOS_NO_RELATORIO + 1), (id) => ({ palavra: d.palavras[id], sim: r.similaridade[id] }));
      if (vizinhos[0].sim < SIMILARIDADE_FRACA) ctx.avisos.push(`vizinhos fracos (a posição 2 tem similaridade ${vizinhos[0].sim.toFixed(2)}, abaixo de ${SIMILARIDADE_FRACA})`);
      const prefixo = chaveSemAcento(linha.palavra).slice(0, 5);
      if (vizinhos.slice(0, 10).filter((v) => chaveSemAcento(v.palavra).startsWith(prefixo)).length >= 3) ctx.avisos.push('fácil por derivação (3 ou mais dos 10 vizinhos começam com as mesmas 5 letras)');
      // "pouco comum" já vem de validarLinhas (com linha e coluna): aqui não repete o aviso.
      relatorios.set(linha.dia, [
        `Palavra: ${linha.palavra} · tema ${linha.tema}`,
        `Vizinhos: ${vizinhos.map((v) => `${v.palavra} (${v.sim.toFixed(2)})`).join(', ')}`,
      ]);
      return { dia: linha.dia, vocab: d.versao, ranking: r.ranking };
    },
    validarFila,
    itensDoDia: (d) => {
      const p = palavraDoDia(d);
      return p ? [`palavra:${chaveSemAcento(p)}`] : [];
    },
    formaDoDia: (d) => ({ vocab: d.vocab, ranking: d.ranking }),
    relatorioDia: (linha) => relatorios.get(linha.dia) ?? ['(sem relatório)'],
    _tempoMs: () => tempo,
  };
}

// ---------- Leitura e escrita de arquivos ----------

/** @param {Record<string, any>} deps */
function arquivos(deps) {
  const ler = deps.lerBinario || (async (/** @type {string} */ c) => {
    try { return await readFile(resolve(RAIZ, c)); } catch (e) { if (/** @type {any} */ (e)?.code === 'ENOENT') return null; throw e; }
  });
  const gravar = deps.gravarBinario || (async (/** @type {string} */ c, /** @type {string | Buffer} */ d) => {
    const caminho = resolve(RAIZ, c);
    await mkdir(dirname(caminho), { recursive: true });
    await writeFile(caminho, d);
  });
  const lerTexto = async (/** @type {string} */ c) => { const b = await ler(c); return b === null ? null : b.toString('utf8'); };
  return { ler, gravar, lerTexto };
}

/** Versões do vocabulário já publicadas (vocabulario-info.gerado.js). @param {Record<string, any>} deps */
async function lerInfo(deps) {
  if (deps.info) return /** @type {Record<number, { total: number, sha256: string }>} */ (deps.info);
  const { VOCABULARIOS } = await import(`${pathToFileURL(resolve(RAIZ, ARQUIVO_INFO)).href}?t=${Date.now()}`);
  return /** @type {Record<number, { total: number, sha256: string }>} */ (VOCABULARIOS);
}

const versoesReais = (/** @type {Record<number, unknown>} */ info) => Object.keys(info).map(Number).filter((n) => n >= 1).sort((a, b) => a - b);

// ---------- --atualizar-modelo ----------

/**
 * A fila real já usa essa versão do vocabulário? Como o módulo é cifrado, só dá para saber decifrando: com fila real e sem
 * chave (ou com chave que não abre), a resposta é "não sei" e quem chama trata como "em uso". Nunca mostra conteúdo.
 * @param {number} versao @param {Record<string, any>} deps @returns {Promise<boolean>}
 */
async function versaoEmUso(versao, deps) {
  const existente = await criarEntradaESaida(deps).lerModulo(ARQUIVO_FILA);
  if (existente === null || existente === undefined) return false;
  try {
    let fila = existente.fila;
    if (existente.formato === 'cifrado') {
      const chave = (deps.env || process.env)[VARIAVEL_CHAVE_FILAS];
      if (!chaveValida(chave)) return true;
      fila = JSON.parse(decifrar(existente.cifra, chave, aadDaFila(SLUG)));
    }
    return !Array.isArray(fila?.dias) || fila.dias.some((/** @type {any} */ d) => d?.vocab === versao);
  } catch {
    return true;
  }
}

/**
 * @param {{ semBaixar: boolean, novaVersao: boolean, fetchFn?: typeof fetch, log: (m: string) => void, deps: Record<string, any> }} p
 * @returns {Promise<number>}
 */
export async function atualizarModelo({ semBaixar, novaVersao, fetchFn = globalThis.fetch, log, deps }) {
  const { ler, gravar } = arquivos(deps);
  const linhasModelo = deps.linhasDoModelo ?? LINHAS_DO_MODELO;
  const dims = deps.dimensoes ?? DIMENSOES;
  const linhasBaixadas = deps.linhasBaixadas ?? LINHAS_BAIXADAS;
  const arquivoMatriz = `${PASTA_FONTES}/vetores-brutos.f32`;
  try {
    if (!semBaixar) {
      for (const f of deps.arquivosDeTexto ?? ARQUIVOS) {
        const dados = await baixar(fetchFn, f.url, { maximo: f.maximo });
        await gravar(`${PASTA_FONTES}/${f.arquivo}`, dados);
        log(`Baixado ${f.arquivo} (${(dados.length / 1048576).toFixed(1)} MB)`);
      }
      const inicio = await baixar(fetchFn, deps.urlMatriz ?? URL_MATRIZ, { maximo: BYTES_DO_CABECALHO, faixa: [0, BYTES_DO_CABECALHO - 1] });
      const cab = lerCabecalho(inicio, { nome: 'embeddings', linhas: linhasModelo, colunas: dims });
      const bytes = linhasBaixadas * dims * 4;
      const matriz = await baixar(fetchFn, deps.urlMatriz ?? URL_MATRIZ, {
        maximo: bytes, faixa: [cab.inicioDosDados, cab.inicioDosDados + bytes - 1],
      });
      await gravar(arquivoMatriz, matriz);
      log(`Baixadas as ${linhasBaixadas} primeiras linhas da matriz (${(matriz.length / 1048576).toFixed(1)} MB)`);
    }
    const textos = Object.fromEntries(await Promise.all(['NOUN', 'ADJ', 'VERB'].map(async (c) => [c, await ler(`${PASTA_FONTES}/${c}.tsv`)])));
    const vocabTxt = await ler(`${PASTA_FONTES}/vocab.txt`);
    const bruta = await ler(arquivoMatriz);
    if (Object.values(textos).some((t) => t === null) || vocabTxt === null || bruta === null) {
      log(`✖ Faltam arquivos em ${PASTA_FONTES}; rode sem --sem-baixar.`);
      return 1;
    }
    const voc = montarVocabulario(
      Object.fromEntries(Object.entries(textos).map(([c, t]) => [c, /** @type {Buffer} */ (t).toString('utf8')])), vocabTxt.toString('utf8'),
    );
    if (voc.palavras.length < (deps.minimoDePalavras ?? 1000)) {
      log(`✖ Vocabulário pequeno demais (${voc.palavras.length} palavras); confira as fontes.`);
      return 1;
    }
    const sha = sha256Das(voc.palavras);
    const info = await lerInfo(deps);
    const existentes = versoesReais(info);
    let versao = 1;
    if (existentes.length) {
      const ultima = existentes[existentes.length - 1];
      if (info[ultima].sha256 === sha) versao = ultima;
      else if (novaVersao) versao = ultima + 1;
      else if (!(await versaoEmUso(ultima, deps))) {
        versao = ultima;
        log(`Nenhuma fila real usa o vocabulário v${ultima} ainda: ele será substituído pelo novo.`);
      } else {
        log(`✖ O vocabulário v${ultima} já foi publicado e o novo é diferente (SHA-256 diferente). Uma fila real já usa essa versão (ou não consegui conferir: sem a chave ou sem ler o módulo) e trocar embaralharia os ids dos dias gerados. Para criar a v${ultima + 1}, use --nova-versao.`);
        return 1;
      }
    } else if (novaVersao) versao = 1;

    const bruto = lerMatriz(bruta, linhasBaixadas, dims);
    const vetores = new Float32Array(voc.palavras.length * dims);
    voc.linhas.forEach((linha, i) => vetores.set(bruto.subarray(linha * dims, (linha + 1) * dims), i * dims));
    normalizarVetores(vetores, voc.palavras.length, dims);
    await gravar(arquivoVetores(versao), Buffer.from(vetores.buffer));
    await gravar(arquivoMeta(versao), JSON.stringify({ linhas: voc.linhas, classes: voc.classes }));
    await gravar(nomeDoVocabulario(versao), moduloDoVocabulario({ versao, palavras: voc.palavras, licencas: LICENCAS }));
    await gravar(ARQUIVO_INFO, moduloDeInfo({ ...info, [versao]: { total: voc.palavras.length, sha256: sha } }));

    // Tempo do cálculo de 30 dias de teste (secretas sorteadas com semente fixa; nada é mostrado nem guardado).
    let s = 12345;
    const sorteio = () => (s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    const t0 = performance.now();
    for (let k = 0; k < 30; k++) rankingDoDia(vetores, voc.palavras.length, dims, Math.floor(sorteio() * voc.palavras.length));
    const ms = performance.now() - t0;
    log(`Vocabulário v${versao}: ${voc.palavras.length} palavras (substantivos ${voc.contagem.NOUN}, adjetivos ${voc.contagem.ADJ}, verbos ${voc.contagem.VERB}) · SHA-256 ${sha}`);
    log(`Vetores: ${voc.palavras.length} x ${dims} em ${arquivoVetores(versao)} · ranking de teste: ${(ms / 30).toFixed(1)} ms por dia (${ms.toFixed(0)} ms para 30 dias)`);
    return 0;
  } catch (erro) {
    log(`✖ Falha ao atualizar o modelo: ${/** @type {Error} */ (erro).message}`);
    return 1;
  }
}

// ---------- --exemplo ----------

/** @param {{ log: (m: string) => void, deps: Record<string, any> }} p @returns {Promise<number>} */
export async function gerarExemplo({ log, deps }) {
  const { lerTexto, gravar } = arquivos(deps);
  try {
    const vocab = await lerTexto(CSV_VOCAB_EXEMPLO);
    const fila = await lerTexto(CSV_EXEMPLO);
    if (vocab === null || fila === null) {
      log('✖ Faltam dados/vocabulario.exemplo.csv ou dados/fila.exemplo.csv.');
      return 1;
    }
    const { palavras, grupoDe } = lerVocabularioExemplo(vocab);
    const { vetores, dims } = vetoresDeExemplo(palavras, grupoDe);
    const dias = diasDoExemplo(fila, palavras, vetores, dims);
    const modulo = moduloDaFilaExemplo(dias);
    if (dias.some((d) => !decodificarRanking(d.ranking, palavras.length))) throw new Error('ranking de exemplo inválido');
    const info = await lerInfo(deps);
    await gravar(ARQUIVO_VOCAB_EXEMPLO, moduloDoVocabulario({ versao: 0, palavras, licencas: 'Vocabulário inventado para o ensaio. Não vem de nenhum modelo.', exemplo: true }));
    await gravar(ARQUIVO_INFO, moduloDeInfo({ ...info, 0: { total: palavras.length, sha256: sha256Das(palavras) } }));
    await gravar(ARQUIVO_EXEMPLO, modulo);
    log(`Exemplo: ${dias.length} dias · vocabulário inventado de ${palavras.length} palavras · ${ARQUIVO_EXEMPLO}`);
    return 0;
  } catch (erro) {
    log(`✖ Falha ao gerar o exemplo: ${/** @type {Error} */ (erro).message}`);
    return 1;
  }
}

// ---------- Início do jogo: --estreia= e marcador ----------

const RE_INICIO = /^(\s*inicio:\s*)(null|'[^']*')(,?)$/m;

/** Valor atual do `inicio` de um texto de módulo, ou undefined. @param {string} texto @returns {string | null | undefined} */
export function inicioDoTexto(texto) {
  const m = RE_INICIO.exec(texto);
  if (!m) return undefined;
  return m[2] === 'null' ? null : m[2].slice(1, -1);
}

/** Troca o valor do `inicio`. @param {string} texto @param {string} data */
export const trocarInicio = (texto, data) => texto.replace(RE_INICIO, (_, a, __, c) => `${a}'${data}'${c}`);

/** `inicio` que ainda pode mudar: null, o marcador ou uma data que ainda não chegou. @param {string | null | undefined} inicio @param {string} hoje */
const podeMudar = (inicio, hoje) => inicio === null || inicio === MARCADOR_INICIO || (typeof inicio === 'string' && inicio > hoje);

/**
 * `--estreia=AAAA-MM-DD`: grava a data no módulo da fila e no meta.js (as duas precisam ser iguais).
 * @param {{ data: string, agora: Date, log: (m: string) => void, deps: Record<string, any> }} p @returns {Promise<number>}
 */
export async function aplicarEstreia({ data, agora, log, deps }) {
  const { lerTexto, gravar } = arquivos(deps);
  const hoje = diaDeBrasilia(agora.getTime());
  if (!diaValido(data)) { log('✖ --estreia precisa de uma data AAAA-MM-DD válida.'); return 1; }
  if (data < hoje) { log('✖ A data da estreia não pode ser anterior a hoje.'); return 1; }
  const modulo = await lerTexto(ARQUIVO_FILA);
  const meta = await lerTexto(ARQUIVO_META);
  if (modulo === null || meta === null) { log('✖ Não achei o módulo da fila ou o meta.js.'); return 1; }
  const doModulo = inicioDoTexto(modulo);
  const doMeta = inicioDoTexto(meta);
  if (doModulo === undefined || doMeta === undefined) { log('✖ Gere a fila antes (o módulo ainda não tem fila) ou confira o campo inicio do meta.js.'); return 1; }
  if (!podeMudar(doModulo, hoje) || !podeMudar(doMeta, hoje)) { log('✖ O jogo já começou (ou tem dia publicado): a data de estreia não muda mais.'); return 1; }
  const dias = /totalDias:\s*(\d+)/.exec(modulo)?.[1];
  await gravar(ARQUIVO_FILA, trocarInicio(modulo, data));
  await gravar(ARQUIVO_META, trocarInicio(meta, data));
  log(`Estreia definida: ${data} · ${dias ?? '?'} dias na fila.`);
  return 0;
}

/**
 * Depois de gerar a fila: `inicio: null` vira o marcador provisório (TM-14). Só mexe no arquivo que acabou de ser gerado
 * (o `--saida=` de quem testa, ou o módulo do jogo).
 * @param {string} arquivo @param {Record<string, any>} deps @param {(m: string) => void} log
 */
async function gravarMarcador(arquivo, deps, log) {
  const { lerTexto, gravar } = arquivos(deps);
  const texto = await lerTexto(arquivo);
  if (texto !== null && inicioDoTexto(texto) === null) {
    await gravar(arquivo, trocarInicio(texto, MARCADOR_INICIO));
    log(`Início provisório ${MARCADOR_INICIO} gravado (o PR de release grava a data com --estreia=).`);
  }
}

/** Carrega o vocabulário público mais novo e os vetores dele; null se ainda não foi gerado. @param {Record<string, any>} deps */
async function carregarDados(deps) {
  const { ler } = arquivos(deps);
  const info = await lerInfo(deps);
  const versoes = versoesReais(info);
  if (!versoes.length) return null;
  const versao = versoes[versoes.length - 1];
  const palavras = deps.palavras ?? (await import(`${pathToFileURL(resolve(RAIZ, nomeDoVocabulario(versao))).href}?t=${Date.now()}`)).default;
  const vetoresBin = await ler(arquivoVetores(versao));
  const metaTexto = await ler(arquivoMeta(versao));
  if (!vetoresBin || !metaTexto) return null;
  const meta = JSON.parse(metaTexto.toString('utf8'));
  const copia = new Uint8Array(vetoresBin.length);
  copia.set(vetoresBin);
  const dims = deps.dimensoes ?? DIMENSOES;
  return /** @type {DadosDoVocabulario} */ ({ versao, palavras, linhas: meta.linhas, classes: meta.classes, vetores: new Float32Array(copia.buffer), dims });
}

/**
 * @param {string[]} argv
 * @param {Record<string, any>} [deps] trocas para os testes (arquivos, rede, relógio) e as de executarFilaDiaria
 * @returns {Promise<number>} código de saída
 */
export async function executar(argv, deps = {}) {
  const log = deps.log || ((/** @type {string} */ m) => console.log(m));
  const agora = deps.agora || new Date();
  const estreia = argv.map((a) => /^--estreia=(.*)$/.exec(a)).find(Boolean);
  const modos = [Boolean(estreia), argv.includes('--exemplo'), argv.includes('--atualizar-modelo')].filter(Boolean).length;
  if (modos > 1 || (modos === 1 && argv.some((a) => /^--(saida|csv|relatorio)=/.test(a)))) {
    log('✖ --estreia=, --exemplo e --atualizar-modelo não se combinam entre si nem com --saida=, --csv= ou --relatorio=.');
    return 1;
  }
  if (estreia) return aplicarEstreia({ data: estreia[1], agora, log, deps });
  if (argv.includes('--atualizar-modelo')) {
    return atualizarModelo({ semBaixar: argv.includes('--sem-baixar'), novaVersao: argv.includes('--nova-versao'), fetchFn: deps.fetchFn, log, deps });
  }
  if (argv.includes('--exemplo')) return gerarExemplo({ log, deps });

  const verificando = argv.includes('--verificar');
  const dados = verificando ? null : await carregarDados(deps);
  const exemplo = await lerExemplo(deps);
  const jogo = criarJogo({ dados, palavrasDe: (v) => (v === 0 ? exemplo : null) });
  const codigo = await executarFilaDiaria(argv, jogo, { ...deps, agora, log });
  const saida = lerArgs(argv, SLUG).saida;
  if (verificando) {
    const texto = await arquivos(deps).lerTexto(saida);
    if (texto !== null && inicioDoTexto(texto) === MARCADOR_INICIO) log(`⚠ Início provisório (${MARCADOR_INICIO}): defina a data no PR de release com --estreia=AAAA-MM-DD.`);
    return codigo;
  }
  if (codigo === 0) {
    await gravarMarcador(saida, deps, log);
    log(`Tempo de cálculo dos rankings: ${jogo._tempoMs().toFixed(0)} ms.`);
  }
  return codigo;
}

/** Palavras do vocabulário de exemplo, para reconhecer o exemplo na comparação com a fila real. Só a falta do arquivo dá null; outro erro lança. @param {Record<string, any>} deps */
export async function lerExemplo(deps) {
  if (deps.palavrasDoExemplo) return deps.palavrasDoExemplo;
  const importar = deps.importarExemplo || ((/** @type {string} */ url) => import(url));
  try {
    return (await importar(pathToFileURL(resolve(RAIZ, ARQUIVO_VOCAB_EXEMPLO)).href)).default;
  } catch (erro) {
    const codigo = /** @type {any} */ (erro)?.code;
    if (codigo === 'ERR_MODULE_NOT_FOUND' || codigo === 'ENOENT') return null;
    throw erro;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  executar(process.argv.slice(2)).then((c) => { process.exitCode = c; }, () => {
    console.error('✖ Erro inesperado no script de fila.');
    process.exitCode = 1;
  });
}
