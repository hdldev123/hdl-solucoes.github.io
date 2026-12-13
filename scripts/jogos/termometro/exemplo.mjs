// @ts-check
// Fila de exemplo do Termômetro (docs/jogos/termometro/PLANO.md, seção 8.4): um vocabulário pequeno inventado e vetores
// inventados, sem relação com o modelo real. Os dois ficam públicos (src/ e api/_lib/) e valem só no ensaio.
import { lerCsv } from '../disco-de-ouro/csv.mjs';
import { rankingDoDia, normalizarVetores } from './ranking.mjs';
import { chaveSemAcento } from './vocabulario.mjs';

export const DIMENSOES_EXEMPLO = 12;
export const GERADO_EM_EXEMPLO = '2026-12-06T00:00:00.000Z';

/**
 * Lê `dados/vocabulario.exemplo.csv` (colunas palavra e grupo) e põe as palavras na ordem do TM-03 (chave sem acento).
 * @param {string} texto
 * @returns {{ palavras: string[], grupoDe: Map<string, string> }}
 */
export function lerVocabularioExemplo(texto) {
  const { cabecalho, linhas } = lerCsv(texto);
  if (cabecalho.join() !== 'palavra,grupo') throw new Error('vocabulario.exemplo.csv: o cabeçalho deve ser palavra,grupo');
  /** @type {Map<string, string>} */
  const grupoDe = new Map();
  for (const { numero, valores } of linhas) {
    const p = valores.palavra.trim();
    if (!/^[a-záàâãéêíóôõúç]{2,}$/.test(p) || grupoDe.has(p)) throw new Error(`vocabulario.exemplo.csv, linha ${numero}: palavra inválida ou repetida`);
    grupoDe.set(p, valores.grupo.trim());
  }
  const palavras = [...grupoDe.keys()].sort((a, b) => { const x = chaveSemAcento(a); const y = chaveSemAcento(b); return x < y ? -1 : x > y ? 1 : a < b ? -1 : 1; });
  return { palavras, grupoDe };
}

/** Número de 0 a 1 que depende só do texto (FNV-1a). @param {string} texto */
function aleatorioDe(texto) {
  let h = 2166136261;
  for (const c of texto) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h / 4294967295;
}

/**
 * Vetores inventados: um eixo por grupo, mais ruído que depende só da palavra. Não vêm de nenhum modelo.
 * @param {readonly string[]} palavras @param {Map<string, string>} grupoDe
 */
export function vetoresDeExemplo(palavras, grupoDe) {
  const grupos = [...new Set(grupoDe.values())].sort();
  const dims = DIMENSOES_EXEMPLO;
  if (grupos.length > dims / 2) throw new Error('grupos demais para o exemplo');
  const m = new Float32Array(palavras.length * dims);
  palavras.forEach((p, i) => {
    m[i * dims + grupos.indexOf(/** @type {string} */ (grupoDe.get(p)))] = 3;
    for (let k = grupos.length; k < dims; k++) m[i * dims + k] = aleatorioDe(`${p}:${k}`) * 2 - 1;
  });
  return { vetores: normalizarVetores(m, palavras.length, dims), dims };
}

/**
 * Dias da fila de exemplo a partir do CSV (id, dia, palavra, tema, revisado, nota).
 * @param {string} textoCsv @param {readonly string[]} palavras @param {Float32Array} vetores @param {number} dims
 */
export function diasDoExemplo(textoCsv, palavras, vetores, dims) {
  const { linhas } = lerCsv(textoCsv);
  const dias = linhas.map(({ numero, valores }) => {
    const id = palavras.indexOf(valores.palavra.trim());
    const dia = Number(valores.dia);
    if (id < 0 || !Number.isInteger(dia) || dia < 1) throw new Error(`fila.exemplo.csv, linha ${numero}: dia ou palavra inválidos`);
    return { dia, vocab: 0, ranking: rankingDoDia(vetores, palavras.length, dims, id).ranking };
  }).sort((a, b) => a.dia - b.dia);
  dias.forEach((d, i) => { if (d.dia !== i + 1) throw new Error('fila.exemplo.csv: os dias precisam ser 1, 2, 3… sem lacuna'); });
  return dias;
}

/** Módulo aberto da fila de exemplo. @param {{ dia: number, vocab: number, ranking: string }[]} dias */
export function moduloDaFilaExemplo(dias) {
  const linhas = dias.map((d) => `      { dia: ${d.dia}, vocab: ${d.vocab}, ranking: '${d.ranking}' },`);
  return [
    '// @ts-check',
    '// Fila de exemplo do Termômetro (docs/jogos/termometro/PLANO.md, seção 8.4): vocabulário e posições INVENTADOS, sem relação com o',
    '// modelo real. Vale só no ensaio, no lugar da fila real. Gerada por npm run jogos:fila -- termometro --exemplo. Não edite à mão.',
    '',
    'export default {',
    '  versao: 1,',
    "  formato: 'aberto',",
    "  jogo: 'termometro',",
    '  inicio: null,',
    '  fila: {',
    '    versao: 1,',
    "    jogo: 'termometro',",
    `    geradoEm: '${GERADO_EM_EXEMPLO}',`,
    '    rascunho: true,',
    '    dias: [',
    ...linhas,
    '    ],',
    '  },',
    '};',
    '',
  ].join('\n');
}
