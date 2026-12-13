// @ts-check
// Vocabulário do Termômetro (docs/jogos/termometro/PLANO.md, seção 2.5 e TM-02/TM-03): lemas do PortiLexicon-UD que têm
// vetor bem treinado no modelo do NILC. Funções puras; o download e a gravação ficam em fila.mjs.
import { createHash } from 'node:crypto';
import { estaBloqueada } from './bloqueio.mjs';

/** Forma mais usada do lema até esta linha do `vocab.txt`. */
export const FORMA_ATE = 40000;
/** O próprio lema precisa estar antes desta linha (para caber no download parcial). */
export const LEMA_ATE = 100000;
export const CLASSES = Object.freeze(['NOUN', 'ADJ', 'VERB']);
/** Bit de cada classe no `meta` do vocabulário. */
export const BIT = Object.freeze({ NOUN: 1, ADJ: 2, VERB: 4 });

const RE_LETRAS = /^[a-záàâãéêíóôõúç]{2,}$/;
/** Grafias anteriores ao Acordo Ortográfico (trema, "ideia" com acento, "vôo", "enjôo", "eles lêem"). */
const RE_ANTES_DO_ACORDO = /ü|[éó]i(?=[a-zçãõáéíóúâêô])|ôo|êem/;

/** Chave de ordenação e de busca: sem acento. @param {string} p */
export const chaveSemAcento = (p) => p.normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * @param {Record<string, string>} tsv texto de NOUN, ADJ e VERB (colunas: forma, lema, traços)
 * @param {string} vocabTxt uma palavra por linha, alinhada às linhas da matriz
 * @returns {{ palavras: string[], linhas: number[], classes: number[], contagem: Record<string, number> }}
 */
export function montarVocabulario(tsv, vocabTxt) {
  /** @type {Map<string, number>} */
  const linhaDe = new Map();
  vocabTxt.split('\n').forEach((p, i) => { const q = p.replace(/\r$/, ''); if (!linhaDe.has(q)) linhaDe.set(q, i); });

  /** @type {Map<string, { classes: number, forma: number }>} */
  const lemas = new Map();
  for (const classe of CLASSES) {
    for (const linha of (tsv[classe] ?? '').split('\n')) {
      const p = linha.split('\t');
      if (p.length < 3 || p[2].includes('Foreign=Yes')) continue;
      const [forma, lema] = p;
      const l = lemas.get(lema) ?? { classes: 0, forma: Infinity };
      l.classes |= BIT[/** @type {keyof typeof BIT} */ (classe)];
      const r = linhaDe.get(forma);
      if (r !== undefined && r < l.forma) l.forma = r;
      lemas.set(lema, l);
    }
  }

  const escolhidas = [];
  for (const [lema, { classes, forma }] of lemas) {
    const linha = linhaDe.get(lema);
    if (!RE_LETRAS.test(lema) || RE_ANTES_DO_ACORDO.test(lema)) continue;
    if (forma > FORMA_ATE || linha === undefined || linha >= LEMA_ATE) continue;
    if (estaBloqueada(lema)) continue;
    escolhidas.push({ lema, linha, classes, chave: chaveSemAcento(lema) });
  }
  // TM-03: ordem da chave sem acento; na mesma chave, a palavra mais frequente (menor linha) primeiro.
  escolhidas.sort((a, b) => (a.chave < b.chave ? -1 : a.chave > b.chave ? 1 : a.linha - b.linha || (a.lema < b.lema ? -1 : 1)));
  const contagem = { NOUN: 0, ADJ: 0, VERB: 0 };
  for (const e of escolhidas) for (const c of CLASSES) if (e.classes & BIT[/** @type {keyof typeof BIT} */ (c)]) contagem[/** @type {keyof typeof contagem} */ (c)] += 1;
  return {
    palavras: escolhidas.map((e) => e.lema), linhas: escolhidas.map((e) => e.linha), classes: escolhidas.map((e) => e.classes), contagem,
  };
}

/** SHA-256 do texto do vocabulário (uma palavra por linha). @param {readonly string[]} palavras */
export const sha256Das = (palavras) => createHash('sha256').update(palavras.join('\n'), 'utf8').digest('hex');

export const AVISO_MIT = [
  'MIT License',
  '',
  'Copyright (c) 2023 Lucelene Lopes',
  '',
  'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
  '',
  'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.',
  '',
  'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
].join('\n');

export const CREDITO_MODELO = 'Proximidade calculada pela HDL com os vetores word2vec do NILC-Embeddings (Hartmann et al., 2017), licença CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Mudança: as posições foram calculadas a partir dos vetores.';
export const CREDITO_LISTA = 'Lista de palavras: lemas do PortiLexicon-UD (NILC e C4AI-USP, https://github.com/LuceleneL/PortiLexicon-UD), licença MIT.';

/** Texto de `LICENCAS` do módulo do vocabulário real. */
export const LICENCAS = `${CREDITO_MODELO}\n\n${CREDITO_LISTA}\n\n${AVISO_MIT}`;

/**
 * Módulo JS do vocabulário (dado público, vai ao navegador por `import()`).
 * @param {{ versao: number, palavras: readonly string[], licencas: string, exemplo?: boolean }} p
 */
export function moduloDoVocabulario({ versao, palavras, licencas, exemplo = false }) {
  const verifica = palavras.some((p) => !/^[a-záàâãéêíóôõúçA-Z]+$/.test(p));
  if (verifica) throw new Error('vocabulário com caractere inesperado');
  const comentario = (/** @type {string} */ t) => t.split('\n').map((l) => (l ? `// ${l}` : '//')).join('\n');
  return [
    '// @ts-check',
    `// Vocabulário ${exemplo ? 'de exemplo (inventado)' : `v${versao}`} do Termômetro (docs/jogos/termometro/PLANO.md, TM-02). Gerado por`,
    `// npm run jogos:fila -- termometro ${exemplo ? '--exemplo' : '--atualizar-modelo'}. Não edite à mão. O id de cada palavra é a posição dela na lista.`,
    ...(exemplo ? [] : [comentario(licencas)]),
    '',
    `/** Créditos e licenças das fontes (mostrados na tela em "Créditos e licenças"). */`,
    `export const LICENCAS = ${JSON.stringify(licencas)};`,
    '',
    `const TEXTO = \`${palavras.join('\n')}\`;`,
    '',
    '/** @type {string[]} */',
    "export default TEXTO.split('\\n');",
    '',
  ].join('\n');
}

/**
 * Módulo `vocabulario-info.gerado.js` com todas as versões.
 * @param {Readonly<Record<number, { total: number, sha256: string }>>} versoes
 */
export function moduloDeInfo(versoes) {
  const linhas = Object.keys(versoes).map(Number).sort((a, b) => a - b)
    .map((n) => `  ${n}: Object.freeze({ total: ${versoes[n].total}, sha256: '${versoes[n].sha256}' }),`);
  return [
    '// @ts-check',
    '// Total de palavras e SHA-256 de cada vocabulário (docs/jogos/termometro/PLANO.md, seção 2.5). Gerado pelo script:',
    '// `npm run jogos:fila -- termometro --atualizar-modelo` (versão 1 em diante) e `--exemplo` (versão 0). Não edite à mão.',
    '// Pequeno de propósito: as regras e o servidor importam só isto, nunca a lista de palavras.',
    '/** @type {Readonly<Record<number, { readonly total: number, readonly sha256: string }>>} */',
    'export const VOCABULARIOS = Object.freeze({',
    ...linhas,
    '});',
    '',
  ].join('\n');
}
