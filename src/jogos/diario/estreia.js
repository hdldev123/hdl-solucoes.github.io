// @ts-check
// Estreia conjunta dos jogos diários (docs/jogos/diario/PLANO.md, D-08): vale para os jogos sem data própria.
// Jogo com `inicio` no meta.js (cliente) e no módulo da fila ou em `conteudo.inicio` (servidor) estreia nessa data.
/** @type {string | null} AAAA-MM-DD, dia de Brasília. null = ainda sem data. */
export const ESTREIA_DIARIOS = '2026-12-06';
