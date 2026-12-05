// Série do IPCA (número-índice) e correção pela inflação do Quanto Custava? (docs/jogos/quanto-custava/PLANO.md, QC-13 a QC-15).
// A conta é feita aqui, na hora de gerar a fila: o servidor e o aparelho só recebem o valor pronto.
// Fonte: IBGE, SIDRA, tabela 1737, variável 2266 (IPCA, número-índice, base dezembro de 1993 = 100), Brasil, mensal.
// A série fica versionada em ipca.json (dado público); `npm run jogos:fila -- quanto-custava --atualizar-ipca` a atualiza.

export const URL_SERIE_IPCA = 'https://apisidra.ibge.gov.br/values/t/1737/n1/all/v/2266/p/all';
import { URL_TABELA_IPCA } from '../../../src/jogos/quanto-custava/textos.js';

export { URL_TABELA_IPCA };
export const FONTE_IPCA = 'IBGE, SIDRA, tabela 1737, variável 2266: IPCA, número-índice (base: dezembro de 1993 = 100), Brasil, mensal';
export const ARQUIVO_IPCA = 'scripts/jogos/quanto-custava/ipca.json';
const MESES_MINIMOS = 120;

/** Período do preço para o IPCA: "AAAA" (média anual) ou "AAAA-MM" (um mês). */
export const RE_PERIODO_IPCA = /^(\d{4})(?:-(0[1-9]|1[0-2]))?$/;

/** @param {number} ano @param {number} mes */
const chaveDoMes = (ano, mes) => `${ano}-${String(mes).padStart(2, '0')}`;

/**
 * Índice do período: o do mês, ou a média dos 12 índices do ano (que precisam existir todos).
 * @param {Record<string, number>} indices
 * @param {string} periodo "AAAA" ou "AAAA-MM"
 * @returns {number | null}
 */
export function indiceDoPeriodo(indices, periodo) {
  const m = typeof periodo === 'string' ? RE_PERIODO_IPCA.exec(periodo) : null;
  if (!m) return null;
  if (m[2]) {
    const v = indices[periodo];
    return Number.isFinite(v) && v > 0 ? v : null;
  }
  let soma = 0;
  for (let mes = 1; mes <= 12; mes++) {
    const v = indices[chaveDoMes(Number(m[1]), mes)];
    if (!Number.isFinite(v) || v <= 0) return null;
    soma += v;
  }
  return soma / 12;
}

/**
 * corrigido = preço × índice(mês de referência) / índice(período do item), arredondado ao centavo.
 * O mês de referência é o último da série. Devolve null se o período não tem índice (ou não é anterior à referência).
 * @param {number} precoCentavos
 * @param {{ ultimoMes: string, indices: Record<string, number> }} serie
 * @param {string} periodo
 * @returns {{ corrigidoCentavos: number, refCorrecao: string } | null}
 */
export function corrigirPreco(precoCentavos, serie, periodo) {
  const base = indiceDoPeriodo(serie.indices, periodo);
  const ref = serie.indices[serie.ultimoMes];
  if (base === null || !Number.isFinite(ref) || !(ref > 0)) return null;
  const corrigidoCentavos = Math.round((precoCentavos * ref) / base);
  if (!Number.isSafeInteger(corrigidoCentavos) || corrigidoCentavos < 1) return null;
  return { corrigidoCentavos, refCorrecao: serie.ultimoMes };
}

/**
 * Confere a forma do ipca.json: meses seguidos até o último, valores positivos.
 * @param {any} serie
 * @returns {string[]} problemas
 */
export function validarSerie(serie) {
  /** @type {string[]} */
  const erros = [];
  if (!serie || typeof serie !== 'object') return ['a série do IPCA deve ser um objeto'];
  for (const c of ['fonte', 'url', 'tabela', 'coletadoEm', 'ultimoMes']) if (typeof serie[c] !== 'string' || serie[c] === '') erros.push(`série do IPCA sem ${c}`);
  const ind = serie.indices;
  if (!ind || typeof ind !== 'object') return [...erros, 'série do IPCA sem indices'];
  const chaves = Object.keys(ind).sort();
  if (chaves.length < MESES_MINIMOS) erros.push(`série do IPCA com poucos meses (${chaves.length})`);
  if (chaves.some((k) => !/^\d{4}-(0[1-9]|1[0-2])$/.test(k) || !(ind[k] > 0))) erros.push('série do IPCA com mês ou valor inválido');
  else if (chaves.length) {
    if (chaves[chaves.length - 1] !== serie.ultimoMes) erros.push('ultimoMes não é o último mês da série');
    for (let i = 1; i < chaves.length; i++) {
      const [a, m] = chaves[i - 1].split('-').map(Number);
      if (chaves[i] !== (m === 12 ? chaveDoMes(a + 1, 1) : chaveDoMes(a, m + 1))) {
        erros.push(`série do IPCA com mês faltando depois de ${chaves[i - 1]}`);
        break;
      }
    }
  }
  return erros;
}

/**
 * Lê a resposta da SIDRA (lista de objetos; o primeiro é o cabeçalho) e monta a série.
 * @param {any} json
 * @param {{ hoje: string }} p
 */
export function serieDaSidra(json, { hoje }) {
  if (!Array.isArray(json) || json.length < 2) throw new Error('resposta da SIDRA inesperada');
  /** @type {Record<string, number>} */
  const indices = {};
  for (const linha of json.slice(1)) {
    const m = /^(\d{4})(\d{2})$/.exec(String(linha?.D3C));
    const v = Number(linha?.V);
    if (!m || !(v > 0)) throw new Error('linha da SIDRA inesperada');
    indices[`${m[1]}-${m[2]}`] = v;
  }
  const chaves = Object.keys(indices).sort();
  const serie = {
    fonte: FONTE_IPCA, url: URL_SERIE_IPCA, tabela: URL_TABELA_IPCA, coletadoEm: hoje, ultimoMes: chaves[chaves.length - 1],
    indices: Object.fromEntries(chaves.map((k) => [k, indices[k]])),
  };
  const problemas = validarSerie(serie);
  if (problemas.length) throw new Error(problemas[0]);
  return serie;
}

/**
 * Texto do ipca.json: um mês por linha, para o diff mostrar só o que mudou.
 * @param {ReturnType<typeof serieDaSidra>} s
 */
export function serieComoTexto(s) {
  const meses = Object.entries(s.indices).map(([k, v]) => `    ${JSON.stringify(k)}: ${v}`).join(',\n');
  return `{\n  "fonte": ${JSON.stringify(s.fonte)},\n  "url": ${JSON.stringify(s.url)},\n  "tabela": ${JSON.stringify(s.tabela)},\n`
    + `  "coletadoEm": ${JSON.stringify(s.coletadoEm)},\n  "ultimoMes": ${JSON.stringify(s.ultimoMes)},\n  "indices": {\n${meses}\n  }\n}\n`;
}

/**
 * Busca a série na SIDRA e grava o ipca.json. Só mostra contagens (nunca conteúdo da fila).
 * @param {{ fetchFn: typeof fetch, gravar: (caminho: string, texto: string) => Promise<void>, lerAtual: () => Promise<any | null>, hoje: string, log: (m: string) => void }} p
 * @returns {Promise<number>} código de saída
 */
export async function atualizarIpca({ fetchFn, gravar, lerAtual, hoje, log }) {
  let serie;
  try {
    const resposta = await fetchFn(URL_SERIE_IPCA, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
    if (!resposta.ok) throw new Error(`a SIDRA respondeu ${resposta.status}`);
    serie = serieDaSidra(await resposta.json(), { hoje });
  } catch (erro) {
    log(`✖ Não consegui atualizar o IPCA: ${/** @type {Error} */ (erro).message}`);
    return 1;
  }
  const atual = await lerAtual();
  if (atual?.ultimoMes && atual.ultimoMes > serie.ultimoMes) {
    log(`✖ A série nova termina em ${serie.ultimoMes}, antes da atual (${atual.ultimoMes}); nada foi gravado.`);
    return 1;
  }
  await gravar(ARQUIVO_IPCA, serieComoTexto(serie));
  log(`IPCA atualizado: ${Object.keys(serie.indices).length} meses, último ${serie.ultimoMes}. Arquivo: ${ARQUIVO_IPCA}`);
  return 0;
}
