// @ts-check
// Imagem 9:16 (1080×1920) do resultado do Primeiro Acorde para stories, status e Facebook.
// Decisão do dev (2026-12-05): traz o link do jogo, sem logo nem frase comercial da HDL.
// NUNCA mostra título, artista, ano ou capa da música: todo mundo joga a mesma música no dia (spoiler).
// As funções de texto são puras (testáveis no Node); o desenho só toca em document/window dentro de gerarImagem.
import {
  LARGURA, MARGEM, FONTE_TITULO, FONTE_TEXTO, TEMAS,
  sorteador, carregarFontes, criarCanvas, paraBlob, caminhoArredondado, espacarLetras,
  desenharFundo, desenharGrao, desenharVinil, desenharCabecalho, desenharChamada,
} from '../compartilhar/cartaz.js';
import { enderecoCurto } from '../compartilhar/textos.js';
import { ETAPAS, ROTAS } from './contrato.js';

/** @typedef {import('./contrato.js').Resultado} Resultado */
/** @typedef {import('./contrato.js').Comunidade} Comunidade */

const PLURAL_SEGUNDOS = (/** @type {number} */ n) => (n === 1 ? '1 segundo' : `${n} segundos`);

/** Eyebrow em caixa alta acima do herói. @param {Resultado} resultado */
export function fraseDestaque(resultado) {
  return resultado === 'x' ? 'A MÚSICA DE HOJE ME VENCEU' : 'ACERTEI A MÚSICA EM';
}

/** Frase de apoio abaixo do herói. @param {Resultado} resultado */
export function fraseApoio(resultado) {
  switch (resultado) {
    case '1': return 'Só 1 segundo de música bastou.';
    case '2': return 'Só 2 segundos de música bastaram.';
    case '4': return '4 segundos de música bastaram.';
    case '8': return 'Na última chance: 8 segundos.';
    default: return 'Nem 8 segundos de música bastaram.';
  }
}

/** Inteiro sem casa ("12%"), senão uma casa com vírgula ("12,5%"). @param {number} n */
function formatarPercentual(n) {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? `${r}%` : `${r.toFixed(1).replace('.', ',')}%`;
}

/**
 * Frase da comunidade em três partes (o destaque sai em evidência). Null com poucas jogadas (< 10) ou sem dado.
 * @param {Comunidade | null | undefined} comunidade @param {Resultado} resultado
 * @returns {{ antes: string, destaque: string, depois: string } | null}
 */
export function fraseComunidade(comunidade, resultado) {
  if (!comunidade || !(comunidade.total >= 10)) return null;
  const resultados = comunidade.resultados;
  if (resultado === 'x') {
    const soma = Math.round((['1', '2', '4', '8'].reduce((s, r) => s + (resultados?.[/** @type {Resultado} */ (r)]?.percentual ?? 0), 0)) * 10) / 10;
    if (!(soma > 0)) return null;
    return { antes: '', destaque: formatarPercentual(soma), depois: ' acertaram hoje' };
  }
  const p = resultados?.[resultado]?.percentual;
  if (typeof p !== 'number' || !Number.isFinite(p)) return null;
  const depois = ` acertaram em ${resultado} s hoje`;
  return { antes: p <= 50 ? 'Só ' : '', destaque: formatarPercentual(p), depois };
}

/**
 * Texto alternativo da prévia.
 * @param {{ numero: number, resultado: Resultado, historico?: string | readonly string[], sequencia?: { atual: number } | null }} dados
 */
export function textoAlternativo({ numero, resultado, sequencia }) {
  const situacao = resultado === 'x' ? 'não acertei' : `acertei em ${PLURAL_SEGUNDOS(Number(resultado))}`;
  const atual = sequencia?.atual ?? 0;
  const dias = atual > 0 ? ` Sequência de ${atual} ${atual === 1 ? 'dia' : 'dias'}.` : '';
  return `Imagem do Primeiro Acorde #${numero}: ${situacao}.${dias}`;
}

// ---------- Desenho (cartaz: cor chapada, bordas nítidas, sem brilho nem desfoque) ----------

const TEMA = TEMAS.primeiroAcorde;

// Grade vertical (linhas de base e topos, em px).
const Y = Object.freeze({
  eyebrow: 420,
  heroi: 930,
  apoio: 1004,
  trilha: 1052,
  alturaTrilha: 128,
  rotulos: 1224,
  numeros: 1262,
});

/**
 * Símbolo desenhado com linhas: ✓ (acertou), ✕ (errou) ou » (pulou).
 * @param {CanvasRenderingContext2D} ctx @param {'a' | 'e' | 'p'} marca @param {number} x esquerda @param {number} cy @param {string} cor
 */
function desenharSimbolo(ctx, marca, x, cy, cor) {
  ctx.save();
  ctx.strokeStyle = cor;
  ctx.lineWidth = 5;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  if (marca === 'a') {
    ctx.moveTo(x, cy);
    ctx.lineTo(x + 7, cy + 7);
    ctx.lineTo(x + 20, cy - 8);
  } else if (marca === 'e') {
    ctx.moveTo(x + 2, cy - 8);
    ctx.lineTo(x + 18, cy + 8);
    ctx.moveTo(x + 18, cy - 8);
    ctx.lineTo(x + 2, cy + 8);
  } else {
    for (const dx of [0, 10]) {
      ctx.moveTo(x + dx, cy - 8);
      ctx.lineTo(x + dx + 8, cy);
      ctx.lineTo(x + dx, cy + 8);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Trilha das etapas: 4 blocos com largura proporcional ao trecho (1, 2, 4 e 8 s), cheios de uma onda
 * sonora de barras retas. A cor diz o que aconteceu em cada etapa.
 * @param {CanvasRenderingContext2D} ctx @param {readonly string[]} marcas @param {number} numero
 */
function desenharTrilha(ctx, marcas, numero) {
  const espaco = 12;
  const total = ETAPAS.reduce((s, e) => s + e, 0);
  const unidade = (LARGURA - MARGEM * 2 - espaco * (ETAPAS.length - 1)) / total;
  const topo = Y.trilha;
  const alt = Y.alturaTrilha;
  const cores = {
    a: { fundo: TEMA.destaque, barra: TEMA.sobreDestaque },
    e: { fundo: TEMA.alerta, barra: TEMA.papel },
    p: { fundo: 'rgba(242, 238, 228, 0.14)', barra: TEMA.suave },
  };
  let x = MARGEM;
  ETAPAS.forEach((segundos, i) => {
    const m = marcas[i];
    const marca = m === 'a' || m === 'e' || m === 'p' ? m : null;
    const larg = segundos * unidade;
    ctx.save();
    caminhoArredondado(ctx, x, topo, larg, alt, 6);
    if (marca) {
      ctx.fillStyle = cores[marca].fundo;
      ctx.fill();
    } else {
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = TEMA.linha;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Onda sonora: barras retas centradas na altura do bloco.
    const aleatorio = sorteador(numero * 97 + i * 13);
    const lb = 6;
    const gb = 5;
    const n = Math.max(2, Math.floor((larg - 18) / (lb + gb)));
    const ocupado = n * lb + (n - 1) * gb;
    const x0 = x + (larg - ocupado) / 2;
    ctx.fillStyle = marca ? cores[marca].barra : TEMA.linha;
    for (let b = 0; b < n; b++) {
      const h = (0.22 + aleatorio() * 0.66) * (alt - 30);
      ctx.fillRect(Math.round(x0 + b * (lb + gb)), Math.round(topo + (alt - h) / 2), lb, Math.round(h));
    }
    ctx.restore();

    // Rótulo e símbolo embaixo do bloco.
    ctx.save();
    ctx.font = `700 28px ${FONTE_TEXTO}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = marca === 'a' ? TEMA.destaque : marca ? TEMA.tinta : TEMA.suave;
    const rotulo = `${segundos}s`;
    ctx.fillText(rotulo, x, Y.rotulos);
    if (marca) {
      const corSimbolo = marca === 'a' ? TEMA.destaque : marca === 'e' ? TEMA.alerta : TEMA.suave;
      desenharSimbolo(ctx, marca, x + ctx.measureText(rotulo).width + 8, Y.rotulos - 10, corSimbolo);
    }
    ctx.restore();
    x += larg + espaco;
  });
}

/**
 * Faixa de números (comunidade e sequência), em colunas separadas por filetes.
 * @param {CanvasRenderingContext2D} ctx @param {{ valor: string, rotulo: string, destaque?: boolean }[]} colunas
 */
function desenharNumeros(ctx, colunas) {
  if (colunas.length === 0) return;
  const topo = Y.numeros;
  const largura = LARGURA - MARGEM * 2;
  const larguraColuna = largura / colunas.length;
  ctx.save();
  ctx.fillStyle = TEMA.linha;
  ctx.fillRect(MARGEM, topo, largura, 2);
  colunas.forEach((c, i) => {
    const x = MARGEM + i * larguraColuna;
    const xTexto = i === 0 ? x : x + 28;
    if (i > 0) {
      ctx.fillStyle = TEMA.linha;
      ctx.fillRect(x, topo + 22, 2, 96);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = c.destaque ? TEMA.destaque : TEMA.tinta;
    ctx.font = `800 72px ${FONTE_TITULO}`;
    ctx.fillText(c.valor, xTexto, topo + 86);
    ctx.fillStyle = TEMA.suave;
    ctx.font = `600 24px ${FONTE_TEXTO}`;
    ctx.fillText(c.rotulo, xTexto, topo + 122);
  });
  ctx.restore();
}

/**
 * Gera o PNG 1080×1920 do resultado.
 * @param {{
 *   numero: number, resultado: Resultado, historico: string | readonly string[],
 *   sequencia?: { atual: number, melhor: number } | null, comunidade?: Comunidade | null
 * }} dados
 * @returns {Promise<Blob>}
 */
export async function gerarImagem({ numero, resultado, historico, sequencia, comunidade }) {
  await carregarFontes();
  const acertou = resultado !== 'x';
  const marcas = Array.from(historico);
  const { canvas, ctx } = criarCanvas();

  desenharFundo(ctx, TEMA);
  // Vinil grande atrás do herói, só no tom do papel: dá profundidade sem roubar a cena.
  desenharVinil(ctx, 1010, 690, 380, {
    corpo: TEMA.papel2,
    sulco: 'rgba(242, 238, 228, 0.045)',
    rotulo: '#242424',
    furo: TEMA.papel,
  });
  desenharCabecalho(ctx, TEMA, 'Primeiro Acorde', `Nº ${numero}`);

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.font = `700 34px ${FONTE_TEXTO}`;
  espacarLetras(ctx, 4);
  ctx.fillStyle = acertou ? TEMA.destaque : TEMA.alerta;
  ctx.fillText(fraseDestaque(resultado), MARGEM, Y.eyebrow);
  espacarLetras(ctx, 0);

  if (acertou) {
    // Número em off-white e "s" em verde, colados, o maior possível até 600 px.
    const numeroTexto = String(resultado);
    let tam = 600;
    for (; tam > 360; tam -= 10) {
      ctx.font = `800 ${tam}px ${FONTE_TITULO}`;
      if (ctx.measureText(`${numeroTexto}s`).width <= 780) break;
    }
    ctx.font = `800 ${tam}px ${FONTE_TITULO}`;
    espacarLetras(ctx, -Math.round(tam * 0.04));
    const x0 = MARGEM - Math.round(tam * 0.04);
    ctx.fillStyle = TEMA.tinta;
    ctx.fillText(numeroTexto, x0, Y.heroi);
    const larguraNumero = ctx.measureText(numeroTexto).width;
    ctx.fillStyle = TEMA.destaque;
    ctx.fillText('s', x0 + larguraNumero, Y.heroi);
    espacarLetras(ctx, 0);
  } else {
    ctx.font = `800 176px ${FONTE_TITULO}`;
    espacarLetras(ctx, -6);
    ctx.fillStyle = TEMA.tinta;
    ctx.fillText('Não foi', MARGEM - 6, Y.heroi - 330);
    ctx.fillText('dessa', MARGEM - 6, Y.heroi - 165);
    ctx.fillStyle = TEMA.alerta;
    ctx.fillText('vez.', MARGEM - 6, Y.heroi);
    espacarLetras(ctx, 0);
  }

  ctx.font = `600 40px ${FONTE_TEXTO}`;
  ctx.fillStyle = TEMA.suave;
  ctx.fillText(fraseApoio(resultado), MARGEM, Y.apoio);
  ctx.restore();

  desenharTrilha(ctx, marcas, numero);

  /** @type {{ valor: string, rotulo: string, destaque?: boolean }[]} */
  const colunas = [];
  const frase = fraseComunidade(comunidade, resultado);
  if (frase) colunas.push({ valor: frase.destaque, rotulo: frase.depois.trim(), destaque: true });
  const atual = sequencia?.atual ?? 0;
  const melhor = sequencia?.melhor ?? 0;
  if (atual > 0 || melhor > 0) {
    colunas.push({ valor: String(atual), rotulo: atual === 1 ? 'dia seguido' : 'dias seguidos' });
    colunas.push({ valor: String(melhor), rotulo: 'melhor sequência' });
  }
  desenharNumeros(ctx, colunas);

  desenharChamada(ctx, TEMA, {
    pergunta: acertou ? 'Você acerta mais rápido?' : 'Você acertaria?',
    endereco: enderecoCurto(ROTAS.jogo),
    credito: 'Prévias: Deezer',
  });
  desenharGrao(ctx, TEMA, numero);

  return paraBlob(canvas);
}
