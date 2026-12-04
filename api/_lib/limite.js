// Rate limit por janela fixa (INCR + EXPIRE).
// Chave: {prefixo}:rl:{acao}:{quem}:{janelaSeg}:{indiceDaJanela} (prefixo padrão: caderno; os jogos usam jogos).
// {quem} é o hash do IP no Caderno e no CMS; nos jogos, também s-{sid} (por sessão) e ip-{ipHash} (teto do IP).

export const LIMITES = {
  comentar: [
    { janela: 600, max: 3 },
    { janela: 86400, max: 20 },
  ],
  curtir: [{ janela: 60, max: 60 }],
  denunciar: [{ janela: 3600, max: 20 }],
  leitura: [{ janela: 60, max: 120 }],
};

export async function verificarLimite(redis, acao, quem, regras, agora = Date.now(), prefixo = 'caderno') {
  const seg = Math.floor(agora / 1000);
  for (const { janela, max } of regras) {
    const indice = Math.floor(seg / janela);
    const chave = `${prefixo}:rl:${acao}:${quem}:${janela}:${indice}`;
    const total = await redis.incr(chave);
    if (total === 1) await redis.expire(chave, janela + 5);
    if (total > max) {
      const retryAfter = Math.max(1, (indice + 1) * janela - seg);
      return { ok: false, retryAfter };
    }
  }
  return { ok: true };
}
