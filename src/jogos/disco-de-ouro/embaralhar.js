// @ts-check
// Ordem das 10 cartas por aparelho e por ano (PLANO D10): mesma semente + mesmo ano = mesma ordem.

/** Gerador pseudoaleatório pequeno e determinístico. @param {number} semente */
export function mulberry32(semente) {
  let s = semente >>> 0;
  return function aleatorio() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Combina a semente do aparelho com o ano. @param {number} semente @param {number} ano */
export function misturar(semente, ano) {
  let h = (semente ^ Math.imul(ano, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Fisher–Yates com gerador dado.
 * @template T @param {T[]} lista @param {() => number} aleatorio @returns {T[]}
 */
export function embaralharCom(lista, aleatorio) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** @template T @param {T[]} lista @param {number} semente @param {number} ano */
export function embaralhar(lista, semente, ano) {
  return embaralharCom(lista, mulberry32(misturar(semente, ano)));
}

export function novaSemente(aleatorio = Math.random) {
  return Math.floor(aleatorio() * 4294967296) >>> 0;
}
