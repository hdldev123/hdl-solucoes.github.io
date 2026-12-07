// @ts-check
// Quem aparece no hub (docs/jogos/diario/PLANO.md, D-10). Puro: o ambiente e o dia chegam por parâmetro.

/** @typedef {'local' | 'previa' | 'producao'} Ambiente */

/**
 * Em produção, jogo diário só aparece a partir da estreia: a do próprio jogo (`inicio` do `meta.js`, D-08), se tiver,
 * ou a estreia conjunta. Na prévia e na máquina do dev aparece (se estiver
 * pronto), com o selo "Ensaio" enquanto a estreia não chega ou não tem data.
 * Jogos que não são diários (Disco de Ouro e Primeiro Acorde) aparecem sempre.
 * @param {{ diario: boolean, pronto: boolean, inicio?: string | null }} jogo
 * @param {{ ambiente: Ambiente, estreia: string | null, hoje: string }} contexto  `hoje` e `estreia` em AAAA-MM-DD
 * @returns {{ visivel: boolean, ensaio: boolean }}
 */
export function visibilidadeDoJogo(jogo, { ambiente, estreia, hoje }) {
  if (!jogo.diario) return { visivel: true, ensaio: false };
  if (!jogo.pronto) return { visivel: false, ensaio: false };
  const inicio = jogo.inicio ?? estreia;
  const estreou = inicio !== null && hoje >= inicio;
  if (ambiente === 'producao') return { visivel: estreou, ensaio: false };
  return { visivel: true, ensaio: !estreou };
}
