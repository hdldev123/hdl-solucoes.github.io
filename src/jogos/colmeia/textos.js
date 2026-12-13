// @ts-check
// Textos da interface de Colmeia (docs/jogos/colmeia/PLANO.md, seção 9). Os nomes dos níveis vêm de `NIVEIS` (regras.js).
import { NIVEIS, pontosDaPalavra, resumoDaPartida } from './regras.js';

/** Links dos créditos (CM-Q4): repositório do léxico, licença MIT, modelo do NILC e licença CC BY 4.0. */
export const LINKS = Object.freeze({
  portilexicon: 'https://github.com/LuceleneL/PortiLexicon-UD',
  mit: 'https://opensource.org/license/mit',
  nilc: 'https://huggingface.co/nilc-nlp/word2vec-skip-gram-300d',
  ccby: 'https://creativecommons.org/licenses/by/4.0/deed.pt-br',
});

/** "1 ponto", "38 pontos". @param {number} n */
export const formatarPontos = (n) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`;

/** "1 palavra", "28 palavras". @param {number} n */
export const formatarPalavras = (n) => `${n} ${n === 1 ? 'palavra' : 'palavras'}`;

/** "1 pangrama", "2 pangramas". @param {number} n */
export const formatarPangramas = (n) => `${n} ${n === 1 ? 'pangrama' : 'pangramas'}`;

export const TEXTOS = {
  comoJogar: [
    'Forme palavras de 4 letras ou mais com as letras da colmeia. A letra do centro entra em todas, e as letras podem se repetir.',
    'Valem palavras de dicionário: substantivo e adjetivo no masculino singular e verbo no infinitivo. Nomes próprios não valem.',
    'Acento e cedilha não contam: digite sem eles, se quiser.',
    'Palavra de 4 letras vale 1 ponto; maior, 1 por letra. O pangrama usa as 7 letras e vale 7 a mais.',
    'Quando quiser, encerre o dia para ver como foi a comunidade.',
  ],
  tabuleiro: {
    colmeia: 'Colmeia de letras',
    palavra: 'Palavra montada',
    palavraVazia: 'Toque nas letras ou digite',
    letra: (/** @type {string} */ l) => `Letra ${l.toUpperCase()}`,
    letraCentral: (/** @type {string} */ l) => `Letra central ${l.toUpperCase()}`,
    apagar: 'Apagar',
    embaralhar: 'Embaralhar',
    enviar: 'Enviar',
    nivel: (/** @type {string} */ nome) => `Nível ${nome}`,
    falta: (/** @type {number} */ n, /** @type {string} */ proximo) => `${n === 1 ? 'falta' : 'faltam'} ${n} para ${proximo}`,
    nivelMaximo: 'Nível máximo',
    achadas: (/** @type {number} */ n) => `Palavras achadas: ${n}`,
    verAchadas: (/** @type {number} */ n) => `Ver ${n === 1 ? 'a palavra' : `as ${n} palavras`}`,
    pangrama: 'pangrama',
    encerrar: 'Encerrar o dia',
    encerrarPergunta: 'Encerrar a partida de hoje? Você não vai poder achar mais palavras hoje, e sua pontuação vai para a comunidade.',
    encerrarSim: 'Encerrar',
    encerrarNao: 'Continuar jogando',
  },
  /** Mensagens das tentativas recusadas (seção 9). `sem_centro` leva a letra central. */
  erros: {
    curta: 'Use pelo menos 4 letras.',
    letra_fora: 'Use só as letras da colmeia.',
    sem_centro: (/** @type {string} */ centro) => `Use a letra central (${centro.toUpperCase()}).`,
    nao_esta: 'Essa palavra não está na lista de hoje.',
    repetida: 'Você já achou essa palavra.',
    generico: 'Não deu para aceitar essa palavra. Tente de novo.',
  },
  acao: {
    achou: (/** @type {string} */ pontos) => `Boa! +${pontos}.`,
    pangrama: (/** @type {string} */ pontos) => `Pangrama! +${pontos}.`,
    nivel: (/** @type {string} */ nome) => `Você chegou ao nível ${nome}.`,
    rainha: 'Rainha! Você achou todas as palavras de hoje.',
    encerrou: (/** @type {string} */ nome) => `Dia encerrado no nível ${nome}.`,
  },
  fim: {
    nivel: (/** @type {string} */ nome) => `Nível ${nome}`,
    pontos: (/** @type {number} */ pontos, /** @type {number} */ maximo, /** @type {number} */ percentual) => `${pontos} de ${maximo} pontos (${percentual}%)`,
    achou: (/** @type {number} */ achadas, /** @type {number} */ total) => `Você achou ${achadas} de ${total} palavras`,
    pangramas: (/** @type {number} */ achados, /** @type {number} */ total) => `Pangramas: ${achados} de ${total}`,
    lista: 'As palavras de hoje',
    achouMarca: 'achou',
    naoAchouMarca: 'não achou',
    pangrama: 'pangrama',
  },
  compartilhar: {
    nivel: (/** @type {string} */ nome, /** @type {number} */ percentual) => `Nível ${nome} · ${percentual}%`,
    contagem: (/** @type {number} */ palavras, /** @type {number} */ pangramas) =>
      pangramas > 0 ? `${formatarPalavras(palavras)} · ${formatarPangramas(pangramas)} ★` : formatarPalavras(palavras),
  },
  creditos: {
    titulo: 'Créditos das palavras',
    abreEmNovaAba: 'abre em nova aba',
    palavrasDo: 'Palavras do',
    palavrasDepois: '(NILC/C4AI-USP; Copyright (c) 2023 Lucelene Lopes; licença',
    mit: 'MIT',
    frequencia: 'Palavras comuns escolhidas pela frequência do',
    frequenciaDepois: '(Hartmann et al., 2017; licença',
    ccby: 'CC BY 4.0',
    mudanca: 'A frequência foi usada só para escolher as palavras mais comuns.',
    gerado: 'Letras e lista geradas por algoritmo para o dia.',
  },
};

/**
 * Mensagem de uma tentativa recusada (códigos de `avaliarTentativa`).
 * @param {string} codigo @param {string} centro
 */
export function mensagemDaTentativa(codigo, centro) {
  switch (codigo) {
    case 'curta': return TEXTOS.erros.curta;
    case 'letra_fora': return TEXTOS.erros.letra_fora;
    case 'sem_centro': return TEXTOS.erros.sem_centro(centro);
    case 'nao_esta': return TEXTOS.erros.nao_esta;
    case 'repetida': return TEXTOS.erros.repetida;
    default: return TEXTOS.erros.generico;
  }
}

/**
 * Texto anunciado depois de cada jogada boa (a casca põe numa região `aria-live="polite"`). O espaço sem quebra no fim
 * alterna a cada jogada para o leitor de tela anunciar de novo uma mensagem igual à anterior.
 * @param {string} ultimaAcao
 * @param {{ conteudo: import('./regras.js').ConteudoColmeia, estado: import('./regras.js').EstadoColmeia, jogadas?: unknown[] }} ctx
 *   `estado` já é o de depois da jogada
 */
export function textoDaAcao(ultimaAcao, { conteudo, estado, jogadas = [] }) {
  const alternar = jogadas.length % 2 === 1 ? ' ' : '';
  const depois = resumoDaPartida(conteudo, estado);
  if (ultimaAcao === 'rainha') return TEXTOS.acao.rainha + alternar;
  if (ultimaAcao === 'encerrou') return TEXTOS.acao.encerrou(depois.nivel.nome) + alternar;
  if (ultimaAcao !== 'achou' && ultimaAcao !== 'pangrama') return '';
  const i = estado.achadas[estado.achadas.length - 1];
  const antes = resumoDaPartida(conteudo, { achadas: estado.achadas.slice(0, -1) });
  const pontos = formatarPontos(pontosDaPalavra(conteudo, i));
  const base = ultimaAcao === 'pangrama' ? TEXTOS.acao.pangrama(pontos) : TEXTOS.acao.achou(pontos);
  const subiu = depois.nivel.indice > antes.nivel.indice ? ` ${TEXTOS.acao.nivel(depois.nivel.nome)}` : '';
  return base + subiu + alternar;
}

/**
 * Rótulo de cada faixa da comunidade (CM-14): uma faixa por nível, então o nome do nível.
 * @param {string} codigo
 */
export function rotuloDaFatia(codigo) {
  const i = Number(codigo);
  return Number.isInteger(i) && i >= 0 && i < NIVEIS.length ? NIVEIS[i].nome : '';
}
