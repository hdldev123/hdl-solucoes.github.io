// @ts-check
// Textos da interface da Panelinhas (docs/jogos/panelinhas/PLANO.md, seção 8). Aprovados pelo dev (PN-Q3).
import { MAX_ERROS } from './regras.js';

/** Cor e nome de cada nível (PN-12): o nome vem sempre escrito, para a cor nunca ser o único sinal. */
export const NIVEIS_VISUAIS = Object.freeze({
  1: Object.freeze({ cor: 'amarelo', nome: 'Fácil', quadrado: '🟨' }),
  2: Object.freeze({ cor: 'verde', nome: 'Médio', quadrado: '🟩' }),
  3: Object.freeze({ cor: 'azul', nome: 'Difícil', quadrado: '🟦' }),
  4: Object.freeze({ cor: 'roxo', nome: 'Muito difícil', quadrado: '🟪' }),
});

/** @param {number} nivel */
export const rotuloDoNivel = (nivel) => {
  const v = NIVEIS_VISUAIS[/** @type {1 | 2 | 3 | 4} */ (nivel)];
  return v ? `${v.nome} (${v.cor})` : '';
};

/** @param {number} n */
const erros = (n) => `${n} ${n === 1 ? 'erro' : 'erros'}`;

export const TEXTOS = {
  comoJogar: [
    'Ache 4 grupos de 4 palavras com algo em comum.',
    'Escolha 4 palavras e toque em Enviar. Os grupos vão do mais fácil (amarelo) ao mais difícil (roxo).',
    `Você tem ${MAX_ERROS} erros para gastar; no ${MAX_ERROS}º, a partida acaba.`,
    'Se 3 das 4 forem do mesmo grupo, avisamos: faltou uma.',
  ],
  tabuleiro: {
    palavras: 'Palavras',
    errosRestantes: (/** @type {number} */ n) => `Erros restantes: ${n}`,
    embaralhar: 'Embaralhar',
    desmarcar: 'Desmarcar',
    enviar: 'Enviar',
    maximo: 'Escolha no máximo 4 palavras.',
  },
  avisos: {
    achou: (/** @type {string} */ tema) => `Grupo achado: ${tema}.`,
    quase: (/** @type {number} */ restantes) => `Faltou uma! Erros restantes: ${restantes}.`,
    errou: (/** @type {number} */ restantes) => `Não é um grupo. Erros restantes: ${restantes}.`,
    repetida: 'Você já tentou essas 4.',
    jaAchada: 'Essas palavras já estão em um grupo.',
  },
  fim: {
    venceu: 'Você achou os 4 grupos!',
    comErros: (/** @type {number} */ n) => (n === 0 ? 'Sem nenhum erro.' : `Com ${erros(n)}.`),
    perdeu: 'Não foi dessa vez.',
    naoAchado: 'não achado',
    gruposTitulo: 'Os grupos',
    tentativasTitulo: 'Suas tentativas',
    semTentativas: 'Nenhuma tentativa.',
    /** @param {[number, number][]} grupos pares [nível, quantidade], do maior para o menor */
    resumoDaTentativa: (grupos) => {
      const partes = grupos.map(([nivel, qtd], i) => (i === 0 ? `${qtd} ${qtd === 1 ? 'palavra' : 'palavras'} do nível ${nivel}` : `${qtd} do nível ${nivel}`));
      return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}` : (partes[0] ?? '');
    },
    tentativa: (/** @type {number} */ n, /** @type {string} */ resumo) => `Tentativa ${n}: ${resumo}`,
  },
  compartilhar: {
    venceu: (/** @type {number} */ n) => (n === 0 ? 'Achei os 4 grupos sem erro' : `Achei os 4 grupos com ${erros(n)}`),
    perdeu: (/** @type {number} */ achados) => `Achei ${achados} de 4 grupos`,
  },
  /** Rótulo da fatia do gráfico da comunidade. @param {string} codigo */
  fatia: (codigo) => (codigo === 'x' ? 'Não fechou' : codigo === '0' ? 'Sem erro' : erros(Number(codigo))),
};
