// @ts-check
// Forma da fila do Termômetro (docs/jogos/termometro/PLANO.md, seção 7). Roda no servidor e no gancho da fila.
// A fila não guarda a palavra secreta: cada dia traz só a posição de cada palavra do vocabulário (TM-05).
// As mensagens citam só o número do dia, nunca o conteúdo.
import { decodificarRanking } from '../../../../src/jogos/termometro/regras.js';
import { VOCABULARIOS } from '../../../../src/jogos/termometro/vocabulario-info.gerado.js';

export const MIN_DIAS_FINAL = 30;
/** Vocabulário de exemplo (inventado): só vale na fila de exemplo, nunca no modo final. */
export const VOCABULARIO_EXEMPLO = 0;

/** @param {unknown} v */
const objeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * @param {unknown} fila
 * @param {{ modo: 'final' | 'parcial' }} opcoes
 * @returns {{ ok: boolean, erros: string[] }}
 */
export function validarFila(fila, { modo }) {
  /** @type {string[]} */
  const erros = [];
  const dias = objeto(fila) ? /** @type {any} */ (fila).dias : null;
  if (!Array.isArray(dias)) return { ok: false, erros: ['fila: dias deve ser uma lista'] };
  if (modo === 'final' && dias.length < MIN_DIAS_FINAL) erros.push(`fila: modo final exige pelo menos ${MIN_DIAS_FINAL} dias`);
  /** @type {Map<string, number>} */
  const secretas = new Map();
  dias.forEach((/** @type {any} */ d, /** @type {number} */ i) => {
    const rotulo = `dia ${i + 1}`;
    if (!objeto(d)) return void erros.push(`${rotulo}: deve ser um objeto`);
    const chaves = Object.keys(d).sort().join(',');
    if (chaves !== 'dia,ranking,vocab') return void erros.push(`${rotulo}: deve ter exatamente dia, vocab e ranking`);
    if (!Number.isInteger(d.vocab) || !Object.prototype.hasOwnProperty.call(VOCABULARIOS, d.vocab)) return void erros.push(`${rotulo}: vocabulário desconhecido`);
    if (modo === 'final' && d.vocab === VOCABULARIO_EXEMPLO) erros.push(`${rotulo}: o vocabulário de exemplo não vale na fila real`);
    const posicao = decodificarRanking(d.ranking, VOCABULARIOS[d.vocab].total);
    if (!posicao) return void erros.push(`${rotulo}: ranking inválido`);
    const chave = `${d.vocab}:${posicao.indexOf(1)}`;
    const antes = secretas.get(chave);
    if (antes !== undefined) erros.push(`${rotulo}: palavra secreta repete a do dia ${antes}`);
    else secretas.set(chave, i + 1);
  });
  return { ok: erros.length === 0, erros };
}

/**
 * Só estes campos vão ao aparelho (TM-05): o total vem do vocabulário, e a palavra não vai em texto.
 * @param {{ vocab: number, ranking: string }} d
 */
export function paraOAparelho(d) {
  return { vocab: d.vocab, total: VOCABULARIOS[d.vocab].total, ranking: d.ranking };
}
