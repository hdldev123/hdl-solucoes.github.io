// Do extrato da Wikipédia ao trecho do jogo (docs/jogos/tarja-preta/PLANO.md, TP-10). Puro: sem rede nem arquivo.
// As mensagens de erro não citam o texto.
import { dividir, palavrasDe } from '../../../src/jogos/tarja-preta/texto.js';

export const MIN_PALAVRAS = 60;
/** Para de juntar parágrafos quando o trecho passa disto. */
export const PALAVRAS_ALVO = 120;
export const MAX_PALAVRAS = 300;

const RE_FIM_DE_FRASE = /[.!?…]+["”’')\]]*(?=\s|$)/g;

/** @param {string} texto */
export const contarPalavras = (texto) => palavrasDe(dividir(texto)).length;

/** Escrita que não é latina (cirílico, grego, árabe, CJK…) ou pronúncia em IPA: sinal de parêntese de nome original ou pronúncia. @param {string} texto */
function temEscritaDeFora(texto) {
  for (const c of texto) {
    if (/\p{L}/u.test(c) && !/\p{Script=Latin}/u.test(c)) return true;
    if (/[ɐ-˿]/.test(c)) return true;
  }
  return false;
}

/**
 * Tira os parênteses com escrita não latina ou IPA (de dentro para fora, até não sobrar nenhum).
 * @param {string} texto
 */
export function tirarParentesesDeFora(texto) {
  let atual = texto;
  let anterior;
  do {
    anterior = atual;
    atual = atual.replace(/ ?\(([^()]*)\)/g, (todo, dentro) => (temEscritaDeFora(dentro) ? '' : todo));
  } while (atual !== anterior);
  return atual;
}

/** Anotações de variante, como "(pt-BR)", "(pt-PT?)" ou "(pt-br; pt-pt)". */
const RE_VARIANTE = /[^\S\n]*\(\s*pt[-‑]?(?:br|pt)\b[^()]*\)/gi;
/** Marcas de manutenção da Wikipédia que vazam para o extrato: "carece de fontes" e "(?)" soltos. */
const RE_MARCA = /[^\S\n]*(?:\bcarece de fontes?(?: primárias?)?\b|[(\[]\s*\?\s*[)\]])/gi;

/**
 * Limpa o extrato e devolve os parágrafos: sem caracteres de formato (hífen opcional, largura zero, marcas de direção),
 * espaços iguais, sem trechos entre colchetes (notas e marcas como "[1]" ou "[carece de fontes]"), sem anotações de
 * variante "(pt-BR)", sem "carece de fontes" solto, sem parênteses de fora do alfabeto latino, sem parênteses vazios,
 * e com o espaço que falta depois de ponto, vírgula e afins ("fim.Outra" vira "fim. Outra").
 * @param {string} extrato
 * @returns {string[]}
 */
export function paragrafosDoExtrato(extrato) {
  const limpo = String(extrato)
    .normalize('NFC')
    .replace(/\r/g, '')
    .replace(/\p{Cf}/gu, '')
    .replace(/[^\S\n]/gu, ' ')
    .replace(RE_VARIANTE, '')
    .replace(RE_MARCA, '');
  return tirarParentesesDeFora(limpo)
    .replace(/[^\S\n]*\[[^\][]*\]/g, '')
    .split(/\n+/)
    .map((p) => p
      .replace(/\(\s*[;,]?\s*\)/g, '')
      .replace(/([a-zà-ú]{2}[.;:!?])(?=[A-ZÀ-Ú])/g, '$1 ')
      .replace(/([a-zà-ú]),(?=[A-Za-zÀ-ú])/g, '$1, ')
      .replace(/ {2,}/g, ' ')
      .replace(/ +([,.;:!?])/g, '$1')
      .trim())
    .filter((p) => p !== '');
}

/**
 * Corta o parágrafo no fim da última frase que ainda cabe em `maximo` palavras. Devolve null se nenhuma frase cabe.
 * @param {string} paragrafo
 * @param {number} maximo
 * @returns {string | null}
 */
export function cortarNaFrase(paragrafo, maximo) {
  let melhor = null;
  for (const m of paragrafo.matchAll(RE_FIM_DE_FRASE)) {
    const fim = /** @type {number} */ (m.index) + m[0].length;
    if (contarPalavras(paragrafo.slice(0, fim)) > maximo) break;
    melhor = paragrafo.slice(0, fim).trim();
  }
  return melhor;
}

/**
 * Escolhe o trecho: parágrafos inteiros até passar de 120 palavras, no máximo 300; se o primeiro já passa de 300, corta
 * no fim da última frase antes de 300. Menos de 60 palavras é erro.
 * @param {string} extrato
 * @returns {{ ok: true, texto: string, palavras: number } | { ok: false, erro: string }}
 */
export function montarTrecho(extrato) {
  const paragrafos = paragrafosDoExtrato(extrato);
  if (paragrafos.length === 0) return { ok: false, erro: 'o artigo não trouxe introdução' };
  /** @type {string[]} */
  const escolhidos = [];
  let palavras = 0;
  for (const [i, p] of paragrafos.entries()) {
    let paragrafo = p;
    let n = contarPalavras(paragrafo);
    if (i === 0 && n > MAX_PALAVRAS) {
      const cortado = cortarNaFrase(paragrafo, MAX_PALAVRAS);
      if (cortado === null) return { ok: false, erro: 'o primeiro parágrafo não tem fim de frase antes de 300 palavras' };
      paragrafo = cortado;
      n = contarPalavras(paragrafo);
    }
    if (i > 0 && palavras + n > MAX_PALAVRAS) break;
    escolhidos.push(paragrafo);
    palavras += n;
    if (palavras > PALAVRAS_ALVO) break;
  }
  if (palavras < MIN_PALAVRAS) return { ok: false, erro: `o trecho tem menos de ${MIN_PALAVRAS} palavras` };
  return { ok: true, texto: escolhidos.join('\n'), palavras };
}

/** Título mostrado sem o parêntese de desambiguação do fim. @param {string} canonico */
export const tituloSemParenteses = (canonico) => canonico.replace(/\s*\([^()]*\)\s*$/, '').trim();
