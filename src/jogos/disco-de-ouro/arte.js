// @ts-check
// Arte própria para música sem capa (D4): um disco com cores derivadas do id. Usada na tela e no canvas 9:16.

/** Hash FNV-1a de 32 bits. @param {string} texto */
export function hash(texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Cores do rótulo do disco. @param {string} id */
export function coresDaArte(id) {
  const h = hash(id);
  const matiz = h % 360;
  return {
    rotulo: `hsl(${matiz} 72% 52%)`,
    rotuloEscuro: `hsl(${(matiz + 24) % 360} 64% 34%)`,
    vinil: '#111926',
    sulco: 'rgba(241, 243, 247, 0.10)',
  };
}
