// Segunda camada da lista de bloqueio (docs/jogos/colmeia/PLANO.md, seção 8): chaves (sem acento, minúsculas) que não entram
// no dicionário, além de `contemPalavrao` (api/_lib/moderacao.js) e do que os 2 revisores marcarem (curadoria.md).
// Ofensas, termos sexuais, preconceito e temas pesados (violência, crime, doença grave, drogas pesadas).
// Aqui fica a primeira rodada, escrita à mão. A revisão do dicionário inteiro pelos 2 revisores está em bloqueio-revisao.mjs,
// e as duas listas se juntam em BLOQUEIO.
// Mudar a lista muda o dicionário: depois da estreia, só na v2 (CM-07).
import { BLOQUEIO_REVISAO } from './bloqueio-revisao.mjs';

/** @type {ReadonlySet<string>} */
export const BLOQUEIO = new Set([
  ...BLOQUEIO_REVISAO,
  // vulgar, sexual e ofensivo
  'tesao', 'gostoso', 'rapariga', 'bicha', 'veado', 'pinto', 'mijar', 'sexo', 'sexual', 'orgasmo', 'gozar', 'bordel', 'travesti',
  'lesbica', 'mongol', 'anao', 'debil',
  // violência, crime e morte violenta
  'estupro', 'estuprar', 'violar', 'violacao', 'suicida', 'suicidar', 'chacina', 'incesto', 'enforcar', 'tortura', 'torturar',
  'nazismo', 'genocidio', 'pedofilo', 'cadaver', 'espancar', 'esfaquear', 'facada', 'sequestro', 'sequestrar', 'terrorista',
  'terror', 'tiroteio', 'assassino', 'assassinato', 'defunto',
  // drogas pesadas e doença grave
  'cocaina', 'heroina', 'maconha', 'drogado', 'viciado', 'cancer',
]);
