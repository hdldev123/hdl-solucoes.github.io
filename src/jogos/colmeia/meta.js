// @ts-check
// Colmeia (docs/jogos/colmeia/PLANO.md): jogo diário pronto.
// `inicio`: marcador "ainda sem estreia" (CM-15); o PR de release troca pela data do merge na `main`, a mesma de
// api/_lib/jogos/colmeia/jogo.js (conteudo.inicio). Depois do início, a data não muda mais.
/** @type {import('../diario/contrato.js').MetaJogoDiario & { inicio?: string | null }} */
export const META = Object.freeze({
  slug: 'colmeia',
  titulo: 'Colmeia',
  resumo: 'Forme palavras com as 7 letras da colmeia, sempre com a do centro.',
  grupo: 'palavras',
  icone: 'Hexagon',
  pronto: true,
  inicio: '2099-01-01',
});
