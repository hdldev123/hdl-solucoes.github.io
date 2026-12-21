// @ts-check
// Imagem 9:16 do resultado da Tarja Preta: papel de dossiê, número de palpites enorme, um "documento" com tarjas pretas
// (linhas inventadas, sem texto) e o carimbo REVELADO. Sem spoiler: nenhuma palavra do título nem do artigo.
import { LARGURA, MARGEM, FONTE_TITULO, sorteador, caminhoArredondado, espacarLetras } from '../compartilhar/cartaz.js';
import { TEMAS_DIARIOS, comunidadeDaImagem, desenharApoio, desenharEyebrow, desenharNoFundo, montarImagemDiaria, plural } from '../compartilhar/cartaz-diario.js';
import { VALOR_NAO_REVELOU, resumoDaPartida } from './regras.js';

const TEMA = TEMAS_DIARIOS.tarjaPreta;

/**
 * @typedef {{
 *   numero: number, palpites: number, dicas: number, venceu: boolean, porcento: number,
 *   sequencia?: import('../compartilhar/cartaz-diario.js').SequenciaImagem,
 *   comunidade?: import('../compartilhar/cartaz-diario.js').ComunidadeImagem,
 * }} DadosImagemTarjaPreta
 */

/** @param {DadosImagemTarjaPreta} d */
export function frasesDaImagem({ palpites, dicas, venceu, porcento }) {
  const comDicas = dicas > 0 ? `Com ${plural(dicas, 'dica', 'dicas')}` : 'Sem dicas';
  return venceu
    ? { eyebrow: 'Revelei o título em', apoio: `${comDicas} · ${porcento}% do texto à mostra`, carimbo: 'REVELADO', pergunta: 'Você revela o título?' }
    : { eyebrow: `Tentei ${plural(palpites, 'palpite', 'palpites')}`, apoio: `${comDicas} · ${porcento}% do texto à mostra`, carimbo: 'SIGILOSO', pergunta: 'Você revelaria o título?' };
}

/** @param {DadosImagemTarjaPreta} d */
export function textoAlternativo({ numero, palpites, dicas, venceu }) {
  const situacao = venceu ? `revelei o título em ${plural(palpites, 'palpite', 'palpites')}` : 'não revelei o título';
  return `Imagem da Tarja Preta #${numero}: ${situacao}${dicas > 0 ? `, com ${plural(dicas, 'dica', 'dicas')}` : ''}.`;
}

/**
 * "Documento": linhas cinza de texto inventado com trechos cobertos por tarjas pretas.
 * @param {CanvasRenderingContext2D} ctx @param {number} topo @param {number} base @param {number} semente
 */
function desenharDocumento(ctx, topo, base, semente) {
  const aleatorio = sorteador(semente * 131 + 7);
  const passo = 46;
  const largura = LARGURA - MARGEM * 2;
  ctx.save();
  for (let y = topo; y + 30 <= base; y += passo) {
    let x = MARGEM;
    const fim = MARGEM + (y + passo * 2 > base ? largura * 0.55 : largura);
    while (x < fim - 40) {
      const tarja = aleatorio() < 0.34;
      const l = Math.min(fim - x, 50 + aleatorio() * (tarja ? 260 : 170));
      if (tarja) {
        ctx.fillStyle = TEMA.tinta;
        ctx.fillRect(x, y, l, 34);
      } else {
        ctx.fillStyle = 'rgba(17, 17, 17, 0.16)';
        caminhoArredondado(ctx, x, y + 11, l, 12, 6);
        ctx.fill();
      }
      x += l + 16;
    }
  }
  ctx.restore();
}

/**
 * Carimbo de borda dupla, girado.
 * @param {CanvasRenderingContext2D} ctx @param {string} texto @param {number} cx @param {number} cy
 */
function desenharCarimbo(ctx, texto, cx, cy) {
  desenharNoFundo(ctx, cx, cy, -9, (c) => {
    c.font = `800 92px ${FONTE_TITULO}`;
    espacarLetras(c, 8);
    const l = c.measureText(texto).width + 80;
    const a = 150;
    c.fillStyle = TEMA.papel;
    caminhoArredondado(c, -l / 2, -a / 2, l, a, 12);
    c.fill();
    c.lineWidth = 9;
    c.strokeStyle = TEMA.alerta;
    c.stroke();
    caminhoArredondado(c, -l / 2 + 16, -a / 2 + 16, l - 32, a - 32, 6);
    c.lineWidth = 4;
    c.stroke();
    c.fillStyle = TEMA.alerta;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(texto, 4, 6);
  });
}

/** @param {DadosImagemTarjaPreta} d @returns {Promise<Blob>} */
export function gerarImagem(d) {
  const f = frasesDaImagem(d);
  return montarImagemDiaria({
    tema: TEMA, slug: 'tarja-preta', titulo: 'Tarja Preta', numero: d.numero, pergunta: f.pergunta,
    comunidade: d.comunidade, sequencia: d.sequencia,
    desenhar: (ctx) => {
      desenharEyebrow(ctx, f.eyebrow, d.venceu ? TEMA.tinta : TEMA.alerta);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      if (d.venceu) {
        // Número enorme e a palavra "palpites" ao lado, na mesma linha de base.
        // Encolhe o número até ele e a palavra caberem juntos na largura útil (100 a 400 palpites são comuns).
        const numero = String(d.palpites);
        const palavra = d.palpites === 1 ? 'palpite' : 'palpites';
        ctx.font = `800 96px ${FONTE_TITULO}`;
        espacarLetras(ctx, -3);
        const larguraPalavra = ctx.measureText(palavra).width;
        let tam = 420;
        for (; tam > 200; tam -= 10) {
          ctx.font = `800 ${tam}px ${FONTE_TITULO}`;
          espacarLetras(ctx, -Math.round(tam * 0.05));
          if (ctx.measureText(numero).width + 24 + larguraPalavra <= LARGURA - MARGEM * 2 + 18) break;
        }
        ctx.font = `800 ${tam}px ${FONTE_TITULO}`;
        espacarLetras(ctx, -Math.round(tam * 0.05));
        const x0 = MARGEM - 18;
        ctx.fillStyle = TEMA.tinta;
        ctx.fillText(numero, x0, 770);
        const l = ctx.measureText(numero).width;
        ctx.font = `800 96px ${FONTE_TITULO}`;
        espacarLetras(ctx, -3);
        ctx.fillText(palavra, x0 + l + 24, 770);
      } else {
        ctx.font = `800 176px ${FONTE_TITULO}`;
        espacarLetras(ctx, -6);
        ctx.fillStyle = TEMA.tinta;
        ctx.fillText('Ficou', MARGEM - 6, 600);
        ctx.fillText('na tarja.', MARGEM - 6, 770);
      }
      ctx.restore();
      desenharApoio(ctx, f.apoio, TEMA.suave, 842, 36);
      desenharDocumento(ctx, 900, 1232, d.numero);
      desenharCarimbo(ctx, f.carimbo, 640, 1070);
    },
  });
}

/**
 * Dados da imagem a partir da partida: contagens e porcentagem revelada, nunca uma palavra.
 * Quem venceu mostra o valor do fim (os palpites com o custo das dicas, como no texto de compartilhar).
 * @param {{ numero: number, conteudo: any, jogadas: unknown[], fim: import('../diario/contrato.js').FimDePartida }} ctx @param {import('../compartilhar/cartaz-diario.js').ExtrasDaImagem} extras
 * @returns {DadosImagemTarjaPreta}
 */
export function dadosDaImagem({ numero, conteudo, jogadas, fim }, extras) {
  const palpites = jogadas.filter((j) => typeof j === 'string');
  const dicas = jogadas.filter((j) => typeof j === 'object' && j !== null && /** @type {{ dica?: unknown }} */ (j).dica === true).length;
  const venceu = typeof fim.valor === 'number' && fim.valor !== VALOR_NAO_REVELOU;
  return {
    numero,
    palpites: venceu ? /** @type {number} */ (fim.valor) : palpites.length,
    dicas,
    venceu,
    porcento: resumoDaPartida(conteudo, palpites).textoPorcento,
    sequencia: extras.sequencia,
    comunidade: comunidadeDaImagem(extras.comunidade, extras.percentil, { percentil: 'usaram mais palpites' }),
  };
}

/**
 * Gerador e texto alternativo para a casca (prop `imagemCompartilhar`).
 * @param {Parameters<typeof dadosDaImagem>[0]} ctx @param {import('../compartilhar/cartaz-diario.js').ExtrasDaImagem} extras
 */
export function imagemDoResultado(ctx, extras) {
  const d = dadosDaImagem(ctx, extras);
  return d ? { gerar: () => gerarImagem(d), alt: textoAlternativo(d) } : null;
}
