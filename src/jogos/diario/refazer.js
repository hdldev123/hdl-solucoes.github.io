// @ts-check
// Refaz a partida a partir do registro de jogadas, com as regras puras do jogo (docs/jogos/diario/PLANO.md, 4.4 e D-14).
// Roda igual no aparelho (retomar a partida salva) e no servidor (conferir o resultado antes de contar).
// Puro: sem rede, sem armazenamento, sem relógio. Vai para o navegador: nunca importe aqui nada de api/.

/**
 * Reproduz as jogadas, na ordem, sem exigir que a partida tenha terminado. Devolve null se alguma jogada é ilegível
 * ou recusada, se há jogada depois do fim ou mais jogadas que `regras.maxJogadas`. Regra que lança exceção com
 * jogada hostil também vira null.
 * @param {import('./contrato.js').RegrasJogoDiario} regras
 * @param {any} conteudo conteúdo do dia (o mesmo que o aparelho recebeu)
 * @param {unknown} jogadas
 * @returns {{ estado: object, fim: import('./contrato.js').FimDePartida | null } | null}
 */
export function reproduzirPartida(regras, conteudo, jogadas) {
  if (!Array.isArray(jogadas) || jogadas.length > regras.maxJogadas) return null;
  try {
    let estado = regras.estadoInicial(conteudo);
    /** @type {import('./contrato.js').FimDePartida | null} */
    let fim = null;
    for (const bruta of jogadas) {
      if (fim) return null;
      const jogada = regras.lerJogada(bruta, conteudo);
      if (!jogada) return null;
      const r = regras.aplicar(estado, jogada, conteudo);
      if (!r.ok) return null;
      estado = r.estado;
      fim = r.fim ?? null;
    }
    if (fim && (typeof fim.codigo !== 'string' || fim.codigo === '')) return null;
    return { estado, fim };
  } catch {
    return null;
  }
}

/**
 * Refaz a partida e devolve o fim, ou null se o registro é inválido: jogada ilegível ou recusada, partida sem fim,
 * jogada depois do fim ou mais jogadas que `regras.maxJogadas` (D-14).
 * @param {import('./contrato.js').RegrasJogoDiario} regras
 * @param {any} conteudo conteúdo do dia (o mesmo que o aparelho recebeu)
 * @param {unknown} jogadas
 * @returns {import('./contrato.js').FimDePartida | null}
 */
export function refazerPartida(regras, conteudo, jogadas) {
  return reproduzirPartida(regras, conteudo, jogadas)?.fim ?? null;
}
