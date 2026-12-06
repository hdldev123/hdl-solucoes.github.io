// Limitador em memória do POST resultado (docs/jogos/diario/PLANO.md, seção 4.7 e D-17).
// Melhor esforço, por instância da função. Nada no Redis.

/** Melhor esforço, por instância da função (D-17). Janela em segundos. */
export const LIMITE_RESULTADO = Object.freeze({
  porSessao: { janela: 600, max: 20 }, // 8 jogos + reenvios
  porIp: { janela: 600, max: 600 }, // CGNAT: 30 vezes o de uma pessoa
});

/** GET comunidade: só por IP (a rota não lê sessão). A CDN já absorve quase tudo; isto segura quem foge dela. */
export const LIMITE_COMUNIDADE = Object.freeze({
  porIp: { janela: 60, max: 120 },
});

/** Teto de entradas na memória; passou disso, a poda tira as de vencimento mais próximo. */
const MAX_ENTRADAS = 5000;

/**
 * Janela fixa por regra e identificador. `verificar` confere todas as regras antes de contar: se uma estoura,
 * nenhuma conta.
 * @param {Record<string, { janela: number, max: number }>} regras
 * @param {() => number} [agora] relógio em ms
 */
export function criarLimitadorEmMemoria(regras, agora = Date.now) {
  /** @type {Map<string, { fim: number, n: number }>} */
  const entradas = new Map();
  let ultimaPoda = 0;

  /** Remove as vencidas (e, acima do teto, as que vencem primeiro). @param {number} t */
  function podar(t) {
    for (const [k, e] of entradas) if (e.fim <= t) entradas.delete(k);
    if (entradas.size > MAX_ENTRADAS) {
      const ordenadas = [...entradas].sort((a, b) => a[1].fim - b[1].fim);
      for (const [k] of ordenadas.slice(0, entradas.size - MAX_ENTRADAS)) entradas.delete(k);
    }
    ultimaPoda = t;
  }

  return {
    /**
     * @param {Record<string, string | null | undefined>} ids regra → identificador (sem id, a regra não vale)
     * @returns {{ ok: true } | { ok: false, retryAfter: number }}
     */
    verificar(ids) {
      const t = agora();
      if (t - ultimaPoda >= 1000 && (entradas.size > MAX_ENTRADAS / 2 || t - ultimaPoda >= 60_000)) podar(t);
      const usadas = [];
      let espera = 0;
      for (const [nome, regra] of Object.entries(regras)) {
        const id = ids[nome];
        if (!id) continue;
        const chave = `${nome}:${id}`;
        const atual = entradas.get(chave);
        const viva = atual && atual.fim > t ? atual : null;
        if (viva && viva.n >= regra.max) espera = Math.max(espera, Math.ceil((viva.fim - t) / 1000));
        usadas.push({ chave, viva, regra });
      }
      if (espera > 0) return { ok: false, retryAfter: espera };
      for (const { chave, viva, regra } of usadas) {
        if (viva) viva.n += 1;
        else entradas.set(chave, { fim: t + regra.janela * 1000, n: 1 });
      }
      return { ok: true };
    },
    /** Entradas guardadas agora (para teste). */
    tamanho: () => entradas.size,
  };
}
