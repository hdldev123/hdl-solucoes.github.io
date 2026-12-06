// @ts-check
// Fila de exemplo do Quanto Custava? (docs/jogos/quanto-custava/PLANO.md, seção 7): 3 dias com itens INVENTADOS, públicos.
// Vale fora de produção, no lugar da fila real. Os valores corrigidos também são inventados.
const URL_DO_JOGO = 'https://www.hdlsolucoes.dev.br/jogos/quanto-custava/';

export default {
  versao: 1,
  formato: 'aberto',
  jogo: 'quanto-custava',
  inicio: null,
  fila: {
    versao: 1,
    jogo: 'quanto-custava',
    geradoEm: '2026-12-05T00:00:00.000Z',
    rascunho: true,
    dias: [
      {
        dia: 1,
        enunciado: 'Uma unidade de ioiô de madeira de exemplo, em 1999 (média anual, Brasil)',
        preco: 85,
        explicacao: 'Preço inventado só para o ensaio: nenhum ioiô de exemplo foi vendido por esse valor.',
        fonte: 'Exemplo inventado (ensaio)',
        url: URL_DO_JOGO,
        corrigidoCentavos: 230,
        refCorrecao: '2026-10',
      },
      {
        dia: 2,
        enunciado: 'Um quilo de farinha de exemplo, em 2008 (média anual, Brasil)',
        preco: 1234,
        explicacao: 'Preço inventado só para o ensaio, com centavos para testar a formatação.',
        fonte: 'Exemplo inventado (ensaio)',
        url: URL_DO_JOGO,
        corrigidoCentavos: 3050,
        refCorrecao: '2026-10',
      },
      {
        dia: 3,
        enunciado: 'Uma bicicleta imaginária de exemplo, em 2015 (janeiro, Brasil)',
        preco: 245000,
        explicacao: 'Preço inventado só para o ensaio, acima de mil reais.',
        fonte: 'Exemplo inventado (ensaio)',
        url: URL_DO_JOGO,
        corrigidoCentavos: 412000,
        refCorrecao: '2026-10',
      },
    ],
  },
};
