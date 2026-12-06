// Armazenamento em memória no formato do localStorage, para os testes.
export function armazenamentoFalso(inicial = {}) {
  const dados = new Map(Object.entries(inicial));
  return {
    getItem: (/** @type {string} */ k) => (dados.has(k) ? dados.get(k) : null),
    setItem: (/** @type {string} */ k, /** @type {string} */ v) => void dados.set(k, String(v)),
    removeItem: (/** @type {string} */ k) => void dados.delete(k),
    dados,
  };
}
