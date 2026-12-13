// @ts-check
// Termômetro (docs/jogos/termometro/PLANO.md): metadados do jogo para o hub e a página gerada no build.
// `inicio` é a estreia própria do jogo (TM-14) e precisa ser igual ao `inicio` de api/_lib/jogos/termometro/fila.gerada.js
// (um teste da base confere). '2099-01-01' é o marcador provisório; o PR de release roda
// `npm run jogos:fila -- termometro --estreia=AAAA-MM-DD`, que troca as duas datas. Nunca use null.
/** @type {import('../diario/contrato.js').MetaJogoDiario & { inicio: string }} */
export const META = Object.freeze({
  slug: 'termometro',
  titulo: 'Termômetro',
  resumo: 'Descubra a palavra secreta: cada palpite diz o quão perto você está.',
  grupo: 'palavras',
  icone: 'Thermometer',
  pronto: true,
  inicio: '2099-01-01',
});
