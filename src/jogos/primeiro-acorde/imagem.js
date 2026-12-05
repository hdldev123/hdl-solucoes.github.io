// @ts-check
// Imagem 9:16 (1080×1920) do resultado do Primeiro Acorde para stories, status e Facebook.
// Decisão do dev (2026-12-05): traz o link do jogo, sem logo nem frase comercial da HDL.
// NUNCA mostra título, artista, ano ou capa da música: todo mundo joga a mesma música no dia (spoiler).
// As funções de texto são puras (testáveis no Node); o desenho só toca em document/window dentro de gerarImagem.
import {
  LARGURA, MARGEM, TINTA, SUAVE, APAGADO, FONTE_TITULO, FONTE_TEXTO, TEMAS,
  comAlfa, sorteador, carregarFontes, criarCanvas, paraBlob, caminhoArredondado,
  desenharFundo, desenharPilula, textoAceso, desenharChamada,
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
 * Frase da comunidade em três partes (o destaque sai colorido). Null com poucas jogadas (< 10) ou sem dado.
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

// ---------- Desenho ----------

const VERMELHO = '#FF5A4F';
const VERMELHO_CLARO = '#FF8A80';
const BARRAS_POR_ETAPA = [5, 7, 9, 11];

/** @param {CanvasRenderingContext2D} ctx @param {string} espaco */
function espacarLetras(ctx, espaco) {
  if ('letterSpacing' in ctx) /** @type {any} */ (ctx).letterSpacing = espaco;
}

/** Mini onda sonora de barras arredondadas centrada em (cx, cy). */
function desenharOnda(/** @type {CanvasRenderingContext2D} */ ctx, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ barras, /** @type {number} */ semente, /** @type {string} */ cor) {
  const aleatorio = sorteador(semente);
  const larg = 8;
  const gap = 7;
  const total = barras * larg + (barras - 1) * gap;
  ctx.fillStyle = cor;
  for (let i = 0; i < barras; i++) {
    const alt = 26 + aleatorio() * 70;
    caminhoArredondado(ctx, cx - total / 2 + i * (larg + gap), cy - alt / 2, larg, alt, larg / 2);
    ctx.fill();
  }
}

/** Selo no canto do cartão: ✓, ✕ ou » desenhados com linhas. */
function desenharSelo(/** @type {CanvasRenderingContext2D} */ ctx, /** @type {'a' | 'e' | 'p'} */ marca, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {string} */ cor) {
  ctx.save();
  ctx.strokeStyle = cor;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (marca === 'a') {
    ctx.moveTo(cx - 11, cy + 1);
    ctx.lineTo(cx - 3, cy + 9);
    ctx.lineTo(cx + 12, cy - 9);
  } else if (marca === 'e') {
    ctx.moveTo(cx - 9, cy - 9);
    ctx.lineTo(cx + 9, cy + 9);
    ctx.moveTo(cx + 9, cy - 9);
    ctx.lineTo(cx - 9, cy + 9);
  } else {
    for (const dx of [-9, 3]) {
      ctx.moveTo(cx + dx, cy - 9);
      ctx.lineTo(cx + dx + 9, cy);
      ctx.lineTo(cx + dx, cy + 9);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Quatro cartões de etapa lado a lado. Ocupa de `topo` até topo+210 (cartão de 170 + rótulo).
 * @param {CanvasRenderingContext2D} ctx @param {import('../compartilhar/cartaz.js').Tema} tema
 * @param {readonly string[]} marcas @param {number} numero @param {number} topo
 */
function desenharEtapas(ctx, tema, marcas, numero, topo) {
  const espaco = 20;
  const largura = (LARGURA - MARGEM * 2 - espaco * 3) / 4;
  const altura = 170;
  ETAPAS.forEach((segundos, i) => {
    const m = marcas[i];
    const marca = m === 'a' || m === 'e' || m === 'p' ? m : null;
    const x = MARGEM + i * (largura + espaco);
    const cx = x + largura / 2;
    const cy = topo + altura / 2 + 10;
    ctx.save();
    if (marca === 'a') {
      const g = ctx.createLinearGradient(x, topo, x + largura, topo + altura);
      g.addColorStop(0, tema.destaque);
      g.addColorStop(1, tema.destaque2);
      ctx.shadowColor = comAlfa(tema.destaque, 0.7);
      ctx.shadowBlur = 44;
      caminhoArredondado(ctx, x, topo, largura, altura, 32);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.shadowBlur = 0;
      desenharOnda(ctx, cx, cy, BARRAS_POR_ETAPA[i], numero * 31 + i, tema.tintaDestaque);
      desenharSelo(ctx, 'a', x + largura - 34, topo + 34, tema.tintaDestaque);
    } else if (marca === 'e') {
      caminhoArredondado(ctx, x, topo, largura, altura, 32);
      ctx.fillStyle = comAlfa(VERMELHO, 0.22);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = VERMELHO_CLARO;
      ctx.stroke();
      desenharOnda(ctx, cx, cy, BARRAS_POR_ETAPA[i], numero * 31 + i, VERMELHO_CLARO);
      desenharSelo(ctx, 'e', x + largura - 34, topo + 34, VERMELHO_CLARO);
    } else if (marca === 'p') {
      caminhoArredondado(ctx, x, topo, largura, altura, 32);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
      desenharOnda(ctx, cx, cy, BARRAS_POR_ETAPA[i], numero * 31 + i, APAGADO);
      desenharSelo(ctx, 'p', x + largura - 34, topo + 34, APAGADO);
    } else {
      caminhoArredondado(ctx, x + 1.5, topo + 1.5, largura - 3, altura - 3, 32);
      ctx.setLineDash([12, 10]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.stroke();
      ctx.setLineDash([]);
      desenharOnda(ctx, cx, cy, BARRAS_POR_ETAPA[i], numero * 31 + i, 'rgba(255, 255, 255, 0.12)');
    }
    ctx.restore();

    ctx.save();
    ctx.font = `700 30px ${FONTE_TEXTO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = marca === 'a' ? TINTA : SUAVE;
    ctx.fillText(`${segundos} s`, cx, topo + altura + 40);
    ctx.restore();
  });
}

/**
 * Frase da comunidade centralizada, com o destaque colorido.
 * @param {CanvasRenderingContext2D} ctx @param {import('../compartilhar/cartaz.js').Tema} tema
 * @param {{ antes: string, destaque: string, depois: string }} frase @param {number} y linha de base
 */
function desenharFraseComunidade(ctx, tema, frase, y) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const partes = [
    { t: frase.antes, fonte: `600 38px ${FONTE_TEXTO}`, cor: TINTA },
    { t: frase.destaque, fonte: `800 38px ${FONTE_TEXTO}`, cor: tema.destaque },
    { t: frase.depois, fonte: `600 38px ${FONTE_TEXTO}`, cor: TINTA },
  ].filter((p) => p.t);
  const larguras = partes.map((p) => {
    ctx.font = p.fonte;
    return ctx.measureText(p.t).width;
  });
  let x = (LARGURA - larguras.reduce((a, b) => a + b, 0)) / 2;
  partes.forEach((p, i) => {
    ctx.font = p.fonte;
    ctx.fillStyle = p.cor;
    ctx.fillText(p.t, x, y);
    x += larguras[i];
  });
  ctx.restore();
}

/**
 * Ficha de vidro com rótulo e valor.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} largura
 * @param {string} rotulo @param {string} valor
 */
function desenharFicha(ctx, x, y, largura, rotulo, valor) {
  ctx.save();
  caminhoArredondado(ctx, x, y, largura, 72, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.stroke();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = `700 24px ${FONTE_TEXTO}`;
  espacarLetras(ctx, '3px');
  ctx.fillStyle = SUAVE;
  ctx.fillText(rotulo, x + 28, y + 45);
  espacarLetras(ctx, '0px');
  ctx.font = `800 44px ${FONTE_TITULO}`;
  ctx.fillStyle = TINTA;
  ctx.textAlign = 'right';
  ctx.fillText(valor, x + largura - 28, y + 52);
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
  const tema = TEMAS.primeiroAcorde;
  const acertou = resultado !== 'x';
  const marcas = Array.from(historico);
  const { canvas, ctx } = criarCanvas();

  desenharFundo(ctx, tema, { semente: numero });
  desenharPilula(ctx, tema, `Primeiro Acorde · #${numero}`, LARGURA / 2, 260, { alinhar: 'centro' });

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Eyebrow.
  ctx.font = `700 40px ${FONTE_TEXTO}`;
  espacarLetras(ctx, '6px');
  ctx.fillStyle = comAlfa('#F5F7FB', 0.85);
  // O espaçamento final deslocaria o texto: compensa meio espaço para centralizar.
  ctx.fillText(fraseDestaque(resultado), LARGURA / 2 + 3, 470);
  espacarLetras(ctx, '0px');

  // Herói.
  if (acertou) {
    ctx.font = `800 400px ${FONTE_TITULO}`;
    textoAceso(ctx, tema, `${resultado}s`, LARGURA / 2, 860, { brilho: 80 });
  } else {
    ctx.font = `800 150px ${FONTE_TITULO}`;
    const cores = ['#FFFFFF', '#FF8A80', '#8B5CF6'];
    textoAceso(ctx, tema, 'Não foi', LARGURA / 2, 700, { brilho: 60, cores });
    textoAceso(ctx, tema, 'dessa vez.', LARGURA / 2, 850, { brilho: 60, cores });
  }

  // Apoio.
  ctx.font = `600 40px ${FONTE_TEXTO}`;
  ctx.fillStyle = SUAVE;
  ctx.fillText(fraseApoio(resultado), LARGURA / 2, 940);
  ctx.restore();

  desenharEtapas(ctx, tema, marcas, numero, 1000);

  const frase = fraseComunidade(comunidade, resultado);
  if (frase) desenharFraseComunidade(ctx, tema, frase, 1290);

  const atual = sequencia?.atual ?? 0;
  const melhor = sequencia?.melhor ?? 0;
  if (atual > 0 || melhor > 0) {
    const topoFichas = frase ? 1318 : 1290;
    const espaco = 20;
    const largura = (LARGURA - MARGEM * 2 - espaco) / 2;
    const dias = (/** @type {number} */ n) => `${n} ${n === 1 ? 'dia' : 'dias'}`;
    desenharFicha(ctx, MARGEM, topoFichas, largura, 'SEQUÊNCIA', dias(atual));
    desenharFicha(ctx, MARGEM + largura + espaco, topoFichas, largura, 'MELHOR', dias(melhor));
  }

  desenharChamada(ctx, tema, {
    pergunta: acertou ? 'Você acerta mais rápido?' : 'Você acertaria?',
    endereco: enderecoCurto(ROTAS.jogo),
    credito: 'Prévias: Deezer',
  });

  return paraBlob(canvas);
}
