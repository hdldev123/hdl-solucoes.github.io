// @ts-check
// Textos do Quanto Custava? (docs/jogos/quanto-custava/PLANO.md, seção 8). Os textos comuns ficam em ../diario/textos.js.
import { formatarReais } from './valor.js';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Tabela do IPCA (número-índice) no SIDRA, do IBGE: fonte da correção pela inflação. */
export const URL_TABELA_IPCA = 'https://sidra.ibge.gov.br/tabela/1737';

/** "2026-10" → "outubro de 2026"; qualquer outra coisa → null. @param {unknown} ref */
export function mesPorExtenso(ref) {
  const m = typeof ref === 'string' ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(ref) : null;
  return m ? `${MESES[Number(m[2]) - 1]} de ${m[1]}` : null;
}

export const TEXTOS = {
  resumo: 'Chute o preço de coisas do dia a dia em outros anos.',
  comoJogar: [
    'Chute quanto o item custava, em reais, na época indicada.',
    'Depois de cada chute, dizemos se o preço era mais caro ou mais barato.',
    'Você tem 6 chutes. Acerta quem chegar a 5% do preço.',
    'O preço é o da época; no fim mostramos quanto seria hoje.',
  ],
  creditos: 'Preços da época, em reais, de fontes públicas citadas no fim de cada desafio. Valores corrigidos pelo IPCA, do IBGE.',
  tabuleiro: {
    rotulo: 'Seu chute',
    botao: 'Chutar',
    restantes: (/** @type {number} */ n, /** @type {number} */ total) => `Chutes restantes: ${n} de ${total}`,
    chutes: 'Seus chutes',
    faixa: {
      entre: (/** @type {number} */ a, /** @type {number} */ b) => `O preço está entre ${formatarReais(a)} e ${formatarReais(b)}`,
      acima: (/** @type {number} */ a) => `O preço está acima de ${formatarReais(a)}`,
      abaixo: (/** @type {number} */ b) => `O preço está abaixo de ${formatarReais(b)}`,
    },
    dica: { mais_caro: 'Mais caro', mais_barato: 'Mais barato', acertou: 'Acertou' },
  },
  erros: {
    ilegivel: 'Digite um valor em reais, como 1.234,56.',
    teto: 'O valor máximo é R$ 9.999.999,99.',
    repetido: 'Você já chutou esse valor.',
    generico: 'Não deu para registrar o chute.',
  },
  /** Aviso para o leitor de tela depois de cada chute. */
  anuncio: (/** @type {string} */ acao, /** @type {number} */ centavos) => (
    acao === 'acertou' ? 'Acertou!'
      : acao === 'mais_caro' ? `${formatarReais(centavos)}: mais caro.`
        : acao === 'mais_barato' ? `${formatarReais(centavos)}: mais barato.` : ''
  ),
  fim: {
    acertou: (/** @type {number} */ n) => `Acertou no ${n}º chute!`,
    errou: 'Não foi dessa vez.',
    custava: (/** @type {number} */ centavos) => `Custava ${formatarReais(centavos)}`,
    exato: 'Você chutou o preço exato.',
    distancia: (/** @type {number | 'menos'} */ pct, /** @type {'acima' | 'abaixo'} */ sentido) => (
      `Seu chute mais perto ficou ${pct === 'menos' ? 'a menos de 1%' : `${pct}%`} ${sentido}${pct === 'menos' ? ' do preço' : ''}.`
    ),
    corrigido: (/** @type {number} */ centavos, /** @type {string} */ mes) => `Corrigido pela inflação (IPCA/IBGE), seria cerca de ${formatarReais(centavos)} em ${mes}.`,
    tabelaIbge: 'Tabela do IPCA no IBGE',
    fonte: 'Fonte:',
    abreEmNovaAba: '(abre em nova aba)',
  },
  fatia: (/** @type {string} */ codigo) => (codigo === 'x' ? 'Não acertou' : codigo === '1' ? '1 chute' : `${codigo} chutes`),
};
