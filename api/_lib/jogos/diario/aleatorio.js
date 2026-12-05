// @ts-check
// Aleatório determinístico a partir da semente (docs/jogos/diario/PLANO.md, seção 4.8).
// Fluxo de bytes = SHA-256(semente || contador de 4 bytes); a mesma semente dá a mesma sequência em qualquer máquina.
// Sorteio sem viés (rejeição) e embaralhamento de Fisher-Yates.
import { createHash } from 'node:crypto';

const LIMITE_32 = 2 ** 32;

/**
 * @param {Buffer} semente
 * @returns {{ inteiro: (n: number) => number, embaralhar: <T>(lista: readonly T[]) => T[] }}
 */
export function criarAleatorio(semente) {
  if (!Buffer.isBuffer(semente) || semente.length < 16) throw new Error('Semente inválida: use pelo menos 16 bytes.');
  let contador = 0;
  /** @type {Buffer} */
  let bloco = Buffer.alloc(0);
  let pos = 0;

  const proximos4 = () => {
    if (pos + 4 > bloco.length) {
      const c = Buffer.alloc(4);
      c.writeUInt32BE(contador++, 0);
      bloco = createHash('sha256').update(semente).update(c).digest();
      pos = 0;
    }
    const v = bloco.readUInt32BE(pos);
    pos += 4;
    return v;
  };

  /** Inteiro de 0 a n-1, sem viés. @param {number} n */
  const inteiro = (n) => {
    if (!Number.isInteger(n) || n < 1 || n > LIMITE_32) throw new Error('n deve ser inteiro de 1 a 2^32.');
    const corte = LIMITE_32 - (LIMITE_32 % n);
    let v = proximos4();
    while (v >= corte) v = proximos4();
    return v % n;
  };

  /** Cópia embaralhada; a lista original não muda. @template T @param {readonly T[]} lista @returns {T[]} */
  const embaralhar = (lista) => {
    const copia = [...lista];
    for (let i = copia.length - 1; i > 0; i--) {
      const j = inteiro(i + 1);
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  };

  return { inteiro, embaralhar };
}
