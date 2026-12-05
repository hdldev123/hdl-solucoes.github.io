// @ts-check
// Legenda e texto alternativo da imagem de compartilhamento do Disco de Ouro (puro, sem DOM).
import { linkCompleto } from '../../compartilhar/textos.js';
import { ROTAS } from '../contrato.js';
import { TEXTOS } from '../textos.js';

/** @typedef {{ tipo: 'escolhas' | 'campea', itens: { ano: number, musica: import('../contrato.js').Musica }[] }} DadosLegenda */

/** @param {number} n */
const musicas = (n) => `${n} ${n === 1 ? 'música' : 'músicas'}`;

/** Texto que acompanha a imagem (legenda do post, mensagem do WhatsApp). @param {DadosLegenda} dados */
export function legendaCompartilhar({ tipo, itens }) {
  const link = linkCompleto(ROTAS.jogo);
  if (tipo === 'campea' && itens[0]) {
    const { ano, musica } = itens[0];
    return `Minha campeã no ${TEXTOS.jogo.nome}: ${musica.titulo}, de ${musica.artista} (${ano}). Qual seria a sua?\n${link}`;
  }
  return `Meu ${TEXTOS.jogo.nome}: ${musicas(itens.length)}, uma por ano. Monte o seu:\n${link}`;
}

/** Texto alternativo da prévia da imagem. @param {DadosLegenda} dados */
export function textoAlternativo({ tipo, itens }) {
  if (tipo === 'campea' && itens[0]) {
    const { ano, musica } = itens[0];
    return `Minha campeã no ${TEXTOS.jogo.nome}: capa de ${musica.titulo}, de ${musica.artista} (${ano}).`;
  }
  const lista = itens.slice(0, 5).map(({ ano, musica }) => `${musica.titulo} (${ano})`).join(', ');
  const resto = itens.length > 5 ? ' e outras' : '';
  return `Meu ${TEXTOS.jogo.nome}: ${musicas(itens.length)}, uma por ano${lista ? `. ${lista}${resto}` : ''}.`;
}
