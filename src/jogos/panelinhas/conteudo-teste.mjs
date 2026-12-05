// Conteúdo inventado para os testes da Panelinhas (não é do jogo real). Não é um teste: o nome não termina em .test.mjs.
// Os itens de cada grupo ficam em posições espalhadas, para o índice não coincidir com a ordem do grupo.

export const PALAVRAS_TESTE = Array.from({ length: 16 }, (_, i) => `QX${String(i + 1).padStart(2, '0')}`);

/** @type {import('./regras.js').ConteudoPanelinhas} */
export const CONTEUDO_TESTE = {
  palavras: PALAVRAS_TESTE,
  grupos: [
    { nivel: 1, tema: 'Tema um', itens: [1, 5, 8, 12] },
    { nivel: 2, tema: 'Tema dois', itens: [0, 3, 6, 10] },
    { nivel: 3, tema: 'Tema três', itens: [2, 7, 9, 11] },
    { nivel: 4, tema: 'Tema quatro', itens: [4, 13, 14, 15] },
  ],
};
