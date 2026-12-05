// @ts-check
// Texto para compartilhar o resultado dos jogos diários (docs/jogos/diario/PLANO.md, D-30): sem spoiler, com o link do jogo.
import { linkDoJogo } from './contrato.js';

/**
 * @param {string} texto
 * @param {{ share?: (dados: { text: string }) => Promise<void>, clipboard?: { writeText: (t: string) => Promise<void> } }} [nav]
 * @returns {Promise<'compartilhado' | 'copiado' | 'cancelado' | 'falhou'>}
 */
export async function compartilharTexto(texto, nav = typeof navigator !== 'undefined' ? navigator : {}) {
  if (typeof nav.share === 'function') {
    try {
      await nav.share({ text: texto });
      return 'compartilhado';
    } catch (erro) {
      if (erro && typeof erro === 'object' && /** @type {{ name?: string }} */ (erro).name === 'AbortError') return 'cancelado';
      // Falha que não foi cancelamento: tenta a área de transferência.
    }
  }
  try {
    if (!nav.clipboard) return 'falhou';
    await nav.clipboard.writeText(texto);
    return 'copiado';
  } catch {
    return 'falhou';
  }
}

/**
 * "<Título> #<número>", as linhas do jogo (sem spoiler) e, por último, o link do jogo.
 * @param {{ titulo: string, numero: number, linhas: string | readonly string[], slug: string }} dados
 */
export function montarTextoCompartilhar({ titulo, numero, linhas, slug }) {
  const corpo = (Array.isArray(linhas) ? linhas : [linhas]).filter((l) => l !== '');
  return [`${titulo} #${numero}`, ...corpo, linkDoJogo(slug)].join('\n');
}
