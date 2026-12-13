// @ts-check
// Textos da interface do Termômetro (docs/jogos/termometro/PLANO.md, seção 9).
import { LIMITES, MAX_DICAS } from './regras.js';
import { rotuloDaPosicao } from './temperatura.js';

/** Licença do modelo de vetores (CC BY 4.0) e fontes (TM-Q3). */
export const URL_LICENCA_MODELO = 'https://creativecommons.org/licenses/by/4.0/deed.pt-br';
export const URL_MODELO = 'https://huggingface.co/nilc-nlp/word2vec-skip-gram-300d';
export const URL_ARTIGO = 'https://aclanthology.org/W17-6615/';
export const URL_PORTILEXICON = 'https://github.com/LuceleneL/PortiLexicon-UD';

/** @param {number} n @param {string} um @param {string} varios */
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
/** Número com ponto de milhar: 1000 vira "1.000". @param {number} n */
export const milhar = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export const TEXTOS = {
  comoJogar: [
    'Descubra a palavra secreta do dia. Ela é um substantivo comum.',
    'Cada palpite ganha uma posição: quanto mais perto do sentido da palavra secreta, menor o número. A palavra secreta é a posição 1.',
    'A proximidade vem de como as palavras aparecem juntas em textos, então pode surpreender.',
    'Use palavras de dicionário: singular, masculino e verbo no infinitivo. Acento não importa.',
    `Você tem até ${MAX_DICAS} dicas e pode desistir para ver a palavra.`,
  ],
  carregandoPalavras: 'Carregando as palavras…',
  falhaPalavras: 'Não deu para carregar a lista de palavras.',
  atualizePagina: 'Atualize a página para jogar o desafio de hoje.',
  tentarDeNovo: 'Tentar de novo',
  tabuleiro: {
    campo: 'Seu palpite',
    chutar: 'Chutar',
    ultimo: 'Último palpite',
    posicao: (/** @type {number} */ p) => `posição ${milhar(p)}`,
    palpites: (/** @type {number} */ n) => `Palpites: ${n}`,
    dicas: (/** @type {number} */ d) => `Dicas: ${d} de ${MAX_DICAS}`,
    dica: 'Dica',
    desistir: 'Desistir',
    desistirPergunta: 'Desistir e ver a palavra? O dia conta como não acertado.',
    desistirConfirma: 'Desistir',
    desistirCancela: 'Continuar',
    listaTitulo: 'Seus palpites, do mais perto ao mais longe',
    semPalpites: 'Nenhum palpite ainda.',
    mostrarTodos: (/** @type {number} */ n) => `Mostrar todos (${n})`,
    mostrarMenos: 'Mostrar só os 50 melhores',
    restam: (/** @type {number} */ n) => (n === 1 ? 'Resta 1 palpite' : `Restam ${n} palpites`),
    deDica: 'dica',
    linhaFalada: (/** @type {string} */ palavra, /** @type {number} */ p) => `${palavra}, posição ${milhar(p)}, ${rotuloDaPosicao(p).toLowerCase()}`,
  },
  erros: {
    vazio: 'Digite uma palavra.',
    desconhecida: 'Não conheço essa palavra. Tente o singular, o masculino ou o verbo no infinitivo.',
    repetido: (/** @type {number} */ p) => `Você já tentou essa palavra: posição ${milhar(p)}.`,
    semDica: 'Não há mais dica para hoje.',
    generico: 'Não foi possível usar esse palpite.',
  },
  avisos: {
    contouComo: (/** @type {string} */ lema) => `Contou como ${lema}.`,
    palpite: (/** @type {string} */ palavra, /** @type {number} */ p) => `${palavra}: posição ${milhar(p)}, ${rotuloDaPosicao(p).toLowerCase()}.`,
    dica: (/** @type {string} */ palavra, /** @type {number} */ p) => `Dica: ${palavra}, posição ${milhar(p)}, ${rotuloDaPosicao(p).toLowerCase()}.`,
    acertou: 'Você achou a palavra!',
    desistiu: 'Você desistiu. A palavra aparece abaixo.',
    limite: 'Chegou ao limite de 1.000 palpites. A palavra aparece abaixo.',
  },
  fim: {
    venceu: (/** @type {number} */ n, /** @type {number} */ dicas) => `Você achou em ${plural(n, 'palpite', 'palpites')}${dicas > 0 ? `, com ${plural(dicas, 'dica', 'dicas')}` : ''}!`,
    perdeu: 'Não foi dessa vez.',
    perdeuLimite: 'Os 1.000 palpites acabaram.',
    perdeuDesistiu: 'Você desistiu do dia.',
    palavraEra: 'A palavra era',
    maisProximas10: 'As 10 palavras mais próximas',
    maisProximas100: 'Ver as 100 mais próximas',
    seusMelhores: 'Seus 5 melhores palpites',
    nenhumPalpite: 'Você não chegou a palpitar.',
  },
  creditos: {
    resumo: 'Créditos e licenças',
    modelo: 'Proximidade calculada pela HDL com os vetores word2vec do NILC-Embeddings (Hartmann et al., 2017), licença CC BY 4.0. Mudança: as posições foram calculadas a partir dos vetores.',
    lista: 'Lista de palavras: lemas do PortiLexicon-UD (NILC e C4AI-USP), licença MIT.',
    linkModelo: 'Modelo e licença CC BY 4.0',
    linkArtigo: 'Artigo do NILC-Embeddings',
    linkLista: 'PortiLexicon-UD',
    ensaio: 'No ensaio, as palavras e as posições são inventadas e não vêm do modelo.',
    abreEmNovaAba: 'abre em nova aba',
  },
  compartilhar: {
    venceu: (/** @type {number} */ n, /** @type {number} */ dicas) => `Acertei em ${plural(n, 'palpite', 'palpites')}${dicas > 0 ? `, com ${plural(dicas, 'dica', 'dicas')}` : ''}`,
    perdeu: (/** @type {number} */ n) => `Não acertei: ${plural(n, 'palpite', 'palpites')}`,
  },
};

/**
 * Rótulo de uma faixa do gráfico da comunidade: "até 5 palpites", "6 a 10", …, "501 a 1.000" e "Não acertou".
 * @param {string} codigo @param {any} [comunidade] comunidade de faixas: `limites`
 */
export function rotuloDaFatia(codigo, comunidade) {
  const limites = comunidade && Array.isArray(comunidade.limites) ? comunidade.limites : LIMITES;
  const i = Number(codigo);
  if (!Number.isInteger(i) || i < 0 || i > limites.length) return codigo;
  if (i === limites.length) return 'Não acertou';
  return i === 0 ? `até ${limites[0]} palpites` : `${milhar(limites[i - 1] + 1)} a ${milhar(limites[i])}`;
}
