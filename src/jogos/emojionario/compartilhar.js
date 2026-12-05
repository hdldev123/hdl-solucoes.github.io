// @ts-check
// Texto para compartilhar (EM-10): uma linha de resultado e uma linha de ❌ e ✅. Nada do desafio: sem emojis, sem opção.

/**
 * @param {{ codigo: string } | null} fim
 * @returns {string[]}
 */
export function linhasCompartilhar(fim) {
  if (!fim) return [];
  const erros = fim.codigo === 'x' ? 3 : Math.max(0, Number(fim.codigo) - 1);
  const marcas = '❌'.repeat(erros) + (fim.codigo === 'x' ? '' : '✅');
  const texto = fim.codigo === '1' ? 'Acertei de primeira' : fim.codigo === 'x' ? 'Não acertei' : `Acertei no ${fim.codigo}º palpite`;
  return [texto, marcas];
}
