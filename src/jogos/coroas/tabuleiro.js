// @ts-check
// Estado do tabuleiro no aparelho (docs/jogos/coroas/PLANO.md, seção 7): marcas, ciclo do toque, arrasto e desfazer.
// Puro e sem relógio. As marcas são um texto de n² caracteres, em ordem de leitura: `.` vazio, `x` marca e `c` coroa.
// Não vai ao servidor: só `{ coroas, ms }` vai (CR-06).
import { TEMPO_MAXIMO_MS, conflitos } from './regras.js';

/** Quantas jogadas o "Desfazer" guarda. */
export const MAX_DESFAZER = 200;

/** @param {number} n */
export const marcasVazias = (n) => '.'.repeat(n * n);

/** Texto de marcas válido para o tamanho n. @param {unknown} marcas @param {number} n */
export function marcasValidas(marcas, n) {
  return typeof marcas === 'string' && marcas.length === n * n && /^[.xc]+$/.test(marcas);
}

/** Ciclo do toque (CR-10): vazio → X → coroa → vazio. @param {string} marca */
export function proximaMarca(marca) {
  return marca === '.' ? 'x' : marca === 'x' ? 'c' : '.';
}

/** @param {string} marcas @param {number} i @param {string} valor */
export function definirMarca(marcas, i, valor) {
  if (i < 0 || i >= marcas.length || marcas[i] === valor) return marcas;
  return marcas.slice(0, i) + valor + marcas.slice(i + 1);
}

/** Toque: roda o ciclo da casa. @param {string} marcas @param {number} i */
export function alternar(marcas, i) {
  return definirMarca(marcas, i, proximaMarca(marcas[i]));
}

/** Arrasto: põe X nas casas vazias do caminho; não mexe em X nem em coroa. @param {string} marcas @param {readonly number[]} caminho */
export function marcarXNoCaminho(marcas, caminho) {
  let r = marcas;
  for (const i of caminho) if (r[i] === '.') r = definirMarca(r, i, 'x');
  return r;
}

/**
 * Casas entre duas casas do tabuleiro (linha reta de Bresenham), inclusive as duas pontas, para o arrasto rápido
 * não pular casas.
 * @param {number} n @param {number} de @param {number} ate @returns {number[]}
 */
export function caminhoEntre(n, de, ate) {
  let r = Math.floor(de / n);
  let c = de % n;
  const r2 = Math.floor(ate / n);
  const c2 = ate % n;
  const dr = Math.abs(r2 - r);
  const dc = Math.abs(c2 - c);
  const sr = r < r2 ? 1 : -1;
  const sc = c < c2 ? 1 : -1;
  let erro = dc - dr;
  /** @type {number[]} */
  const casas = [r * n + c];
  while (r !== r2 || c !== c2) {
    const dobro = 2 * erro;
    if (dobro > -dr) { erro -= dr; c += sc; }
    if (dobro < dc) { erro += dc; r += sr; }
    casas.push(r * n + c);
  }
  return casas;
}

/** Guarda o estado de antes de uma mudança. @param {readonly string[]} historico @param {string} marcas */
export function empilhar(historico, marcas) {
  if (historico[historico.length - 1] === marcas) return [...historico];
  return [...historico, marcas].slice(-MAX_DESFAZER);
}

/**
 * Volta uma jogada. Sem histórico, nada muda.
 * @param {readonly string[]} historico @param {string} marcas
 * @returns {{ marcas: string, historico: string[] }}
 */
export function desfazer(historico, marcas) {
  if (historico.length === 0) return { marcas, historico: [] };
  return { marcas: historico[historico.length - 1], historico: historico.slice(0, -1) };
}

/** @param {string} marcas */
export const contarCoroas = (marcas) => [...marcas].filter((m) => m === 'c').length;

/**
 * Se o tabuleiro está resolvido, a coluna da coroa em cada linha; senão, null. Com n coroas e nenhum conflito
 * há exatamente uma por linha, coluna e região (princípio da casa dos pombos).
 * @param {import('./regras.js').ConteudoCoroas} conteudo @param {string} marcas
 * @returns {number[] | null}
 */
export function posicaoResolvida(conteudo, marcas) {
  const { n } = conteudo;
  if (contarCoroas(marcas) !== n) return null;
  if (conflitos(conteudo, marcas).motivos.length > 0) return null;
  return Array.from({ length: n }, (_, r) => [...marcas.slice(r * n, r * n + n)].indexOf('c'));
}

/**
 * Bordas grossas entre regiões (CR-14): para cada casa, se a região muda em cima, à esquerda, embaixo e à direita
 * (o limite do tabuleiro também conta como mudança).
 * @param {import('./regras.js').ConteudoCoroas} conteudo @param {number} i
 * @returns {{ cima: boolean, baixo: boolean, esquerda: boolean, direita: boolean }}
 */
export function bordasDaCasa(conteudo, i) {
  const { n, regioes } = conteudo;
  const r = Math.floor(i / n);
  const c = i % n;
  const g = regioes[i];
  return {
    cima: r === 0 || regioes[i - n] !== g,
    baixo: r === n - 1 || regioes[i + n] !== g,
    esquerda: c === 0 || regioes[i - 1] !== g,
    direita: c === n - 1 || regioes[i + 1] !== g,
  };
}

/**
 * Lê o que ficou salvo no aparelho (CR-09): só vale se for do mesmo dia e do mesmo tamanho. Qualquer outra coisa
 * recomeça do zero. Quem recarrega a página volta pausado, com as marcas e o tempo de antes.
 * @param {unknown} bruto @param {string} dia @param {number} n
 * @returns {{ marcas: string, ms: number, comecou: boolean }}
 */
export function restaurarSalvo(bruto, dia, n) {
  const vazio = { marcas: marcasVazias(n), ms: 0, comecou: false };
  if (typeof bruto !== 'object' || bruto === null) return vazio;
  const s = /** @type {{ dia?: unknown, marcas?: unknown, ms?: unknown, comecou?: unknown }} */ (bruto);
  if (s.dia !== dia || !marcasValidas(s.marcas, n) || s.comecou !== true) return vazio;
  const ms = typeof s.ms === 'number' && Number.isFinite(s.ms) ? Math.min(TEMPO_MAXIMO_MS, Math.max(0, Math.floor(s.ms))) : 0;
  return { marcas: /** @type {string} */ (s.marcas), ms, comecou: true };
}

/** Marcas de um tabuleiro resolvido, só com as coroas. @param {number} n @param {readonly number[]} coroas coluna da coroa em cada linha */
export function marcasDaPosicao(n, coroas) {
  return Array.from({ length: n * n }, (_, i) => (coroas[Math.floor(i / n)] === i % n ? 'c' : '.')).join('');
}

/**
 * Controlador do ponteiro (CR-10). O ciclo do toque fica só no clique do botão (mouse, toque, teclado e leitor de
 * tela); os eventos de ponteiro só cuidam do arrasto. Se o arrasto mudou algo, o clique que o navegador gera depois
 * é ignorado. A marca zera no próximo `apertar` (ou na tecla, por `reiniciar`).
 * Puro: quem chama passa as marcas atuais e aplica o que for devolvido.
 * @param {number} n
 */
export function criarPonteiro(n) {
  /** @type {{ inicio: number, ultimo: number, base: string, primeira: boolean } | null} */
  let arrasto = null;
  let arrastou = false;
  return {
    /** @param {number} i @param {string} marcas */
    apertar(i, marcas) {
      arrastou = false;
      arrasto = { inicio: i, ultimo: i, base: marcas, primeira: true };
    },
    /**
     * A casa `i` está sob o ponteiro. Devolve as marcas novas (com `guardar` para o desfazer) ou null se nada mudou.
     * @param {number} i @param {string} marcas @returns {{ marcas: string, guardar: boolean, base: string } | null}
     */
    mover(i, marcas) {
      const a = arrasto;
      if (!a || i < 0 || i === a.ultimo) return null;
      const caminho = caminhoEntre(n, a.ultimo, i);
      a.ultimo = i;
      // Só quem começa numa casa vazia arrasta.
      if (a.base[a.inicio] !== '.') return null;
      const novas = marcarXNoCaminho(marcas, caminho);
      if (novas === marcas) return null;
      const guardar = a.primeira;
      a.primeira = false;
      arrastou = true;
      return { marcas: novas, guardar, base: a.base };
    },
    soltar() { arrasto = null; },
    cancelar() { arrasto = null; },
    /** O clique do botão: devolve as marcas do ciclo, ou null se ele veio do fim de um arrasto. @param {number} i @param {string} marcas */
    clicar(i, marcas) {
      if (arrastou) {
        arrastou = false;
        return null;
      }
      return alternar(marcas, i);
    },
    reiniciar() { arrastou = false; },
  };
}
