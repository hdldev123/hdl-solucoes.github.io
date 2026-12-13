// @ts-check
// Regras puras da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 4). As mesmas rodam no aparelho e no servidor.
// Vai para o navegador: não importa nada de api/. Só ES2020 (a lib do tsconfig.app.json).
// Não altera o estado recebido: `aplicar` devolve um estado novo.
import { codigoDaFaixa } from '../diario/comunidade.js';
import { COMUNS } from './comuns.js';
import { RE_NORMALIZADA, normalizar, palavrasDe } from './texto.js';

export { normalizar } from './texto.js';

/** Teto de palpites (TP-07): o 400º palpite sem vitória encerra a partida. */
export const MAX_PALPITES = 400;
/** `valor` de quem não revelou o título (desistência ou teto): cai na última faixa, a aberta (TP-09). */
export const VALOR_NAO_REVELOU = MAX_PALPITES + 1;
/** Dicas por dia, abertas sempre na ordem (TPD-01, TPD-02). */
export const MAX_DICAS = 5;
/** Quanto cada dica soma à contagem, em palpites (TPD-03). */
export const CUSTO_DICA = 5;
/** Maior contagem em que ainda cabe uma dica: depois dela sobra pelo menos 1 palpite (TPD-03). */
export const MAX_CONTAGEM_PARA_DICA = MAX_PALPITES - CUSTO_DICA - 1;
/** Faixas da comunidade, em palpites: 15 faixas, a última aberta ("Não revelou"). */
export const LIMITES = Object.freeze([10, 20, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400]);

/**
 * @typedef {{ titulo: string[], partes: string[], pagina: string, revid: number, dataRevisao: string, dicas?: string[] }} ConteudoTarjaPreta
 * @typedef {{ palpites: string[], dicas: number }} EstadoTarjaPreta
 * @typedef {'sem_dicas' | 'dicas_acabaram' | 'dica_sem_saldo'} MotivoSemDica
 * @typedef {{ titulo: Map<string, number>, texto: Map<string, number>, doTitulo: Set<string> }} IndiceTarjaPreta
 *   contagem de cada forma normalizada no título e no texto, e as palavras do título que não são comuns
 */

/** @type {WeakMap<object, IndiceTarjaPreta>} */
const INDICES = new WeakMap();

/** @param {readonly string[]} partes @returns {Map<string, number>} */
function contar(partes) {
  /** @type {Map<string, number>} */
  const contagem = new Map();
  for (const palavra of palavrasDe(partes)) {
    const forma = normalizar(palavra);
    contagem.set(forma, (contagem.get(forma) ?? 0) + 1);
  }
  return contagem;
}

/**
 * Índice do conteúdo do dia, montado uma vez e guardado por objeto.
 * @param {ConteudoTarjaPreta} conteudo
 * @returns {IndiceTarjaPreta}
 */
export function indiceDoConteudo(conteudo) {
  const guardado = INDICES.get(conteudo);
  if (guardado) return guardado;
  const titulo = contar(conteudo.titulo);
  const doTitulo = new Set([...titulo.keys()].filter((forma) => !COMUNS.has(forma)));
  const indice = { titulo, texto: contar(conteudo.partes), doTitulo };
  INDICES.set(conteudo, indice);
  return indice;
}

/** Quantas vezes a forma normalizada aparece no título e no texto (o que um palpite revela). @param {IndiceTarjaPreta} indice @param {string} forma */
export const ocorrencias = (indice, forma) => (indice.titulo.get(forma) ?? 0) + (indice.texto.get(forma) ?? 0);

/**
 * As dicas do dia: a lista, se for um array de exatamente 5 textos; senão nenhuma (TPD-01).
 * @param {Partial<ConteudoTarjaPreta> | null | undefined} conteudo
 * @returns {string[]}
 */
export function dicasDoConteudo(conteudo) {
  const dicas = conteudo?.dicas;
  return Array.isArray(dicas) && dicas.length === MAX_DICAS && dicas.every((d) => typeof d === 'string') ? dicas : [];
}

/**
 * Contagem que define a faixa: palpites aceitos mais 5 por dica aberta (TPD-03).
 * @param {{ palpites: readonly string[], dicas?: number }} estado
 */
export function contagem(estado) {
  return estado.palpites.length + CUSTO_DICA * (estado.dicas ?? 0);
}

/**
 * Por que não dá para abrir outra dica agora, ou `null` se dá (TPD-04).
 * @param {{ palpites: readonly string[], dicas?: number }} estado
 * @param {Partial<ConteudoTarjaPreta> | null | undefined} conteudo
 * @returns {MotivoSemDica | null}
 */
export function motivoSemDica(estado, conteudo) {
  if (dicasDoConteudo(conteudo).length === 0) return 'sem_dicas';
  if ((estado.dicas ?? 0) >= MAX_DICAS) return 'dicas_acabaram';
  if (contagem(estado) > MAX_CONTAGEM_PARA_DICA) return 'dica_sem_saldo';
  return null;
}

/** @returns {EstadoTarjaPreta} */
function estadoInicial() {
  return { palpites: [], dicas: 0 };
}

/**
 * Aceita o palpite já normalizado (`^[a-z0-9]{1,24}$`) ou exatamente `{ desistir: true }` (TP-08) ou `{ dica: true }` (TPD-02).
 * @param {unknown} bruta
 * @returns {{ palavra: string } | { desistir: true } | { dica: true } | null}
 */
function lerJogada(bruta) {
  if (typeof bruta === 'string') return RE_NORMALIZADA.test(bruta) ? { palavra: bruta } : null;
  if (typeof bruta !== 'object' || bruta === null || Array.isArray(bruta)) return null;
  const chaves = Object.keys(bruta);
  if (chaves.length === 1 && chaves[0] === 'desistir' && /** @type {{ desistir?: unknown }} */ (bruta).desistir === true) return { desistir: true };
  if (chaves.length === 1 && chaves[0] === 'dica' && /** @type {{ dica?: unknown }} */ (bruta).dica === true) return { dica: true };
  return null;
}

/** Fim de quem não revelou o título. */
const FIM_NAO_REVELOU = Object.freeze({ codigo: codigoDaFaixa(LIMITES, VALOR_NAO_REVELOU), valor: VALOR_NAO_REVELOU });

/**
 * @param {object} estadoAtual
 * @param {object} jogadaLida
 * @param {ConteudoTarjaPreta} conteudo
 * @returns {import('../diario/contrato.js').ResultadoAplicar}
 */
function aplicar(estadoAtual, jogadaLida, conteudo) {
  const estado = /** @type {EstadoTarjaPreta} */ (estadoAtual);
  if ('desistir' in jogadaLida) return { ok: true, estado: { palpites: [...estado.palpites], dicas: estado.dicas ?? 0 }, fim: { ...FIM_NAO_REVELOU }, ultimaAcao: 'desistiu' };
  if ('dica' in jogadaLida) {
    const motivo = motivoSemDica(estado, conteudo);
    if (motivo) return { ok: false, codigo: motivo };
    return { ok: true, estado: { palpites: [...estado.palpites], dicas: (estado.dicas ?? 0) + 1 }, fim: null, ultimaAcao: 'dica' };
  }

  const { palavra } = /** @type {{ palavra: string }} */ (jogadaLida);
  if (COMUNS.has(palavra)) return { ok: false, codigo: 'comum' };
  if (estado.palpites.includes(palavra)) return { ok: false, codigo: 'repetido' };

  const indice = indiceDoConteudo(conteudo);
  const palpites = [...estado.palpites, palavra];
  const novo = { palpites, dicas: estado.dicas ?? 0 };
  const n = contagem(novo);
  const revelouTitulo = indice.doTitulo.size > 0 && [...indice.doTitulo].every((forma) => palpites.includes(forma));
  if (revelouTitulo) return { ok: true, estado: novo, fim: { codigo: codigoDaFaixa(LIMITES, n), valor: n }, ultimaAcao: 'titulo' };
  if (n >= MAX_PALPITES) return { ok: true, estado: novo, fim: { ...FIM_NAO_REVELOU }, ultimaAcao: 'limite' };
  return { ok: true, estado: novo, fim: null, ultimaAcao: ocorrencias(indice, palavra) > 0 ? 'achou' : 'nao_achou' };
}

/**
 * Números da tela e do compartilhar, a partir do conteúdo e dos palpites. O texto conta só as palavras que não são
 * comuns (as comuns já vêm abertas).
 * @param {ConteudoTarjaPreta} conteudo
 * @param {readonly string[]} palpites
 * @returns {{ palpites: number, tituloReveladas: number, tituloTotal: number, textoPorcento: number }}
 */
export function resumoDaPartida(conteudo, palpites) {
  const indice = indiceDoConteudo(conteudo);
  const feitos = new Set(palpites);
  let total = 0;
  let reveladas = 0;
  for (const [forma, vezes] of indice.texto) {
    if (COMUNS.has(forma)) continue;
    total += vezes;
    if (feitos.has(forma)) reveladas += vezes;
  }
  return {
    palpites: palpites.length,
    tituloReveladas: [...indice.doTitulo].filter((forma) => feitos.has(forma)).length,
    tituloTotal: indice.doTitulo.size,
    textoPorcento: total === 0 ? 100 : Math.floor((reveladas / total) * 100),
  };
}

/** @type {import('../diario/contrato.js').RegrasJogoDiario} */
export const REGRAS = Object.freeze({
  versao: 1,
  maxJogadas: MAX_PALPITES,
  estadoInicial,
  lerJogada,
  aplicar,
});
