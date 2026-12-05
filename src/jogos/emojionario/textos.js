// @ts-check
// Textos do Emojionário (aprovados em EM-Q1). Português do Brasil.

export const TEXTOS = {
  resumo: 'Descubra o filme, a novela, a série ou o ditado escondido nos emojis.',
  comoJogar: [
    'Os emojis contam um filme, uma novela, uma série, um ditado ou uma expressão.',
    'Escolha entre 4 opções. Cada erro descarta a opção e libera uma pista: primeiro a categoria, depois mais emojis.',
    'Se sobrar só uma opção, a partida acaba.',
  ],
  creditos: 'Os emojis aparecem com a fonte do seu aparelho; em aparelhos antigos, algum pode aparecer diferente.',
  tituloEmojis: 'Emojis do dia',
  pista1: 'Pista 1 · Categoria',
  pista2: 'Pista 2 · Mais emojis',
  /** @param {string} rotulo */
  categoriaLiberada: (rotulo) => `É: ${rotulo}`,
  pista1Bloqueada: 'Aparece depois do 1º erro',
  pista2Bloqueada: 'Aparece depois do 2º erro',
  opcoes: 'Opções',
  descartada: 'descartada',
  /** @param {number} n */
  palpites: (n) => `Você tem ${n} ${n === 1 ? 'palpite' : 'palpites'}`,
  /** @type {Record<string, string>} */
  avisos: {
    'pista:categoria': 'Não é essa. Pista liberada: a categoria.',
    'pista:emojis': 'Não é essa. Pista liberada: mais emojis.',
    acertou: 'Acertou!',
    perdeu: 'Não foi dessa vez.',
  },
  /** @param {string} resposta */
  era: (resposta) => `Era: ${resposta}`,
  /** @param {string} codigo */
  resultado: (codigo) => (codigo === '1' ? 'Acertou de primeira' : codigo === 'x' ? 'Não acertou' : `Acertou no ${codigo}º palpite`),
  porque: 'Por que esses emojis',
  /** @param {string} codigo */
  fatia: (codigo) => (codigo === '1' ? 'De primeira' : codigo === 'x' ? 'Não acertou' : `No ${codigo}º palpite`),
};
