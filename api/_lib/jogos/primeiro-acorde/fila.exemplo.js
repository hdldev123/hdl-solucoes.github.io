// Fila de exemplo do Primeiro Acorde (docs/jogos/primeiro-acorde/PLANO.md, seção 4.4.6): 3 dias com músicas públicas.
// Vale na máquina do dev sem chave e, fora de produção, enquanto fila.gerada.js estiver vazio. Em produção, nunca.
// Faixas conferidas no Deezer em 2026-12-04 (prévia, sem letra explícita, BR e US). O `inicio` é definido pelo servidor.

const capa = (hash) => `https://cdn-images.dzcdn.net/images/cover/${hash}/250x250-000000-80-0-0.jpg`;

/** @type {import('../../../../src/jogos/primeiro-acorde/contrato.js').ModuloFilaAberto} */
export default {
  versao: 1,
  formato: 'aberto',
  inicio: null,
  fila: {
    versao: 1,
    jogo: 'primeiro-acorde',
    geradoEm: '2026-12-04T00:00:00.000Z',
    rascunho: true,
    dias: [
      {
        dia: 1,
        opcoes: [
          { titulo: 'Tusa', artista: 'KAROL G, Nicki Minaj' },
          { titulo: 'Hawái', artista: 'Maluma' },
          { titulo: 'Envolver', artista: 'Anitta' },
          { titulo: 'Bichota', artista: 'KAROL G' },
        ],
        correta: 2,
        resposta: {
          titulo: 'Envolver', artista: 'Anitta', ano: 2021, deezerId: 1539306892,
          capa: capa('d4057cde2b30078608ff0b71c63f23e6'), inicio: 0,
        },
      },
      {
        dia: 2,
        opcoes: [
          { titulo: 'Blinding Lights', artista: 'The Weeknd' },
          { titulo: 'Levitating', artista: 'Dua Lipa' },
          { titulo: 'Watermelon Sugar', artista: 'Harry Styles' },
          { titulo: "Don't Start Now", artista: 'Dua Lipa' },
        ],
        correta: 0,
        resposta: {
          titulo: 'Blinding Lights', artista: 'The Weeknd', ano: 2019, deezerId: 908604612,
          capa: capa('fd00ebd6d30d7253f813dba3bb1c66a9'), inicio: 0,
        },
      },
      {
        dia: 3,
        opcoes: [
          { titulo: 'Closer', artista: 'The Chainsmokers, Halsey' },
          { titulo: 'Something Just Like This', artista: 'The Chainsmokers, Coldplay' },
          { titulo: 'Perfect', artista: 'Ed Sheeran' },
          { titulo: 'Shape of You', artista: 'Ed Sheeran' },
        ],
        correta: 3,
        resposta: {
          titulo: 'Shape of You', artista: 'Ed Sheeran', ano: 2017, deezerId: 139470659,
          capa: capa('107c2b43f10c249077c1f7618563bb63'), inicio: 0,
        },
      },
    ],
  },
};
