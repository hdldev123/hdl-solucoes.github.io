// @ts-check
// Definição de um jogo diário no servidor (docs/jogos/diario/PLANO.md, seção 4.4).
// O PR de cada jogo troca o `export default null` de api/_lib/jogos/<slug>/jogo.js por um objeto desta forma.

import { diaValido } from '../../../../src/jogos/diario/dia.js';

/**
 * @typedef {Object} DefinicaoJogoDiario
 * @property {string} slug                     chave de JOGOS_DIARIOS
 * @property {string} [sigla]                  só nos testes, para um slug fora de JOGOS_DIARIOS
 * @property {import('../../../../src/jogos/diario/contrato.js').RegrasJogoDiario} regras   de src/jogos/<slug>/regras.js
 * @property {ConteudoFila | ConteudoGerado} conteudo
 * @property {(desafio: any, info: { dia: string, numero: number }) => Record<string, unknown>} paraOAparelho
 *   o que vai no GET desafio (o dia inteiro, D-11); até 100 KB comprimidos (D-32)
 * @property {ComunidadeDef} comunidade
 * @property {number} [limiteCorpo]           bytes do POST resultado; padrão MAX_CORPO_RESULTADO
 *
 * @typedef {{ tipo: 'fila', gerada: unknown, exemplo: unknown,
 *   validarFila: (fila: unknown, o: { modo: 'final' | 'parcial' }) => { ok: boolean, erros: string[] } }} ConteudoFila
 * @typedef {{ tipo: 'gerado', inicio?: string | null,
 *   versoes: { desde: string | null, gerar: (semente: Buffer, info: { dia: string, numero: number }) => any }[] }} ConteudoGerado
 * @typedef {{ tipo: 'categorias', codigos: string[] } | { tipo: 'faixas', limites: number[], melhorMenor: boolean }} ComunidadeDef
 */

/** @param {unknown} v */
const objeto = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
/** @param {unknown} v */
const funcao = (v) => typeof v === 'function';

/**
 * Confere a forma da definição. Não executa o jogo: o teste de consistência (T8) e o teste do próprio jogo
 * conferem que o código de fim das regras está em `comunidade`.
 * @param {unknown} def
 * @returns {{ ok: boolean, erros: string[] }}
 */
export function validarDefinicao(def) {
  /** @type {string[]} */
  const erros = [];
  if (!objeto(def)) return { ok: false, erros: ['definição deve ser um objeto'] };
  const d = /** @type {Record<string, any>} */ (def);
  if (typeof d.slug !== 'string' || !/^[a-z]+(-[a-z]+)*$/.test(d.slug)) erros.push('slug inválido');
  if (!objeto(d.regras)) erros.push('regras ausentes');
  else {
    if (!Number.isInteger(d.regras.maxJogadas) || d.regras.maxJogadas < 1) erros.push('regras.maxJogadas deve ser inteiro >= 1');
    for (const f of ['estadoInicial', 'lerJogada', 'aplicar']) if (!funcao(d.regras[f])) erros.push(`regras.${f} deve ser função`);
  }
  if (!funcao(d.paraOAparelho)) erros.push('paraOAparelho deve ser função');
  const c = d.conteudo;
  if (!objeto(c)) erros.push('conteudo ausente');
  else if (c.tipo === 'fila') {
    if (!funcao(c.validarFila)) erros.push('conteudo.validarFila deve ser função');
    if (!('gerada' in c) || !('exemplo' in c)) erros.push("conteudo de fila precisa de 'gerada' e 'exemplo'");
  } else if (c.tipo === 'gerado') {
    if (c.inicio !== undefined && c.inicio !== null && !diaValido(c.inicio)) erros.push('conteudo.inicio deve ser AAAA-MM-DD válido ou null');
    if (!Array.isArray(c.versoes) || c.versoes.length === 0) erros.push('conteudo.versoes deve ter ao menos uma versão');
    else if (c.versoes.some((/** @type {any} */ v) => !objeto(v) || !funcao(v.gerar) || (v.desde !== null && typeof v.desde !== 'string'))) {
      erros.push('cada versão precisa de { desde: string | null, gerar: função }');
    }
  } else erros.push("conteudo.tipo deve ser 'fila' ou 'gerado'");
  const m = d.comunidade;
  if (!objeto(m)) erros.push('comunidade ausente');
  else if (m.tipo === 'categorias') {
    if (!Array.isArray(m.codigos) || m.codigos.length === 0 || m.codigos.some((/** @type {unknown} */ x) => typeof x !== 'string' || x === '')
      || new Set(m.codigos).size !== m.codigos.length) erros.push('comunidade.codigos deve ser lista de textos únicos e não vazios');
  } else if (m.tipo === 'faixas') {
    if (!Array.isArray(m.limites) || m.limites.length === 0 || m.limites.some((/** @type {unknown} */ x) => !Number.isFinite(x))
      || m.limites.some((/** @type {number} */ x, /** @type {number} */ i, /** @type {number[]} */ a) => i > 0 && x <= a[i - 1])) {
      erros.push('comunidade.limites deve ser lista de números crescentes');
    }
    if (typeof m.melhorMenor !== 'boolean') erros.push('comunidade.melhorMenor deve ser booleano');
  } else erros.push("comunidade.tipo deve ser 'categorias' ou 'faixas'");
  if (d.limiteCorpo !== undefined && (!Number.isInteger(d.limiteCorpo) || d.limiteCorpo < 1)) erros.push('limiteCorpo deve ser inteiro >= 1');
  return { ok: erros.length === 0, erros };
}
