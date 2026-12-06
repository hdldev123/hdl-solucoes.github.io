// Tabuleiro 7×7 de teste (de uma semente de teste pública, sem relação com a semente real) e a sua única solução.
// Não é um jogo do site: o arquivo não termina em .test.mjs para o `node --test` não o tratar como teste.
export const CONTEUDO_TESTE = Object.freeze({ n: 7, regioes: 'AAAAABCAAAAACCDDEAACCDEEAAAAFEEEEEAFEEEGGAFFEGGGA' });
/** `SOLUCAO_TESTE[r]` = coluna da coroa na linha r. */
export const SOLUCAO_TESTE = Object.freeze([5, 3, 6, 0, 2, 4, 1]);
