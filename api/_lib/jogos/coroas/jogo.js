// @ts-check
// Definição de Coroas no servidor (docs/jogos/coroas/PLANO.md, seção 5). Só monta o objeto: nada é executado aqui.
import { REGRAS, LIMITES_S } from '../../../../src/jogos/coroas/regras.js';
import { gerarV1 } from './gerador.js';

/** @type {import('../diario/definicao.js').DefinicaoJogoDiario} */
export default {
  slug: 'coroas',
  regras: REGRAS,
  // Mudança que altere a saída do gerador = versão nova, com `desde` num dia futuro (CR-02, docs/jogos/adr-008-coroas.md).
  conteudo: { tipo: 'gerado', versoes: [{ desde: null, gerar: gerarV1 }] },
  // A solução nunca vai ao aparelho (CR-03).
  paraOAparelho: (desafio) => ({ n: desafio.n, regioes: desafio.regioes }),
  comunidade: { tipo: 'faixas', limites: [...LIMITES_S], melhorMenor: true },
};
