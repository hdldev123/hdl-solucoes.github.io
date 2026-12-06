// @ts-check
// Regras puras do Rumo Certo (docs/jogos/rumo-certo/PLANO.md, seção 4). Rodam iguais no aparelho e no servidor.
// A jogada é `{ codigo }` (código IBGE do município). Não importa a tabela de municípios: só `codigoPlausivel`, de geo.js.
// Vai para o navegador: nunca importe aqui nada de api/, fila, semente ou chave. Usa só ES2020.
import { codigoPlausivel } from './geo.js';

export const MAX_PALPITES = 6;

/** @type {import('../diario/contrato.js').RegrasJogoDiario} */
export const REGRAS = Object.freeze({
  versao: 1,
  maxJogadas: MAX_PALPITES,
  estadoInicial: () => ({ palpites: [] }),
  lerJogada: (bruta) => {
    try {
      if (typeof bruta !== 'object' || bruta === null || Array.isArray(bruta)) return null;
      const codigo = /** @type {{ codigo?: unknown }} */ (bruta).codigo;
      return codigoPlausivel(codigo) ? { codigo } : null;
    } catch {
      return null;
    }
  },
  aplicar: (estado, jogada, conteudo) => {
    const { codigo } = /** @type {{ codigo: number }} */ (jogada);
    const anteriores = /** @type {{ palpites: number[] }} */ (estado).palpites;
    if (anteriores.includes(codigo)) return { ok: false, codigo: 'repetido' };
    const palpites = [...anteriores, codigo];
    if (codigo === conteudo.resposta) return { ok: true, estado: { palpites }, fim: { codigo: String(palpites.length) }, ultimaAcao: 'acertou' };
    return { ok: true, estado: { palpites }, fim: palpites.length >= MAX_PALPITES ? { codigo: 'x' } : null, ultimaAcao: 'errou' };
  },
});
