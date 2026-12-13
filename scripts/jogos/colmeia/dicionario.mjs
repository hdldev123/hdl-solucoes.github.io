// Montagem do dicionário de Colmeia (docs/jogos/colmeia/PLANO.md, seção 2.4). Funções puras: recebem os textos das fontes
// e devolvem o dicionário e as contagens por filtro. Quem lê e grava arquivo é fila.mjs.
import { createHash } from 'node:crypto';
import { MIN_LETRAS, TOTAL_LETRAS, LETRAS_PROIBIDAS, chaveDe, contarBits, mascaraDe } from '../../../src/jogos/colmeia/letras.js';

export const CORTE_FREQUENCIA = 40_000;
export const CORTE_PARTICIPIO = 24_000;
export const CORTE_PANGRAMA = 20_000;
export const CLASSES = Object.freeze(['NOUN', 'ADJ', 'VERB']);

const RE_CARACTERES = /^[a-záàâãéêíóôõúç]+$/;
/** Grafia anterior ao Acordo de 1990: trema; éi e ói seguidos de letra; ôo; êem. */
const RE_GRAFIA_ANTIGA = /ü|[éó]i(?=[a-zçãõáéíóúâêô])|ôo|êem/;
/** Acentos diferenciais que caíram com o Acordo (formas de dicionário). */
const ACENTOS_DIFERENCIAIS = new Set(['pêlo', 'pólo', 'pêra', 'péla', 'pélo']);

/** @param {string} lema */
const grafiaAntiga = (lema) => RE_GRAFIA_ANTIGA.test(lema) || ACENTOS_DIFERENCIAIS.has(lema);
/** Marcas diacríticas de uma palavra. @param {string} s */
const diacriticos = (s) => (s.normalize('NFD').match(/\p{M}/gu) ?? []).length;

/**
 * Posição de cada palavra no vocabulário do NILC (a primeira ocorrência vale; a linha é a posição).
 * @param {string} texto @returns {Map<string, number>}
 */
export function lerFrequencias(texto) {
  /** @type {Map<string, number>} */
  const rank = new Map();
  const linhas = texto.split('\n');
  for (let i = 0; i < linhas.length; i++) {
    const w = linhas[i].replace(/\r$/, '');
    if (w !== '' && !rank.has(w)) rank.set(w, i);
  }
  return rank;
}

/**
 * Junta os lemas das classes do léxico (forma, lema, traços; separados por tabulação).
 * `rank` do lema = a melhor posição entre as formas dele.
 * @param {Record<string, string>} lexico texto de cada classe (NOUN, ADJ, VERB)
 * @param {Map<string, number>} frequencias
 */
export function lerLemas(lexico, frequencias) {
  /** @type {Map<string, { classes: Set<string>, rank: number, participio: boolean }>} */
  const lemas = new Map();
  let estrangeirismos = 0;
  for (const classe of CLASSES) {
    const texto = lexico[classe] ?? '';
    let ini = 0;
    while (ini < texto.length) {
      let fim = texto.indexOf('\n', ini);
      if (fim === -1) fim = texto.length;
      const linha = texto.slice(ini, fim);
      ini = fim + 1;
      const p = linha.replace(/\r$/, '').split('\t');
      if (p.length < 3) continue;
      const [forma, lema, tracos] = p;
      if (tracos.includes('Foreign=Yes')) { estrangeirismos++; continue; }
      let e = lemas.get(lema);
      if (!e) { e = { classes: new Set(), rank: Infinity, participio: false }; lemas.set(lema, e); }
      e.classes.add(classe);
      const r = frequencias.get(forma);
      if (r !== undefined && r < e.rank) e.rank = r;
      if (classe === 'ADJ' && tracos.includes('VerbForm=Part')) e.participio = true;
    }
  }
  return { lemas, estrangeirismos };
}

/**
 * @typedef {{ forma: string, chave: string, rank: number | null, classes: string[], pangrama: boolean }} EntradaDicionario
 * @typedef {{ lexico: Record<string, string>, vocab: string, bloqueio: ReadonlySet<string>,
 *   acrescimos: readonly { forma: string, motivo: string }[], contemPalavrao: (t: string) => { bloqueado: boolean },
 *   corte?: number, corteParticipio?: number, cortePangrama?: number }} EntradasDoDicionario
 */

/**
 * Monta o dicionário. As contagens são por filtro, na ordem em que os filtros rodam; nenhuma traz palavra.
 * @param {EntradasDoDicionario} e
 * @returns {{ entradas: EntradaDicionario[], descartadas: { forma: string, motivo: string }[], contagens: Record<string, number> }}
 */
export function montarDicionario(e) {
  const corte = e.corte ?? CORTE_FREQUENCIA;
  const cortePart = e.corteParticipio ?? CORTE_PARTICIPIO;
  const cortePang = e.cortePangrama ?? CORTE_PANGRAMA;
  const { lemas, estrangeirismos } = lerLemas(e.lexico, lerFrequencias(e.vocab));
  /** @type {Record<string, number>} */
  const c = {
    lemas: lemas.size, estrangeirismo_linhas: estrangeirismos, maiuscula: 0, caractere: 0, grafia_antiga: 0, curta: 0, kwy: 0,
    letras_demais: 0, frequencia: 0, participio: 0, bloqueio_moderacao: 0, bloqueio_lista: 0, colisao: 0,
  };
  /** @type {{ forma: string, motivo: string }[]} */
  const descartadas = [];
  /** @type {Map<string, EntradaDicionario>} */
  const porChave = new Map();
  const proibida = new RegExp(`[${LETRAS_PROIBIDAS}]`);

  // Ordem fixa (por lema) para o resultado não depender da ordem do arquivo.
  for (const lema of [...lemas.keys()].sort()) {
    const l = /** @type {NonNullable<ReturnType<typeof lemas.get>>} */ (lemas.get(lema));
    if (lema !== lema.toLowerCase()) { c.maiuscula++; continue; }
    if (!RE_CARACTERES.test(lema)) { c.caractere++; continue; }
    if (grafiaAntiga(lema)) { c.grafia_antiga++; continue; }
    const chave = chaveDe(lema);
    if (chave.length < MIN_LETRAS) { c.curta++; continue; }
    if (proibida.test(chave)) { c.kwy++; continue; }
    const mascara = mascaraDe(chave);
    if (contarBits(mascara) > TOTAL_LETRAS) { c.letras_demais++; continue; }
    if (l.rank > corte) { c.frequencia++; continue; }
    if (l.participio && !l.classes.has('NOUN') && l.rank > cortePart) { c.participio++; continue; }
    if (e.contemPalavrao(lema).bloqueado) { c.bloqueio_moderacao++; descartadas.push({ forma: lema, motivo: 'moderacao' }); continue; }
    if (e.bloqueio.has(chave)) { c.bloqueio_lista++; descartadas.push({ forma: lema, motivo: 'lista' }); continue; }
    /** @type {EntradaDicionario} */
    const nova = { forma: lema, chave, rank: l.rank, classes: [...l.classes].sort(), pangrama: contarBits(mascara) === TOTAL_LETRAS && l.rank <= cortePang };
    const antiga = porChave.get(chave);
    if (!antiga) { porChave.set(chave, nova); continue; }
    // Mesma chave: fica a forma mais frequente e, no empate, a de menos diacríticos (depois, a menor em ordem de texto).
    // A grafia anterior ao Acordo já saiu acima, então a mais frequente é a que a pessoa espera ver na lista.
    c.colisao++;
    const a = [/** @type {number} */ (antiga.rank), diacriticos(antiga.forma), antiga.forma];
    const n = [/** @type {number} */ (nova.rank), diacriticos(nova.forma), nova.forma];
    const novaVence = n[0] !== a[0] ? n[0] < a[0] : n[1] !== a[1] ? /** @type {number} */ (n[1]) < /** @type {number} */ (a[1]) : /** @type {string} */ (n[2]) < /** @type {string} */ (a[2]);
    const perdeu = novaVence ? antiga : nova;
    descartadas.push({ forma: perdeu.forma, motivo: 'colisao' });
    if (novaVence) porChave.set(chave, nova);
  }

  c.acrescimos = 0;
  c.acrescimos_recusados = 0;
  for (const { forma, motivo } of e.acrescimos) {
    const chave = chaveDe(forma);
    const mascara = mascaraDe(chave);
    const ok = typeof motivo === 'string' && motivo !== '' && forma === forma.toLowerCase() && RE_CARACTERES.test(forma)
      && chave.length >= MIN_LETRAS && !proibida.test(chave) && contarBits(mascara) <= TOTAL_LETRAS
      && !e.contemPalavrao(forma).bloqueado && !e.bloqueio.has(chave) && !porChave.has(chave);
    if (!ok) { c.acrescimos_recusados++; continue; }
    porChave.set(chave, { forma, chave, rank: null, classes: ['acrescimo'], pangrama: false });
    c.acrescimos++;
  }

  const entradas = [...porChave.values()].sort((x, y) => (x.chave < y.chave ? -1 : x.chave > y.chave ? 1 : 0));
  c.dicionario = entradas.length;
  c.pangramas = entradas.filter((x) => contarBits(mascaraDe(x.chave)) === TOTAL_LETRAS).length;
  c.pangramas_escolhiveis = entradas.filter((x) => x.pangrama).length;
  return { entradas, descartadas, contagens: c };
}

/** Texto do dicionário: uma forma por linha, `*` no começo do pangrama escolhível, na ordem da chave. @param {EntradaDicionario[]} entradas */
export function textoDoDicionario(entradas) {
  return entradas.map((x) => (x.pangrama ? '*' : '') + x.forma).join('\n');
}

/** @param {string} texto */
export const sha256DoTexto = (texto) => createHash('sha256').update(texto, 'utf8').digest('hex');

/**
 * Conteúdo de `dicionario.gerado.js`.
 * @param {{ entradas: EntradaDicionario[], licencaMit: string, commitLexico: string, revisaoNilc: string, shas: Record<string, string> }} p
 */
export function gerarModulo({ entradas, licencaMit, commitLexico, revisaoNilc, shas }) {
  const texto = textoDoDicionario(entradas);
  if (!/^[*a-záàâãéêíóôõúç\n]+$/.test(texto)) throw new Error('Texto do dicionário com caractere inesperado.');
  const mit = licencaMit.trim().split('\n').map((l) => `//   ${l}`.trimEnd()).join('\n');
  const listaShas = Object.entries(shas).map(([a, h]) => `//   ${a}  ${h}`).join('\n');
  return `// Gerado por npm run jogos:fila -- colmeia --atualizar-dicionario. Não edite à mão.
// Palavras: PortiLexicon-UD (Lopes, Duran, Fernandes e Pardo, LREC 2022; NILC/C4AI-USP), licença MIT, filtradas e
// reunidas por script. Fonte: https://github.com/LuceleneL/PortiLexicon-UD, commit ${commitLexico}.
// Texto da licença, na íntegra:
${mit}
//
// Frequência (usada só para escolher palavras comuns; nenhum número foi copiado para cá): vocabulário do NILC-Embeddings
// (Hartmann et al., STIL 2017), CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Modelo word2vec-skip-gram-300d,
// revisão ${revisaoNilc}. Mudança: só a ordem de frequência foi lida, para filtrar.
// SHA-256 dos arquivos de origem:
${listaShas}
//
// Formato: uma forma de dicionário por linha, na ordem da chave (sem acento e sem cedilha); um * no começo marca o
// pangrama escolhível. Versão e algoritmo valem juntos (CM-07): mudar o texto depois da estreia só na v2.
export const DICIONARIO_V1 = Object.freeze({
  versao: 1,
  total: ${entradas.length},
  sha256: '${sha256DoTexto(texto)}',
  texto: \`${texto}\`,
});
`;
}
