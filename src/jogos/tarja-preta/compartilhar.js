// @ts-check
// Texto de compartilhar da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 8): número de palpites e porcentagem
// revelada, sem nenhuma palavra do título nem do texto. A casca acrescenta o título do jogo, o número e o link.
import { VALOR_NAO_REVELOU, resumoDaPartida } from './regras.js';
import { TEXTOS } from './textos.js';

/**
 * @param {{ conteudo: import('./regras.js').ConteudoTarjaPreta, jogadas: unknown[], fim: import('../diario/contrato.js').FimDePartida | null }} dados
 * @returns {string[]}
 */
export function linhasDoCompartilhar({ conteudo, jogadas, fim }) {
  const palpites = jogadas.filter((j) => typeof j === 'string');
  const resumo = resumoDaPartida(conteudo, palpites);
  const venceu = fim !== null && fim.valor !== undefined && fim.valor !== VALOR_NAO_REVELOU;
  return [venceu ? TEXTOS.compartilhar.venceu(/** @type {number} */ (fim?.valor)) : TEXTOS.compartilhar.perdeu, TEXTOS.compartilhar.texto(resumo.textoPorcento)];
}
