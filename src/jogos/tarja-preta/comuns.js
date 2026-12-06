// @ts-check
// Palavras comuns da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, TP-04): já vêm abertas, e palpite nelas é recusado.
// Lista pública e fixa, já normalizada (sem acento, minúscula). Mudar a lista muda as regras: `REGRAS.versao` sobe.
// Formas que coincidem depois da normalização ("é" e "e", "à" e "a") aparecem uma vez só.

/** @type {readonly string[]} */
export const LISTA_COMUNS = Object.freeze([
  // artigos
  'o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas',
  // preposições
  'de', 'em', 'por', 'para', 'pra', 'com', 'sem', 'sob', 'sobre', 'entre', 'ate', 'desde', 'apos', 'contra', 'ante', 'perante',
  // contrações
  'do', 'da', 'dos', 'das', 'no', 'na', 'nos', 'nas', 'ao', 'aos', 'pelo', 'pela', 'pelos', 'pelas',
  'num', 'numa', 'nuns', 'numas', 'dum', 'duma',
  'deste', 'desta', 'destes', 'destas', 'neste', 'nesta', 'nestes', 'nestas',
  'desse', 'dessa', 'desses', 'dessas', 'nesse', 'nessa', 'nesses', 'nessas',
  'daquele', 'daquela', 'daqueles', 'daquelas', 'naquele', 'naquela', 'naqueles', 'naquelas',
  'aquele', 'aquela', 'aqueles', 'aquelas', 'dele', 'dela', 'deles', 'delas', 'nele', 'nela', 'neles', 'nelas',
  // conjunções
  'e', 'ou', 'mas', 'que', 'se', 'como', 'quando', 'porque', 'pois', 'porem', 'nem', 'embora', 'enquanto', 'onde',
  // pronomes
  'ele', 'ela', 'eles', 'elas', 'eu', 'voce', 'seu', 'sua', 'seus', 'suas', 'este', 'estes', 'estas', 'esse', 'essa', 'esses', 'essas',
  'isso', 'isto', 'aquilo', 'lhe', 'lhes', 'me', 'te', 'qual', 'quais', 'cujo', 'cuja', 'cujos', 'cujas',
  // verbos mais frequentes (ser, estar, ter, haver); "e" (é) já está nas conjunções
  'sao', 'foi', 'foram', 'era', 'eram', 'ser', 'sendo', 'sido', 'esta', 'estao', 'estava', 'tem', 'tinha', 'ter', 'ha', 'houve',
  // advérbios e quantidades
  'nao', 'mais', 'muito', 'muitos', 'muita', 'muitas', 'ja', 'ainda', 'tambem', 'assim', 'entao', 'so', 'apenas', 'bem', 'menos', 'tao',
  'todo', 'toda', 'todos', 'todas',
]);

/** Conjunto para consulta rápida. */
export const COMUNS = new Set(LISTA_COMUNS);
