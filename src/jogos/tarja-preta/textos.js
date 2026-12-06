// @ts-check
// Textos da interface da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 8).
import { LIMITES, MAX_PALPITES } from './regras.js';

/** Endereço da licença do conteúdo (TP-13). */
export const URL_LICENCA = 'https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br';
const ORIGEM_WIKIPEDIA = 'https://pt.wikipedia.org';

/** Título da página no endereço: espaço vira `_` e o resto é codificado (TP-14). @param {string} pagina */
const caminhoDaPagina = (pagina) => encodeURIComponent(pagina.replace(/ /g, '_'));

/**
 * Links do artigo, montados no aparelho a partir de `pagina` e `revid` (TP-14): nenhum `href` vem pronto da fila.
 * @param {{ pagina: string, revid: number }} dados
 */
export function linksDoArtigo({ pagina, revid }) {
  const caminho = caminhoDaPagina(pagina);
  return {
    revisao: `${ORIGEM_WIKIPEDIA}/w/index.php?title=${caminho}&oldid=${encodeURIComponent(String(revid))}`,
    historico: `${ORIGEM_WIKIPEDIA}/w/index.php?title=${caminho}&action=history`,
    licenca: URL_LICENCA,
  };
}

/** AAAA-MM-DD → DD/MM/AAAA. @param {string} dia */
export function dataLonga(dia) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : dia;
}

/** @param {number} n @param {string} um @param {string} varios */
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export const TEXTOS = {
  comoJogar: [
    'O texto é o começo de um artigo da Wikipédia em português, com as palavras tapadas.',
    'Digite uma palavra: todas as vezes que ela aparece são reveladas. Acento e maiúscula não contam.',
    'As palavras mais comuns, como “de”, “o” e “que”, já vêm abertas.',
    'Você vence quando revela todas as palavras do título.',
  ],
  tabuleiro: {
    titulo: 'Título:',
    campo: 'Seu palpite',
    revelar: 'Revelar',
    palpites: (/** @type {number} */ n) => `Palpites: ${n} de ${MAX_PALPITES}`,
    tituloPlacar: (/** @type {number} */ feitas, /** @type {number} */ total) => `Título: ${feitas} de ${total} ${total === 1 ? 'palavra' : 'palavras'}`,
    textoPlacar: (/** @type {number} */ pct) => `Texto: ${pct}% revelado`,
    restam: (/** @type {number} */ n) => (n === 1 ? 'Resta 1 palpite.' : `Restam ${n} palpites.`),
    letras: (/** @type {number} */ n) => (n === 1 ? '1 letra' : `${n} letras`),
    tapada: (/** @type {number} */ n) => `tapada, ${n === 1 ? '1 letra' : `${n} letras`}`,
    proxima: 'Próxima ocorrência',
    listaTitulo: (/** @type {number} */ n) => `Seus palpites (${n})`,
    soAchou: 'Só os que acharam',
    semPalpites: 'Nenhum palpite ainda.',
    semResultado: 'Nenhum palpite achou algo.',
    itemPalpite: (/** @type {string} */ palavra, /** @type {number} */ n) => `${palavra} · ${n}`,
    itemPalpiteFalado: (/** @type {string} */ palavra, /** @type {number} */ n) => `${palavra}: ${n === 0 ? 'nenhuma ocorrência' : plural(n, 'ocorrência', 'ocorrências')}`,
    desistir: 'Desistir e ver o artigo',
    desistirPergunta: 'Desistir mostra o artigo e encerra a partida de hoje.',
    desistirConfirma: 'Desistir',
    desistirCancela: 'Continuar jogando',
  },
  erros: {
    umaPalavra: 'Digite uma palavra só, sem espaço.',
    longa: `Palavra longa demais (até 24 letras).`,
    alfabeto: 'Use só letras de A a Z e números.',
    vazio: 'Digite uma palavra.',
    comum: 'Essa palavra já vem aberta.',
    repetido: 'Você já tentou essa palavra.',
    generico: 'Não deu para aceitar esse palpite.',
  },
  avisos: {
    achou: (/** @type {string} */ palavra, /** @type {number} */ n) => `${palavra}: ${plural(n, 'ocorrência', 'ocorrências')}.`,
    naoAchou: (/** @type {string} */ palavra) => `${palavra}: nenhuma ocorrência.`,
    titulo: 'Você revelou o título!',
    limite: 'Acabaram os palpites. O artigo vai aparecer.',
    desistiu: 'Você desistiu. O artigo vai aparecer.',
  },
  credito: {
    durante: 'Trecho de um artigo da Wikipédia em português (CC BY-SA 4.0). Título, autores e link aparecem no fim.',
    ensaio: 'Texto inventado para o ensaio.',
    /** Atribuição completa (TP-13), em partes: o texto antes e depois de cada link fica nos componentes. */
    artigoDe: 'Trecho adaptado de',
    daWikipedia: 'da Wikipédia em português',
    revisaoDe: (/** @type {string} */ data) => `(revisão de ${dataLonga(data)})`,
    autores: 'escrito pelos autores listados no',
    historico: 'histórico do artigo',
    licenca: 'Licença',
    licencaNome: 'CC BY-SA 4.0',
    mudancas: 'Mudanças: trecho cortado, palavras tapadas, notas, marcas de manutenção e parênteses de pronúncia ou de variante removidos, e espaços ajustados.',
  },
  fim: {
    venceu: (/** @type {number} */ n) => `Você revelou o título em ${plural(n, 'palpite', 'palpites')}!`,
    perdeu: 'Não foi dessa vez.',
    perdeuDesistiu: 'Você desistiu. Este era o artigo.',
    perdeuLimite: 'Os 400 palpites acabaram. Este era o artigo.',
    naoRevelada: 'não revelada',
    ler: 'Ler o artigo na Wikipédia',
    abreEmNovaAba: 'abre em nova aba',
  },
  compartilhar: {
    venceu: (/** @type {number} */ n) => `Revelei o título em ${plural(n, 'palpite', 'palpites')}`,
    perdeu: 'Não revelei o título',
    texto: (/** @type {number} */ pct) => `Texto revelado: ${pct}%`,
  },
};

/**
 * Rótulo de cada faixa do gráfico da comunidade (TP-09): "até 10 palpites", "de 11 a 20", … e "Não revelou" na aberta.
 * @param {string} codigo
 * @param {{ tipo?: string, limites?: readonly number[] }} [comunidade]
 */
export function rotuloDaFatia(codigo, comunidade) {
  const limites = comunidade && Array.isArray(comunidade.limites) ? comunidade.limites : LIMITES;
  const i = Number(codigo);
  if (!Number.isInteger(i) || i < 0 || i > limites.length) return codigo;
  if (i === limites.length) return 'Não revelou';
  return i === 0 ? `até ${limites[0]} palpites` : `de ${limites[i - 1] + 1} a ${limites[i]}`;
}
