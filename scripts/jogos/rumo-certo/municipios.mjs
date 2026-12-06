// @ts-check
// Tabela pública de municípios do Rumo Certo (docs/jogos/rumo-certo/PLANO.md, seções 6.1 a 6.4 e RC-17).
//
//   fontes do IBGE (scripts/jogos/rumo-certo/fontes/, fora do git) → junção e conferências →
//   src/jogos/rumo-certo/municipios.gerado.js (versionado, dado público) e scripts/jogos/rumo-certo/polos.json
//
// Uso: npm run jogos:fila -- rumo-certo --atualizar-municipios [--sem-baixar]
// `--sem-baixar` usa os arquivos que já estão em fontes/. O terminal mostra só contagens. Qualquer falha de conferência
// sai com 1 sem gravar nada.
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { RAIZ } from '../fila-base.mjs';
import { CAPITAIS, codigoPlausivel, ufDoCodigo } from '../../../src/jogos/rumo-certo/geo.js';
import { codificacaoDoCpg, extrairDoZip, lerDbf } from './leitores.mjs';

export const PASTA_FONTES = 'scripts/jogos/rumo-certo/fontes';
export const ARQUIVO_TABELA = 'src/jogos/rumo-certo/municipios.gerado.js';
export const ARQUIVO_POLOS = 'scripts/jogos/rumo-certo/polos.json';
const TEMPO_LIMITE_MS = 120000;
const TAMANHO_MAXIMO = 100 * 1024 * 1024;
const MAX_REDIRECIONAMENTOS = 5;
const USER_AGENT = 'Mozilla/5.0 (compatible; atualizador-de-municipios)';

const DBF_LOCALIDADES = 'BR_localidades_2022';
const DBF_MAR = 'Sedes_Municipios_Defrontantes_com_o_Mar_2024';

/**
 * Fontes (RC-04). `id` é a chave interna; `arquivo` é o nome em fontes/.
 * @type {readonly { id: string, nome: string, arquivo: string, url: string }[]}
 */
export const FONTES = Object.freeze([
  {
    id: 'localidades-api', nome: 'IBGE, API de Localidades (municípios, UF e regiões)', arquivo: 'municipios.json',
    url: 'https://servicodados.ibge.gov.br/api/v1/localidades/municipios?view=nivelado',
  },
  {
    id: 'localidades-br', nome: 'IBGE, Localidades do Brasil 2022 (sedes municipais)', arquivo: 'Localidades_Brasil_shp.zip',
    url: 'https://geoftp.ibge.gov.br/organizacao_do_territorio/estrutura_territorial/localidades/Localidades_do_Brasil/2022/Localidades_Brasil_shp.zip',
  },
  {
    id: 'censo', nome: 'IBGE, Censo Demográfico 2022 (população), SIDRA tabela 4714', arquivo: 'censo-2022.json',
    url: 'https://apisidra.ibge.gov.br/values/t/4714/n6/all/v/93/p/2022',
  },
  {
    id: 'estimativa', nome: 'IBGE, Estimativas da população (SIDRA tabela 6579), só para quem não tem Censo', arquivo: 'estimativa.json',
    url: 'https://apisidra.ibge.gov.br/values/t/6579/n6/all/v/9324/p/last%201',
  },
  {
    id: 'mar', nome: 'IBGE, Municípios Defrontantes com o Mar 2024 (litoral)', arquivo: 'Sedes_Municipios_Defrontantes_com_o_Mar_2024_shp.zip',
    url: 'https://geoftp.ibge.gov.br/organizacao_do_territorio/estrutura_territorial/municipios_defrontantes_com_o_mar/2024/Sedes_Municipios_Defrontantes_com_o_Mar_2024_shp.zip',
  },
]);

const LIMITES = Object.freeze({
  municipiosMin: 5560, municipiosMax: 5600, litoralMin: 270, litoralMax: 290, latMin: -34, latMax: 6, lonMin: -74, lonMax: -28,
});

/** @param {string} texto */
export const normalizarNome = (texto) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** @param {number} n */
const milhar = (n) => new Intl.NumberFormat('pt-BR').format(n);

/**
 * Lê o JSON da API de Localidades (visão nivelada).
 * @param {unknown} json
 * @returns {{ codigo: number, nome: string, uf: string, imediata: string, intermediaria: string }[]}
 */
export function lerLocalidadesApi(json) {
  if (!Array.isArray(json)) throw new Error('API de Localidades: formato inesperado');
  return json.map((m) => ({
    codigo: Number(m?.['municipio-id']),
    nome: String(m?.['municipio-nome'] ?? '').trim(),
    uf: String(m?.['UF-sigla'] ?? ''),
    imediata: String(m?.['regiao-imediata-nome'] ?? ''),
    intermediaria: String(m?.['regiao-intermediaria-nome'] ?? ''),
  }));
}

/**
 * Lê uma resposta do SIDRA (a 1ª linha é o cabeçalho). Valores que não são número inteiro positivo ("...", "-", "X") ficam de fora.
 * @param {unknown} json
 * @returns {Map<number, number>} código → população
 */
export function lerSidra(json) {
  if (!Array.isArray(json) || json.length < 2) throw new Error('SIDRA: formato inesperado');
  /** @type {Map<number, number>} */
  const mapa = new Map();
  for (const linha of json.slice(1)) {
    const codigo = Number(linha?.D1C);
    const valor = /^\d+$/.test(String(linha?.V ?? '')) ? Number(linha.V) : 0;
    if (Number.isSafeInteger(codigo) && valor > 0) mapa.set(codigo, valor);
  }
  return mapa;
}

/** Lê o DBF de dentro de um ZIP, com a codificação do .cpg. @param {Buffer} zip @param {string} base @param {string[]} campos */
function lerDbfDoZip(zip, base, campos) {
  const pedidos = [`${base}.dbf`];
  let tentouCpg = true;
  /** @type {Map<string, Buffer>} */
  let achados;
  try {
    achados = extrairDoZip(zip, [...pedidos, `${base}.cpg`]);
  } catch {
    tentouCpg = false;
    achados = extrairDoZip(zip, pedidos);
  }
  const cpg = tentouCpg ? /** @type {Buffer} */ (achados.get(`${base}.cpg`.toLowerCase())).toString('latin1') : null;
  return lerDbf(/** @type {Buffer} */ (achados.get(`${base}.dbf`.toLowerCase())), { campos, codificacao: codificacaoDoCpg(cpg) });
}

/**
 * Sedes das localidades: `Sede Municipal`, mais a capital federal (`Capital Federal`) e o distrito estadual (sem sede municipal).
 * @param {Buffer} zip
 * @returns {Map<number, { lat: number, lon: number }>}
 */
export function lerSedes(zip) {
  const { registros } = lerDbfDoZip(zip, DBF_LOCALIDADES, ['CD_MUN', 'CT_LOCALID', 'SCT_LOCALI', 'LAT_LOCALI', 'LONG_LOCAL']);
  /** @type {Map<number, { lat: number, lon: number }>} */
  const sedes = new Map();
  for (const r of registros) {
    const ehSede = r.SCT_LOCALI === 'Sede Municipal' || r.SCT_LOCALI === 'Capital Federal' || r.CT_LOCALID.startsWith('Distrito Estadual');
    if (!ehSede) continue;
    const codigo = Number(r.CD_MUN);
    const lat = Number(r.LAT_LOCALI);
    const lon = Number(r.LONG_LOCAL);
    if (!Number.isSafeInteger(codigo) || !Number.isFinite(lat) || !Number.isFinite(lon) || r.LAT_LOCALI === '' || r.LONG_LOCAL === '') continue;
    if (!sedes.has(codigo)) sedes.set(codigo, { lat, lon });
  }
  return sedes;
}

/** Códigos dos municípios defrontantes com o mar. @param {Buffer} zip @returns {Set<number>} */
export function lerLitoral(zip) {
  const { registros } = lerDbfDoZip(zip, DBF_MAR, ['CD_MUN']);
  return new Set(registros.map((r) => Number(r.CD_MUN)).filter((c) => Number.isSafeInteger(c)));
}

/**
 * Junta as fontes e confere (seção 6.4, passo 3). Devolve os municípios ordenados por código, os polos e as contagens, ou os erros.
 * Mensagens sem nome de município: citam só a contagem e a regra.
 * @param {{
 *   api: ReturnType<typeof lerLocalidadesApi>, sedes: Map<number, { lat: number, lon: number }>, censo: Map<number, number>,
 *   estimativa: Map<number, number>, litoral: Set<number>,
 * }} f
 */
export function juntar({ api, sedes, censo, estimativa, litoral }) {
  /** @type {string[]} */
  const erros = [];
  const conferir = (/** @type {number} */ n, /** @type {string} */ msg) => { if (n > 0) erros.push(`${n} município(s) ${msg}`); };
  if (api.length < LIMITES.municipiosMin || api.length > LIMITES.municipiosMax) erros.push(`a API trouxe ${api.length} municípios (esperado de ${LIMITES.municipiosMin} a ${LIMITES.municipiosMax})`);
  const ordenados = [...api].sort((a, b) => a.codigo - b.codigo);
  const conhecidos = new Set(ordenados.map((m) => m.codigo));
  if (conhecidos.size !== ordenados.length) erros.push('há código de município repetido na API');
  conferir(ordenados.filter((m) => !codigoPlausivel(m.codigo)).length, 'com código que não confere (se for exceção legítima do dígito verificador, atualize EXCECOES_DV em geo.js)');
  conferir(ordenados.filter((m) => m.nome === '' || m.uf === '' || m.uf !== ufDoCodigo(m.codigo)).length, 'sem nome ou com UF que não bate com o código');
  for (const c of CAPITAIS) if (!conhecidos.has(c)) erros.push('falta uma capital na tabela');

  /** @type {number[]} */
  const estimados = [];
  /** @type {{ codigo: number, nome: string, lat: number, lon: number, pop: number }[]} */
  const municipios = [];
  let semSede = 0;
  let foraDoBrasil = 0;
  let semPopulacao = 0;
  for (const m of ordenados) {
    const sede = sedes.get(m.codigo);
    if (!sede) { semSede++; continue; }
    const lat = Math.round(sede.lat * 1000);
    const lon = Math.round(sede.lon * 1000);
    if (lat < LIMITES.latMin * 1000 || lat > LIMITES.latMax * 1000 || lon < LIMITES.lonMin * 1000 || lon > LIMITES.lonMax * 1000) { foraDoBrasil++; continue; }
    let pop = censo.get(m.codigo) ?? 0;
    if (pop === 0) {
      pop = estimativa.get(m.codigo) ?? 0;
      if (pop > 0) estimados.push(m.codigo);
    }
    if (pop <= 0) { semPopulacao++; continue; }
    municipios.push({ codigo: m.codigo, nome: m.nome, lat, lon, pop });
  }
  conferir(semSede, 'sem sede nas Localidades do Brasil');
  conferir(foraDoBrasil, 'com sede fora do Brasil');
  conferir(semPopulacao, 'sem população (nem Censo, nem estimativa)');
  const codigosLitoral = [...litoral].sort((a, b) => a - b);
  conferir(codigosLitoral.filter((c) => !conhecidos.has(c)).length, 'do litoral que não estão na API');
  if (codigosLitoral.length < LIMITES.litoralMin || codigosLitoral.length > LIMITES.litoralMax) {
    erros.push(`${codigosLitoral.length} municípios no litoral (esperado de ${LIMITES.litoralMin} a ${LIMITES.litoralMax})`);
  }
  const polos = ordenados
    .filter((m) => normalizarNome(m.nome) === normalizarNome(m.imediata) || normalizarNome(m.nome) === normalizarNome(m.intermediaria))
    .map((m) => m.codigo);
  return { erros, municipios, litoral: codigosLitoral, estimados, polos };
}

/**
 * Monta o objeto da tabela (seção 6.1): colunas, código em diferenças, coordenadas × 1.000.
 * @param {ReturnType<typeof juntar>['municipios']} municipios
 * @param {{ litoral: number[], estimados: number[], geradoEm: string, fontes: { nome: string, url: string, coletadoEm: string }[] }} extra
 */
export function montarTabela(municipios, { litoral, estimados, geradoEm, fontes }) {
  let anterior = 0;
  return {
    versao: 1,
    geradoEm,
    fontes,
    codigo: municipios.map((m) => { const d = m.codigo - anterior; anterior = m.codigo; return d; }),
    nome: municipios.map((m) => m.nome),
    lat: municipios.map((m) => m.lat),
    lon: municipios.map((m) => m.lon),
    pop: municipios.map((m) => m.pop),
    litoral,
    estimada: estimados,
  };
}

/** Texto do módulo gerado. O JSON vai entre aspas simples: escapa `\` e `'`. @param {object} tabela */
export function tabelaComoModulo(tabela) {
  const json = JSON.stringify(tabela).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return [
    '// Gerado por npm run jogos:fila -- rumo-certo --atualizar-municipios. Não edite à mão.',
    '// Fonte: IBGE (seção 6.2 de docs/jogos/rumo-certo/PLANO.md). Dados públicos, uso com citação da fonte.',
    `export default JSON.parse('${json}');`,
    '',
  ].join('\n');
}

/** Busca um arquivo com tempo limite. @param {typeof fetch} fetchFn @param {string} url @returns {Promise<Buffer>} */
async function baixar(fetchFn, url) {
  let alvo = url;
  for (let salto = 0; salto <= MAX_REDIRECIONAMENTOS; salto++) {
    const r = await fetchFn(alvo, { signal: AbortSignal.timeout(TEMPO_LIMITE_MS), headers: { 'user-agent': USER_AGENT }, redirect: 'manual' });
    if (r.status >= 300 && r.status < 400) {
      const destino = r.headers?.get?.('location');
      let proximo = null;
      try { proximo = destino ? new URL(destino, alvo) : null; } catch { proximo = null; }
      if (!proximo || proximo.protocol !== 'https:') throw new Error('redirecionamento recusado (só https)');
      alvo = proximo.href;
      continue;
    }
    if (!r.ok) throw new Error(`resposta ${r.status}`);
    const declarado = Number(r.headers?.get?.('content-length') ?? 0);
    if (declarado > TAMANHO_MAXIMO) throw new Error('arquivo grande demais');
    const dados = Buffer.from(await r.arrayBuffer());
    if (dados.length > TAMANHO_MAXIMO) throw new Error('arquivo grande demais');
    return dados;
  }
  throw new Error('redirecionamentos demais');
}

/** Parse de JSON sem mostrar o texto no erro. @param {Buffer} buf @param {string} nome */
function lerJson(buf, nome) {
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch {
    throw new Error(`${nome}: JSON ilegível`);
  }
}

/**
 * `--atualizar-municipios`.
 * @param {{
 *   semBaixar?: boolean, fetchFn?: typeof fetch, log: (m: string) => void, agora?: Date,
 *   ler?: (caminho: string) => Promise<Buffer | null>, gravar?: (caminho: string, dados: string | Buffer) => Promise<void>,
 * }} p
 * @returns {Promise<number>} código de saída
 */
export async function atualizarMunicipios({ semBaixar = false, fetchFn = globalThis.fetch, log, agora = new Date(), ler, gravar }) {
  const lerArq = ler || (async (/** @type {string} */ c) => {
    try { return await readFile(resolve(RAIZ, c)); } catch (e) { if (/** @type {any} */ (e)?.code === 'ENOENT') return null; throw e; }
  });
  const gravarArq = gravar || (async (/** @type {string} */ c, /** @type {string | Buffer} */ d) => {
    const caminho = resolve(RAIZ, c);
    await mkdir(dirname(caminho), { recursive: true });
    await writeFile(caminho, d);
  });
  const dataDe = (/** @type {Date} */ d) => d.toISOString().slice(0, 10);
  try {
    /** @type {Map<string, Buffer>} */
    const arquivos = new Map();
    /** @type {{ nome: string, url: string, coletadoEm: string }[]} */
    const fontes = [];
    for (const f of FONTES) {
      const caminho = `${PASTA_FONTES}/${f.arquivo}`;
      let dados;
      let coletadoEm = dataDe(agora);
      if (semBaixar) {
        dados = await lerArq(caminho);
        if (dados === null) throw new Error(`fonte ausente em ${PASTA_FONTES}/ (${f.id}); rode sem --sem-baixar`);
        if (!ler) coletadoEm = dataDe((await stat(resolve(RAIZ, caminho))).mtime);
      } else {
        try {
          dados = await baixar(fetchFn, f.url);
        } catch (e) {
          throw new Error(`não consegui baixar a fonte ${f.id} (${/** @type {Error} */ (e).message})`);
        }
        await gravarArq(caminho, dados);
      }
      arquivos.set(f.id, dados);
      fontes.push({ nome: f.nome, url: f.url, coletadoEm });
    }
    const pegar = (/** @type {string} */ id) => /** @type {Buffer} */ (arquivos.get(id));
    const r = juntar({
      api: lerLocalidadesApi(lerJson(pegar('localidades-api'), 'API de Localidades')),
      sedes: lerSedes(pegar('localidades-br')),
      censo: lerSidra(lerJson(pegar('censo'), 'Censo')),
      estimativa: lerSidra(lerJson(pegar('estimativa'), 'estimativa')),
      litoral: lerLitoral(pegar('mar')),
    });
    if (r.erros.length) {
      for (const e of r.erros) log(`✖ ${e}`);
      log('Tabela NÃO gerada.');
      return 1;
    }
    const geradoEm = dataDe(agora);
    const tabela = montarTabela(r.municipios, { litoral: r.litoral, estimados: r.estimados, geradoEm, fontes });
    await gravarArq(ARQUIVO_TABELA, tabelaComoModulo(tabela));
    await gravarArq(ARQUIVO_POLOS, `${JSON.stringify({
      versao: 1, geradoEm, fonte: 'IBGE, API de Localidades: município que dá nome à sua região imediata ou intermediária', codigos: r.polos,
    })}\n`);
    log(`${milhar(r.municipios.length)} municípios, ${milhar(r.litoral.length)} no litoral, ${milhar(r.estimados.length)} com população estimada, ${milhar(r.polos.length)} polos.`);
    log(`Gravado: ${ARQUIVO_TABELA} e ${ARQUIVO_POLOS}`);
    return 0;
  } catch (erro) {
    log(`✖ ${/** @type {Error} */ (erro).message}`);
    log('Tabela NÃO gerada.');
    return 1;
  }
}
