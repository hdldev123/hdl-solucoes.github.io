// @ts-check
// Palavras que nunca entram no vocabulário nem na lista de mais próximas (docs/jogos/termometro/PLANO.md, seção 2.5).
// Usa a moderação do site e uma lista própria (`EXTRAS`), que a curadoria pode ampliar.
import { contemPalavrao } from '../../../api/_lib/moderacao.js';

/**
 * Palavras a bloquear além da moderação do site (forma exata, minúscula). O jogo é para o público amplo, inclusive
 * famílias, e a tela de fim mostra as 100 mais próximas do dia: aqui entram termos sexuais explícitos, partes íntimas,
 * vulgaridades e termos de preconceito que a moderação do site não cobre. Nunca entra palavra da fila.
 */
export const EXTRAS = Object.freeze(/** @type {string[]} */ ([
  // sexuais, partes íntimas e vulgares
  'bordel', 'bunda', 'ereção', 'erotismo', 'erótico', 'esperma', 'estuprar', 'estupro', 'genital', 'incesto', 'masturbação',
  'orgasmo', 'orgia', 'pedofilia', 'pedófilo', 'pervertido', 'playboy', 'pornografia', 'pornográfico', 'pornô', 'prostituição',
  'prostituto', 'pênis', 'sacanagem', 'sexy', 'sêmen', 'tesão', 'testículo', 'transa', 'transar', 'vagina', 'ânus',
  // preconceito
  'bicha', 'bugre', 'mulato', 'negão', 'retardado',
]));
const EXTRAS_SET = new Set(EXTRAS);

/** @param {string} palavra */
export function estaBloqueada(palavra) {
  return EXTRAS_SET.has(palavra) || contemPalavrao(palavra).bloqueado;
}
