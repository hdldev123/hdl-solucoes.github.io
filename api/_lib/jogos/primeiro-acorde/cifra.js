// @ts-check
// Cifra da fila do Primeiro Acorde (docs/jogos/primeiro-acorde/PLANO.md, seção 4.4.4): AES-256-GCM com node:crypto.
// Invólucro da cifra comum dos jogos diários (api/_lib/jogos/diario/cifra.js) com o AAD do PA como padrão.
// O repositório é público; a fila só vai para ele cifrada. A chave fica em PRIMEIRO_ACORDE_CHAVE (Vercel).
import { chaveValida, cifrar as cifrarComum, decifrar as decifrarComum, gerarChave } from '../diario/cifra.js';

export { chaveValida, gerarChave };

/** Dados autenticados da fila. O `inicio` não entra, para o dev poder editá-lo à mão. */
export const AAD_FILA = 'primeiro-acorde:fila:v1';

/**
 * @param {string} texto
 * @param {string} chaveB64
 * @param {string} [aad]
 * @returns {import('../../../../src/jogos/primeiro-acorde/contrato.js').Cifra}
 */
export function cifrar(texto, chaveB64, aad = AAD_FILA) {
  return cifrarComum(texto, chaveB64, aad);
}

/**
 * Lança se a chave, o AAD ou os dados não conferem.
 * @param {import('../../../../src/jogos/primeiro-acorde/contrato.js').Cifra} cifra
 * @param {string} chaveB64
 * @param {string} [aad]
 * @returns {string}
 */
export function decifrar(cifra, chaveB64, aad = AAD_FILA) {
  return decifrarComum(cifra, chaveB64, aad);
}
