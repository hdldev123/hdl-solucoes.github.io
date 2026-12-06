// Gancho da fila da Panelinhas (docs/jogos/panelinhas/PLANO.md, seção 6):
//   CSV (curadoria) → regras → fila → relatório → api/_lib/jogos/panelinhas/fila.gerada.js (cifrado)
// Uso: npm run jogos:fila -- panelinhas [--rascunho] [--verificar] [--csv=] [--saida=] [--relatorio=] [--forcar]
import { executarFilaDiaria } from '../fila-base.mjs';
import { ordenarComChave } from '../ordem.mjs';
import { validarFila } from '../../../api/_lib/jogos/panelinhas/validar-fila.js';
import { chavesDeItens, lerLinhasFila, validarLinhas } from './csv.mjs';

export const SLUG = 'panelinhas';

/**
 * Junta as palavras dos níveis 1 a 4, ordena com a chave (PN-06) e calcula os índices de cada grupo.
 * @param {import('./csv.mjs').LinhaPanelinhas} linha
 * @param {{ chave: string }} ctx
 */
export function montarDia(linha, { chave }) {
  const planas = linha.palavras.flat();
  const { indices } = ordenarComChave(chave, SLUG, `palavras:${linha.dia}`, planas.map((_, i) => i));
  // indices[pos] = posição original (na lista plana); pos é a nova posição.
  const palavras = indices.map((i) => planas[i]);
  const grupos = linha.temas.map((tema, g) => ({
    nivel: g + 1,
    tema,
    itens: indices.flatMap((orig, pos) => (Math.floor(orig / 4) === g ? [pos] : [])),
  }));
  return { dia: /** @type {number} */ (linha.dia), palavras, grupos, tecnologia: linha.tecnologia };
}

/** @type {import('../fila-base.mjs').JogoDiarioFila} */
export const JOGO = {
  slug: SLUG,
  titulo: 'Panelinhas',
  lerCsv: lerLinhasFila,
  validarLinhas: (linhas, ctx) => validarLinhas(linhas, ctx),
  montarDia: (linha, ctx) => montarDia(linha, ctx),
  validarFila,
  itensDoDia: (d) => chavesDeItens({ temas: d.grupos.map((/** @type {any} */ g) => g.tema), palavras: d.palavras }),
  relatorioDia: (d) => d.grupos.map((/** @type {any} */ g) => (
    `Nível ${g.nivel}${d.tecnologia === g.nivel ? ' (tecnologia)' : ''} · ${g.tema}: ${g.itens.map((/** @type {number} */ i) => d.palavras[i]).join(', ')}`
  )),
};

/** @param {string[]} argv @param {Record<string, any>} [deps] */
export function executar(argv, deps = {}) {
  return executarFilaDiaria(argv, JOGO, deps);
}
