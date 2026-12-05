// @ts-check
// Texto para compartilhar o resultado (PLANO 4.7). PA-D13/PA-D14 revistos pelo dev em 2026-12-05: o compartilhamento
// agora leva uma imagem 9:16 (imagem.js) e o texto termina com o link do jogo, sem marca da HDL.
import { linkCompleto } from '../compartilhar/textos.js';
import { ETAPAS, ROTAS } from './contrato.js';

const SIMBOLOS = Object.freeze({
  a: '\u{1F7E9}', // quadrado verde
  e: '\u{1F7E5}', // quadrado vermelho
  p: '\u2B1B', // quadrado preto
  vazio: '\u2B1C', // quadrado branco (etapa não jogada)
});

/** Sempre 4 símbolos. @param {string | readonly string[]} historico */
export function quadradinhos(historico) {
  const marcas = Array.from(historico);
  let saida = '';
  for (let i = 0; i < ETAPAS.length; i++) {
    const m = marcas[i];
    saida += m === 'a' || m === 'e' || m === 'p' ? SIMBOLOS[m] : SIMBOLOS.vazio;
  }
  return saida;
}

/** @param {{ numero: number, resultado: import('./contrato.js').Resultado, historico: string | readonly string[] }} dados */
export function textoCompartilhar({ numero, resultado, historico }) {
  const situacao = resultado === 'x' ? 'não acertei' : `acertei em ${resultado}s`;
  return `Primeiro Acorde #${numero} · ${situacao}\n${quadradinhos(historico)}\n${linkCompleto(ROTAS.jogo)}`;
}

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
