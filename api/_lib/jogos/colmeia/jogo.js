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
  // `inicio` (CM-15): marcador "ainda sem estreia" (staging em ensaio, produção sem o jogo). O PR de release troca pela
  // data do merge na `main` e grava a mesma data em src/jogos/colmeia/meta.js. Depois do início, a data não muda mais.
  conteudo: { tipo: 'gerado', inicio: '2099-01-01', versoes: [{ desde: null, gerar: gerarV1 }] },
  // O aparelho recebe as letras e a lista do dia em claro (risco R5, aceito); nunca o dicionário nem outro dia.
  paraOAparelho: (d) => ({ letras: d.letras, centro: d.centro, palavras: d.palavras }),
  comunidade: { tipo: 'faixas', limites: [...LIMITES], melhorMenor: false },
};
