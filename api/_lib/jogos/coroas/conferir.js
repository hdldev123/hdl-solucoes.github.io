// @ts-check
// Confere um tabuleiro gerado (docs/jogos/coroas/PLANO.md, CR-05 e seção 9.3): solução única pelos dois resolvedores,
// regiões ligadas, n regiões e no máximo 1 região de 1 casa. Usado pelos testes e pelo script `fila.mjs`.
// Devolve só descrições curtas dos problemas, nunca o tabuleiro.
import { conteudoValido, lerRegioes, solucaoValida } from '../../../../src/jogos/coroas/regras.js';
import { contarSolucoes } from './resolvedor.js';
import { deduzir } from './deducao.js';
import { regioesDeUmaCasa, vizinhasDeLado } from './gerador.js';

/**
 * @param {{ n: number, regioes: string, solucao: number[] }} tabuleiro
 * @returns {{ ok: boolean, problemas: string[], regioesDeUmaCasa: number }}
 */
export function conferirTabuleiro(tabuleiro) {
  /** @type {string[]} */
  const problemas = [];
  if (!conteudoValido(tabuleiro)) return { ok: false, problemas: ['conteúdo inválido'], regioesDeUmaCasa: 0 };
  const { n } = tabuleiro;
  const regioes = lerRegioes(tabuleiro);

  const busca = contarSolucoes(n, regioes, 2);
  if (busca.total !== 1) problemas.push(`busca achou ${busca.total} solução(ões)`);
  else if (busca.solucoes[0].join() !== tabuleiro.solucao.join()) problemas.push('a solução da busca difere da plantada');
  if (!solucaoValida(tabuleiro, tabuleiro.solucao)) problemas.push('a solução plantada não cumpre as restrições');

  const d = deduzir(n, regioes, { kMax: 3 });
  if (!d.resolvido) problemas.push('a dedução não resolve');
  else if (d.coroas?.join() !== busca.solucoes[0]?.join()) problemas.push('a dedução e a busca discordam');

  for (let g = 0; g < n; g++) {
    const casas = regioes.flatMap((x, i) => (x === g ? [i] : []));
    const vistas = new Set([casas[0]]);
    const pilha = [casas[0]];
    while (pilha.length > 0) {
      const i = /** @type {number} */ (pilha.pop());
      for (const j of vizinhasDeLado(n, i)) if (regioes[j] === g && !vistas.has(j)) { vistas.add(j); pilha.push(j); }
    }
    if (vistas.size !== casas.length) problemas.push(`região ${g + 1} não é ligada`);
  }

  const umaCasa = regioesDeUmaCasa(n, regioes);
  if (umaCasa > 1) problemas.push(`${umaCasa} regiões de uma casa`);
  return { ok: problemas.length === 0, problemas, regioesDeUmaCasa: umaCasa };
}
