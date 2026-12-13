// @ts-check
// Regras puras de Colmeia (docs/jogos/colmeia/PLANO.md, seção 6). As mesmas rodam no aparelho e no servidor.
// Vai para o navegador: não importa nada de api/. Só ES2020 (a lib do tsconfig.app.json).
// A partida é uma lista de jogadas: o índice de uma palavra da lista do dia ou { encerrar: true } (CM-11).
import { codigoDaFaixa } from '../diario/comunidade.js';
import { LETRAS_PROIBIDAS, MIN_LETRAS, TOTAL_LETRAS, chaveDe, mascaraDe, pontosDe } from './letras.js';

export const MAX_PALAVRAS = 70;
/** Palavra mais comprida aceita no conteúdo (só uma trava contra conteúdo absurdo). */
export const MAX_TAMANHO_PALAVRA = 40;

/** Limites das faixas da comunidade, em % da pontuação máxima do dia (CM-14): 10 faixas, uma por nível. */
export const LIMITES = Object.freeze([1, 4, 7, 14, 24, 39, 49, 69, 99]);

/** Níveis (CM-10): `minimo` é o menor percentual do nível. Os nomes mudam sem mexer nas regras. */
export const NIVEIS = Object.freeze([
  Object.freeze({ nome: 'Começando', minimo: 0 }),
  Object.freeze({ nome: 'Bom começo', minimo: 2 }),
  Object.freeze({ nome: 'Avançando', minimo: 5 }),
  Object.freeze({ nome: 'Bom', minimo: 8 }),
  Object.freeze({ nome: 'Firme', minimo: 15 }),
  Object.freeze({ nome: 'Muito bom', minimo: 25 }),
  Object.freeze({ nome: 'Ótimo', minimo: 40 }),
  Object.freeze({ nome: 'Incrível', minimo: 50 }),
  Object.freeze({ nome: 'Genial', minimo: 70 }),
  Object.freeze({ nome: 'Rainha', minimo: 100 }),
]);

/**
 * @typedef {{ versao?: number, letras: string, centro: string, palavras: string[] }} ConteudoColmeia
 *   `letras`: as 7 letras em ordem alfabética; `palavras`: a lista do dia na forma mostrada, em ordem da chave
 * @typedef {{ achadas: number[] }} EstadoColmeia  índices na lista do dia, na ordem em que foram achadas
 * @typedef {{ i: number } | { encerrar: true }} JogadaColmeia
 * @typedef {{ chaves: string[], pontos: number[], maximo: number, mascara: number, pangramas: boolean[],
 *   totalPangramas: number, indicePorChave: Map<string, number> }} IndiceColmeia
 */

/**
 * Percentual da pontuação máxima, arredondado para baixo (CM-10).
 * @param {number} pontos @param {number} maximo
 */
export function percentualDe(pontos, maximo) {
  return maximo > 0 ? Math.floor((100 * pontos) / maximo) : 0;
}

/**
 * Nível do percentual: o último cujo mínimo foi alcançado. `indice` é o mesmo código da faixa da comunidade.
 * @param {number} percentual
 */
export function nivelDe(percentual) {
  let indice = 0;
  for (let i = 0; i < NIVEIS.length; i++) if (percentual >= NIVEIS[i].minimo) indice = i;
  const proximo = indice + 1 < NIVEIS.length ? NIVEIS[indice + 1] : null;
  return { indice, nome: NIVEIS[indice].nome, minimo: NIVEIS[indice].minimo, proximo };
}

/**
 * Pontos que faltam para alcançar um percentual (o menor número de pontos que dá esse percentual).
 * @param {number} percentualAlvo @param {number} pontos @param {number} maximo
 */
export function pontosParaPercentual(percentualAlvo, pontos, maximo) {
  return Math.max(0, Math.ceil((percentualAlvo * maximo) / 100) - pontos);
}

/**
 * Conteúdo válido: 7 letras distintas de a a z, fora k, w e y, em ordem; central entre elas; de 1 a 70 palavras de chaves
 * distintas, cada uma com 4 letras ou mais, só com as letras do dia, com a central, e pelo menos 1 pangrama.
 * @param {unknown} conteudo
 * @returns {conteudo is ConteudoColmeia}
 */
export function conteudoValido(conteudo) {
  if (typeof conteudo !== 'object' || conteudo === null) return false;
  const { letras, centro, palavras } = /** @type {Record<string, unknown>} */ (conteudo);
  if (typeof letras !== 'string' || letras.length !== TOTAL_LETRAS || !/^[a-z]+$/.test(letras)) return false;
  for (let i = 0; i < letras.length; i++) {
    if (LETRAS_PROIBIDAS.includes(letras[i]) || (i > 0 && letras[i] <= letras[i - 1])) return false;
  }
  if (typeof centro !== 'string' || centro.length !== 1 || !letras.includes(centro)) return false;
  if (!Array.isArray(palavras) || palavras.length < 1 || palavras.length > MAX_PALAVRAS) return false;
  const mascara = mascaraDe(letras);
  const centroBit = mascaraDe(centro);
  const vistas = new Set();
  let pangramas = 0;
  for (const p of palavras) {
    if (typeof p !== 'string' || p.length > MAX_TAMANHO_PALAVRA) return false;
    const chave = chaveDe(p);
    if (chave.length < MIN_LETRAS || !/^[a-z]+$/.test(chave) || vistas.has(chave)) return false;
    vistas.add(chave);
    const m = mascaraDe(chave);
    if ((m & ~mascara) !== 0 || (m & centroBit) === 0) return false;
    if (m === mascara) pangramas++;
  }
  return pangramas >= 1;
}

/** @type {WeakMap<object, IndiceColmeia | null>} */
const INDICES = new WeakMap();

/**
 * Chaves, pontos de cada palavra, máximo, pangramas e mapa chave → índice, de um conteúdo; null se o conteúdo é inválido.
 * Guardado por objeto de conteúdo.
 * @param {unknown} conteudo
 * @returns {IndiceColmeia | null}
 */
export function indiceDoConteudo(conteudo) {
  if (typeof conteudo !== 'object' || conteudo === null) return null;
  if (INDICES.has(conteudo)) return /** @type {IndiceColmeia | null} */ (INDICES.get(conteudo));
  /** @type {IndiceColmeia | null} */
  let indice = null;
  if (conteudoValido(conteudo)) {
    const mascara = mascaraDe(conteudo.letras);
    const chaves = conteudo.palavras.map(chaveDe);
    const pontos = chaves.map((c) => pontosDe(c, mascara));
    const pangramas = chaves.map((c) => mascaraDe(c) === mascara);
    indice = {
      chaves,
      pontos,
      maximo: pontos.reduce((a, b) => a + b, 0),
      mascara,
      pangramas,
      totalPangramas: pangramas.filter(Boolean).length,
      indicePorChave: new Map(chaves.map((c, i) => [c, i])),
    };
  }
  INDICES.set(conteudo, indice);
  return indice;
}

/**
 * Resumo da partida para a tela: pontos, máximo, percentual, nível e contagens.
 * @param {ConteudoColmeia} conteudo @param {EstadoColmeia} estado
 */
export function resumoDaPartida(conteudo, estado) {
  const x = indiceDoConteudo(conteudo);
  if (!x) throw new Error('Conteúdo inválido.');
  const pontos = estado.achadas.reduce((soma, i) => soma + x.pontos[i], 0);
  const percentual = percentualDe(pontos, x.maximo);
  return {
    pontos,
    maximo: x.maximo,
    percentual,
    nivel: nivelDe(percentual),
    achadas: estado.achadas.length,
    total: x.chaves.length,
    pangramasAchados: estado.achadas.filter((i) => x.pangramas[i]).length,
    totalPangramas: x.totalPangramas,
  };
}

/**
 * Avalia o que a pessoa digitou (só na tela, nunca nas regras do servidor). Devolve `{ ok: true, i }` ou `{ ok: false, codigo }`
 * com um destes códigos, nesta ordem: `curta`, `letra_fora`, `sem_centro`, `nao_esta` e `repetida`.
 * @param {string} texto @param {ConteudoColmeia} conteudo @param {EstadoColmeia} estado
 * @returns {{ ok: true, i: number } | { ok: false, codigo: 'curta' | 'letra_fora' | 'sem_centro' | 'nao_esta' | 'repetida' | 'conteudo_invalido' }}
 */
export function avaliarTentativa(texto, conteudo, estado) {
  const x = indiceDoConteudo(conteudo);
  if (!x) return { ok: false, codigo: 'conteudo_invalido' };
  const chave = chaveDe(texto);
  if (chave.length < MIN_LETRAS) return { ok: false, codigo: 'curta' };
  for (let i = 0; i < chave.length; i++) if (!conteudo.letras.includes(chave[i])) return { ok: false, codigo: 'letra_fora' };
  if (!chave.includes(conteudo.centro)) return { ok: false, codigo: 'sem_centro' };
  const i = x.indicePorChave.get(chave);
  if (i === undefined) return { ok: false, codigo: 'nao_esta' };
  if (estado.achadas.includes(i)) return { ok: false, codigo: 'repetida' };
  return { ok: true, i };
}

/** @returns {EstadoColmeia} */
function estadoInicial() {
  return { achadas: [] };
}

/**
 * Aceita um índice inteiro da lista do dia ou exatamente `{ encerrar: true }`.
 * @param {unknown} bruta @param {ConteudoColmeia} conteudo
 * @returns {JogadaColmeia | null}
 */
function lerJogada(bruta, conteudo) {
  const x = indiceDoConteudo(conteudo);
  if (!x) return null;
  if (typeof bruta === 'number') return Number.isInteger(bruta) && bruta >= 0 && bruta < x.chaves.length ? { i: bruta } : null;
  if (typeof bruta !== 'object' || bruta === null || Array.isArray(bruta)) return null;
  const chaves = Object.keys(bruta);
  if (chaves.length === 1 && chaves[0] === 'encerrar' && /** @type {Record<string, unknown>} */ (bruta).encerrar === true) return { encerrar: true };
  return null;
}

/**
 * @param {object} estadoBruto @param {object} jogadaLida @param {ConteudoColmeia} conteudo
 * @returns {import('../diario/contrato.js').ResultadoAplicar}
 */
function aplicar(estadoBruto, jogadaLida, conteudo) {
  const x = indiceDoConteudo(conteudo);
  if (!x) return { ok: false, codigo: 'conteudo_invalido' };
  const estado = /** @type {EstadoColmeia} */ (estadoBruto);
  const jogada = /** @type {Record<string, unknown>} */ (jogadaLida);
  const somar = (/** @type {number[]} */ lista) => lista.reduce((soma, i) => soma + x.pontos[i], 0);

  if ('encerrar' in jogada) {
    if (estado.achadas.length === 0) return { ok: false, codigo: 'vazia' };
    const v = percentualDe(somar(estado.achadas), x.maximo);
    return { ok: true, estado, fim: { codigo: codigoDaFaixa(LIMITES, v), valor: v }, ultimaAcao: 'encerrou' };
  }
  const i = /** @type {number} */ (jogada.i);
  if (estado.achadas.includes(i)) return { ok: false, codigo: 'repetida' };
  const achadas = [...estado.achadas, i];
  if (achadas.length === x.chaves.length) {
    return { ok: true, estado: { achadas }, fim: { codigo: codigoDaFaixa(LIMITES, 100), valor: 100 }, ultimaAcao: 'rainha' };
  }
  return { ok: true, estado: { achadas }, fim: null, ultimaAcao: x.pangramas[i] ? 'pangrama' : 'achou' };
}

/** Pontos de uma palavra já com o bônus do pangrama, para a tela. @param {ConteudoColmeia} conteudo @param {number} i */
export function pontosDaPalavra(conteudo, i) {
  const x = indiceDoConteudo(conteudo);
  return x ? x.pontos[i] : 0;
}

/** @type {import('../diario/contrato.js').RegrasJogoDiario} */
export const REGRAS = Object.freeze({
  versao: 1,
  maxJogadas: MAX_PALAVRAS + 1,
  estadoInicial,
  lerJogada,
  aplicar,
});
