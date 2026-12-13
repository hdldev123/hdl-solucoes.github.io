// @ts-check
// Peças puras da tela de Colmeia (docs/jogos/colmeia/PLANO.md, seção 9): ordem das letras, palavra montada, teclado,
// progresso do nível e lista do fim. Sem React, sem armazenamento, sem relógio.
import { embaralharCom } from '../disco-de-ouro/embaralhar.js';
import { chaveDe } from './letras.js';
import { MAX_TAMANHO_PALAVRA, NIVEIS, indiceDoConteudo, pontosParaPercentual, resumoDaPartida } from './regras.js';
import { TEXTOS, formatarPontos } from './textos.js';

export { formatarPontos };

/** O que conta como vitória para a sequência (CM-Q3): todo fim, que sempre tem pelo menos 1 palavra. */
export const ehVitoria = () => true;

/**
 * As 6 letras de fora, na ordem alfabética do conteúdo (a ordem inicial da tela).
 * @param {{ letras: string, centro: string }} conteudo
 * @returns {string[]}
 */
export function letrasDeFora(conteudo) {
  return conteudo.letras.split('').filter((l) => l !== conteudo.centro);
}

/**
 * Nova ordem das letras de fora, sempre diferente da atual (só muda a tela, nunca o jogo).
 * @param {readonly string[]} fora @param {() => number} [aleatorio] número em [0, 1)
 * @returns {string[]}
 */
export function embaralharFora(fora, aleatorio = Math.random) {
  for (let tentativa = 0; tentativa < 8; tentativa++) {
    const nova = embaralharCom([...fora], aleatorio);
    if (nova.some((l, i) => l !== fora[i])) return nova;
  }
  return [...fora.slice(1), fora[0]];
}

/**
 * O que uma tecla física faz. Letra vira a letra sem acento (é = e, ç = c); o que não é letra do alfabeto é ignorado.
 * @param {string} tecla valor de `KeyboardEvent.key`
 * @returns {{ tipo: 'letra', letra: string } | { tipo: 'apagar' | 'enviar' | 'embaralhar' | 'ignorar' }}
 */
export function lerTecla(tecla) {
  if (tecla === 'Backspace') return { tipo: 'apagar' };
  if (tecla === 'Enter') return { tipo: 'enviar' };
  if (tecla === ' ' || tecla === 'Spacebar') return { tipo: 'embaralhar' };
  if ([...tecla].length === 1) {
    const chave = chaveDe(tecla);
    if (/^[a-z]$/.test(chave)) return { tipo: 'letra', letra: chave };
  }
  return { tipo: 'ignorar' };
}

/**
 * Acrescenta uma letra à palavra montada. Letra fora da colmeia é recusada, com o aviso `letra_fora`.
 * @param {string} texto @param {string} letra @param {{ letras: string }} conteudo
 * @returns {{ texto: string, aviso: 'letra_fora' | null }}
 */
export function acrescentarLetra(texto, letra, conteudo) {
  const chave = chaveDe(letra);
  if (chave.length !== 1 || !conteudo.letras.includes(chave)) return { texto, aviso: 'letra_fora' };
  if (texto.length >= MAX_TAMANHO_PALAVRA) return { texto, aviso: null };
  return { texto: texto + chave, aviso: null };
}

/** Tira a última letra. @param {string} texto */
export const apagarUltima = (texto) => texto.slice(0, -1);

/**
 * A palavra montada em letras, com a central marcada (a tela a destaca).
 * @param {string} texto @param {string} centro
 */
export function letrasDaPalavra(texto, centro) {
  return texto.split('').map((letra) => ({ letra, central: letra === centro }));
}

/**
 * Índices das palavras achadas em ordem alfabética (a lista do dia já vem na ordem da chave).
 * @param {{ achadas: number[] }} estado
 */
export function achadasEmOrdem(estado) {
  return [...estado.achadas].sort((a, b) => a - b);
}

/**
 * Barra de nível: nível atual, pontos, quanto falta para o próximo e a largura da barra (0 a 100).
 * @param {import('./regras.js').ConteudoColmeia} conteudo @param {import('./regras.js').EstadoColmeia} estado
 */
export function progressoDoNivel(conteudo, estado) {
  const r = resumoDaPartida(conteudo, estado);
  const proximo = r.nivel.proximo;
  return {
    nome: r.nivel.nome,
    indice: r.nivel.indice,
    pontos: r.pontos,
    percentual: r.percentual,
    largura: Math.min(100, r.percentual),
    textoPontos: formatarPontos(r.pontos),
    proximo: proximo ? proximo.nome : null,
    falta: proximo ? pontosParaPercentual(proximo.minimo, r.pontos, r.maximo) : 0,
    /** Posição de cada nível na barra, em %, sem o primeiro (que fica no começo). */
    marcas: NIVEIS.slice(1).map((n) => n.minimo),
  };
}

/** Texto "faltam 12 para Muito bom" (ou "Nível máximo"). @param {ReturnType<typeof progressoDoNivel>} p */
export function textoDaFalta(p) {
  return p.proximo ? TEXTOS.tabuleiro.falta(p.falta, p.proximo) : TEXTOS.tabuleiro.nivelMaximo;
}

/**
 * A lista do dia para o fim: cada palavra com o marcador de achada e de pangrama.
 * @param {import('./regras.js').ConteudoColmeia} conteudo @param {import('./regras.js').EstadoColmeia} estado
 * @returns {{ i: number, palavra: string, achou: boolean, pangrama: boolean }[]}
 */
export function listaDoFim(conteudo, estado) {
  const x = indiceDoConteudo(conteudo);
  if (!x) return [];
  const achadas = new Set(estado.achadas);
  return conteudo.palavras.map((palavra, i) => ({ i, palavra, achou: achadas.has(i), pangrama: x.pangramas[i] }));
}
