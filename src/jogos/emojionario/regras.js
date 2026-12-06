// @ts-check
// Regras puras do Emojionário (docs/jogos/emojionario/PLANO.md, seção 4). Valem no aparelho e no servidor:
// só ES2020, sem importar nada de api/. A jogada é o índice da opção na ordem do gerador (EM-02), nunca a posição na tela.

export const CATEGORIAS = Object.freeze(['filme', 'novela', 'serie', 'ditado', 'expressao']);

/** Rótulo de cada categoria na tela (EM-Q2). */
export const ROTULO_CATEGORIA = Object.freeze({
  filme: 'Filme',
  novela: 'Novela',
  serie: 'Série',
  ditado: 'Ditado popular',
  expressao: 'Expressão popular',
});

/** Quantos erros a partida aguenta: no 3º erro sobra uma opção só e a partida acaba. */
const MAX_ERROS = 3;

/** @type {import('../diario/contrato.js').RegrasJogoDiario} */
export const REGRAS = Object.freeze({
  versao: 1,
  maxJogadas: MAX_ERROS,
  estadoInicial: () => ({ descartadas: /** @type {number[]} */ ([]) }),
  /** @param {unknown} bruta */
  lerJogada(bruta) {
    if (typeof bruta !== 'object' || bruta === null || Array.isArray(bruta)) return null;
    const opcao = /** @type {{ opcao?: unknown }} */ (bruta).opcao;
    return typeof opcao === 'number' && Number.isInteger(opcao) && opcao >= 0 && opcao <= 3 ? { opcao } : null;
  },
  aplicar(estado, jogada, conteudo) {
    const { opcao } = /** @type {{ opcao: number }} */ (jogada);
    const descartadas = /** @type {number[]} */ (/** @type {{ descartadas: number[] }} */ (estado).descartadas);
    if (descartadas.includes(opcao)) return { ok: false, codigo: 'descartada' };
    if (opcao === conteudo.certa) {
      const n = descartadas.length + 1;
      return { ok: true, estado: { descartadas }, fim: { codigo: String(n), valor: n }, ultimaAcao: 'acertou' };
    }
    const novas = [...descartadas, opcao];
    if (novas.length >= MAX_ERROS) return { ok: true, estado: { descartadas: novas }, fim: { codigo: 'x' }, ultimaAcao: 'perdeu' };
    return { ok: true, estado: { descartadas: novas }, fim: null, ultimaAcao: novas.length === 1 ? 'pista:categoria' : 'pista:emojis' };
  },
});
