// @ts-check
// Relógio do tempo de jogo (docs/jogos/coroas/PLANO.md, CR-09). Puro: o instante `agora` (ms) vem de fora, para os
// testes. O relógio anda só entre `iniciar` e `pausar`; quem chama pausa quando a página fica oculta.

/** @typedef {{ acumuladoMs: number, desde: number | null }} Relogio  `desde`: instante em que voltou a andar, ou null se parado */

/** Relógio parado, com o tempo já decorrido. @param {number} [acumuladoMs] @returns {Relogio} */
export function criarRelogio(acumuladoMs = 0) {
  return { acumuladoMs: Number.isFinite(acumuladoMs) && acumuladoMs > 0 ? Math.floor(acumuladoMs) : 0, desde: null };
}

/** @param {Relogio} r @param {number} agora @returns {Relogio} */
export function iniciar(r, agora) {
  return r.desde === null ? { acumuladoMs: r.acumuladoMs, desde: agora } : r;
}

/** @param {Relogio} r @param {number} agora @returns {Relogio} */
export function pausar(r, agora) {
  return r.desde === null ? r : { acumuladoMs: decorrido(r, agora), desde: null };
}

/** Tempo decorrido em ms; um relógio de parede que volta no tempo nunca dá valor negativo. @param {Relogio} r @param {number} agora */
export function decorrido(r, agora) {
  return r.acumuladoMs + (r.desde === null ? 0 : Math.max(0, agora - r.desde));
}

/** "2:14" ou, a partir de 1 hora, "1:02:14". @param {number} ms */
export function formatarTempo(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const dois = (/** @type {number} */ x) => String(x).padStart(2, '0');
  return h > 0 ? `${h}:${dois(m)}:${dois(s)}` : `${m}:${dois(s)}`;
}
