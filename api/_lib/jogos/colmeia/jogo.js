// @ts-check
// Definição de Colmeia no servidor (docs/jogos/colmeia/PLANO.md, seção 7.3). Só monta o objeto: nada é executado aqui;
// o dicionário é preparado dentro de `gerarV1`, na primeira geração.
import { REGRAS, LIMITES } from '../../../../src/jogos/colmeia/regras.js';
import { gerarV1 } from './gerador.js';

/** @type {import('../diario/definicao.js').DefinicaoJogoDiario} */
export default {
  slug: 'colmeia',
  regras: REGRAS,
  // Mudança que altere a saída do gerador (dicionário ou algoritmo) = versão nova, com `desde` num dia futuro (CM-07).
  // `inicio` (CM-15): estreia em 2026-12-13, gravada pelo PR de release 1.19.0 (a mesma data de src/jogos/colmeia/meta.js).
  // Depois do início, a data não muda mais.
  conteudo: { tipo: 'gerado', inicio: '2026-12-13', versoes: [{ desde: null, gerar: gerarV1 }] },
  // O aparelho recebe as letras e a lista do dia em claro (risco R5, aceito); nunca o dicionário nem outro dia.
  paraOAparelho: (d) => ({ letras: d.letras, centro: d.centro, palavras: d.palavras }),
  comunidade: { tipo: 'faixas', limites: [...LIMITES], melhorMenor: false },
};
