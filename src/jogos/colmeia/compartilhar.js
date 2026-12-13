// @ts-check
// Texto de compartilhar de Colmeia (docs/jogos/colmeia/PLANO.md, CM-16): nível, percentual, número de palavras e de
// pangramas e uma barra de 10 casas. Nunca traz letras nem palavras. A casca acrescenta o título, o número e o link.
import { NIVEIS, resumoDaPartida } from './regras.js';
import { TEXTOS } from './textos.js';

/** Uma casa por nível alcançado: 🟨 até o nível atual, ⬜ no resto. @param {number} indiceDoNivel */
export function barraDeNiveis(indiceDoNivel) {
  const feitos = Math.min(NIVEIS.length, Math.max(0, indiceDoNivel + 1));
  return '🟨'.repeat(feitos) + '⬜'.repeat(NIVEIS.length - feitos);
}

/**
 * @param {{ conteudo: import('./regras.js').ConteudoColmeia, estado: import('./regras.js').EstadoColmeia }} partida
 * @returns {string[]}
 */
export function linhasDoCompartilhar({ conteudo, estado }) {
  const r = resumoDaPartida(conteudo, estado);
  return [
    TEXTOS.compartilhar.nivel(r.nivel.nome, r.percentual),
    TEXTOS.compartilhar.contagem(r.achadas, r.pangramasAchados),
    barraDeNiveis(r.nivel.indice),
  ];
}
