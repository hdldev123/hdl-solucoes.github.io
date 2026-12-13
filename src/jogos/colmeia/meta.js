// @ts-check
// Colmeia (docs/jogos/colmeia/PLANO.md): jogo diário pronto.
// `inicio` (CM-15): estreia em 2026-12-13, gravada pelo PR de release 1.19.0; a mesma de api/_lib/jogos/colmeia/jogo.js
// (conteudo.inicio). Depois do início, a data não muda mais.
/** @type {import('../diario/contrato.js').MetaJogoDiario & { inicio?: string | null }} */
export const META = Object.freeze({
  slug: 'colmeia',
  titulo: 'Colmeia',
  resumo: 'Forme palavras com as 7 letras da colmeia, sempre com a do centro.',
  grupo: 'palavras',
  icone: 'Hexagon',
  pronto: true,
  inicio: '2026-12-13',
});
