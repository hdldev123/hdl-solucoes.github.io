// @ts-check
// Total de palavras e SHA-256 de cada vocabulário (docs/jogos/termometro/PLANO.md, seção 2.5). Gerado pelo script:
// `npm run jogos:fila -- termometro --atualizar-modelo` (versão 1 em diante) e `--exemplo` (versão 0). Não edite à mão.
// Pequeno de propósito: as regras e o servidor importam só isto, nunca a lista de palavras.
/** @type {Readonly<Record<number, { readonly total: number, readonly sha256: string }>>} */
export const VOCABULARIOS = Object.freeze({
  0: Object.freeze({ total: 72, sha256: 'd66c66956dc338e22fd76375e7b07e56b72170e4a081c5c7f9b9c43c0a351731' }),
  1: Object.freeze({ total: 13641, sha256: '2ecf805702b794e4db5778f90eef87d97d818f8782b6b4beb2b510360f122ebf' }),
});
