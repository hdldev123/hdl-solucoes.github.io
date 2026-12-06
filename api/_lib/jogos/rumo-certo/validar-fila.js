// @ts-check
// Forma da fila do Rumo Certo (docs/jogos/rumo-certo/PLANO.md, seção 5). Confere só a forma do dia, nunca a tabela de municípios.
// As mensagens citam o número do dia e o campo, nunca o conteúdo. Roda no servidor e no script da fila.
import { codigoPlausivel } from '../../../../src/jogos/rumo-certo/geo.js';

export const DIAS_MINIMOS_FINAL = 30;

/**
 * @param {unknown} fila
 * @param {{ modo: 'final' | 'parcial' }} opcoes
 * @returns {{ ok: boolean, erros: string[] }}
 */
export function validarFila(fila, { modo }) {
  /** @type {string[]} */
  const erros = [];
  const dias = fila && typeof fila === 'object' ? /** @type {any} */ (fila).dias : null;
  if (!Array.isArray(dias)) return { ok: false, erros: ['fila sem lista de dias'] };
  if (modo === 'final' && dias.length < DIAS_MINIMOS_FINAL) erros.push(`modo final: a fila tem ${dias.length} dias e precisa de pelo menos ${DIAS_MINIMOS_FINAL}`);
  /** @type {Map<number, number>} */
  const vistos = new Map();
  dias.forEach((/** @type {any} */ d, /** @type {number} */ i) => {
    const erro = (/** @type {string} */ m) => erros.push(`dia ${i + 1}: ${m}`);
    if (typeof d !== 'object' || d === null || Array.isArray(d)) return erro('deve ser um objeto');
    if (!codigoPlausivel(d.codigo)) return erro('codigo deve ser um código de município de 7 dígitos válido');
    if (vistos.has(d.codigo)) return erro(`codigo repetido (já no dia ${vistos.get(d.codigo)})`);
    vistos.set(d.codigo, i + 1);
    return undefined;
  });
  return { ok: erros.length === 0, erros };
}

/**
 * O que vai ao aparelho: só o código da resposta (RC-01), sem nada além do dia.
 * @param {any} d
 */
export function paraOAparelho(d) {
  return { resposta: d.codigo };
}
