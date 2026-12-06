// @ts-check
// Textos da interface de Coroas (docs/jogos/coroas/PLANO.md, seção 7).
import { LIMITES_S, diaDaSemana } from './regras.js';
import { formatarTempo } from './relogio.js';

const DIAS_DA_SEMANA = Object.freeze(['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']);

/** Nome da cor de cada região, para o leitor de tela e para quem não enxerga bem a cor (CR-14). */
export const NOMES_DAS_CORES = Object.freeze(['salmão', 'laranja', 'amarela', 'verde', 'turquesa', 'azul', 'anil', 'roxa', 'rosa', 'bege']);

/** @param {number} indice região de 0 a 9 */
export const letraDaRegiao = (indice) => String.fromCharCode(65 + indice);

/** "Tabuleiro 9×9 de sexta-feira". @param {number} n @param {string} dia */
export const tituloDoTabuleiro = (n, dia) => `Tabuleiro ${n}×${n} de ${DIAS_DA_SEMANA[diaDaSemana(dia)]}`;

/** Valor de uma faixa em segundos: 30 → "30 s"; 90 → "1,5 min"; 3600 → "1 h". @param {number} s @returns {{ numero: string, unidade: string }} */
function medida(s) {
  if (s < 60) return { numero: String(s), unidade: 's' };
  if (s < 3600) return { numero: String(s / 60).replace('.', ','), unidade: 'min' };
  return { numero: String(s / 3600).replace('.', ','), unidade: 'h' };
}
/** @param {{ numero: string, unidade: string }} m */
const junto = (m) => `${m.numero} ${m.unidade}`;

/**
 * Rótulo de uma faixa da comunidade: "até 15 s", "de 15 a 30 s", "de 45 s a 1 min", …, "mais de 1 h".
 * @param {string} codigo
 */
export function rotuloDaFatia(codigo) {
  const i = Number(codigo);
  if (!Number.isInteger(i) || i < 0 || i > LIMITES_S.length) return '';
  if (i === 0) return `até ${junto(medida(LIMITES_S[0]))}`;
  if (i === LIMITES_S.length) return `mais de ${junto(medida(LIMITES_S[i - 1]))}`;
  const de = medida(LIMITES_S[i - 1]);
  const ate = medida(LIMITES_S[i]);
  return de.unidade === ate.unidade ? `de ${de.numero} a ${junto(ate)}` : `de ${junto(de)} a ${junto(ate)}`;
}

export const TEXTOS = {
  comoJogar: [
    'Ponha uma coroa em cada linha, em cada coluna e em cada região de cor.',
    'Duas coroas não podem se encostar, nem na diagonal.',
    'Toque uma vez para marcar X (casa sem coroa) e outra vez para pôr a coroa. Arraste para marcar vários X.',
    'O tabuleiro cresce na semana: 7×7 na segunda, 10×10 no domingo. Seu tempo é comparado com o de quem jogou hoje.',
  ],
  antes: {
    aviso: 'O tempo começa a contar quando você tocar em Começar.',
    comecar: 'Começar',
  },
  pausa: {
    pausado: 'Pausado',
    aviso: 'O tabuleiro fica coberto enquanto o tempo está parado.',
    pausar: 'Pausar',
    continuar: 'Continuar',
  },
  tabuleiro: {
    grade: (/** @type {number} */ n) => `Tabuleiro ${n} por ${n}`,
    tempo: 'Tempo',
    coroas: (/** @type {number} */ feitas, /** @type {number} */ n) => `Coroas: ${feitas} de ${n}`,
    desfazer: 'Desfazer',
    limpar: 'Limpar',
    limparPergunta: 'Limpar todo o tabuleiro?',
    limparSim: 'Sim, limpar',
    limparNao: 'Cancelar',
    mostrarLetras: 'Mostrar letras',
    limpou: 'Tabuleiro limpo.',
    desfez: 'Jogada desfeita.',
    nadaParaDesfazer: 'Nada para desfazer.',
  },
  /** Nome falado de uma casa: "Linha 3, coluna 5, região C, laranja: coroa". */
  casa: (/** @type {number} */ linha, /** @type {number} */ coluna, /** @type {number} */ regiao, /** @type {string} */ estado) =>
    `Linha ${linha + 1}, coluna ${coluna + 1}, região ${letraDaRegiao(regiao)}, ${NOMES_DAS_CORES[regiao]}: ${estado}`,
  emConflito: ', em conflito',
  estadoDaCasa: { '.': 'vazia', x: 'marcada com X', c: 'coroa' },
  conflito: {
    linha: (/** @type {number} */ i) => `Mais de uma coroa na linha ${i + 1}.`,
    coluna: (/** @type {number} */ i) => `Mais de uma coroa na coluna ${i + 1}.`,
    regiao: (/** @type {number} */ i) => `Mais de uma coroa na região ${letraDaRegiao(i)}.`,
    encostadas: (/** @type {number} */ i) => `Coroas encostadas nas linhas ${i + 1} e ${i + 2}.`,
    outros: (/** @type {number} */ k) => (k === 1 ? ' Mais 1 conflito.' : ` Mais ${k} conflitos.`),
  },
  fim: {
    resolvido: (/** @type {number} */ ms) => `Resolvido em ${formatarTempo(ms)}!`,
    sobre: (/** @type {number} */ n, /** @type {string} */ dia) => tituloDoTabuleiro(n, dia),
    tabuleiro: (/** @type {number} */ n) => `Tabuleiro ${n} por ${n} resolvido, com uma coroa em cada linha, coluna e região.`,
  },
  erros: {
    conferir: 'Não foi possível conferir o tabuleiro. Toque em Continuar e tente de novo.',
  },
  compartilhar: (/** @type {number} */ n, /** @type {number} */ ms) => `👑 ${n}×${n} em ${formatarTempo(ms)}`,
  creditos: 'Tabuleiro gerado por algoritmo para o dia, com uma única solução.',
  fatia: rotuloDaFatia,
};

/**
 * Frase do status para os conflitos de agora (CR-11): o primeiro, e quantos mais há. Vazia sem conflito.
 * @param {readonly import('./regras.js').MotivoDeConflito[]} motivos
 */
export function textoDoConflito(motivos) {
  if (motivos.length === 0) return '';
  const [primeiro] = motivos;
  return TEXTOS.conflito[primeiro.tipo](primeiro.indice) + (motivos.length > 1 ? TEXTOS.conflito.outros(motivos.length - 1) : '');
}
