// @ts-check
// Definição do Emojionário no servidor (docs/jogos/emojionario/PLANO.md, seção 5). Só monta o objeto: nada executa aqui.
import { REGRAS } from '../../../../src/jogos/emojionario/regras.js';
import gerada from './fila.gerada.js';
import exemplo from './fila.exemplo.js';
import { paraOAparelho, validarFila } from './validar-fila.js';

/** @type {import('../diario/definicao.js').DefinicaoJogoDiario} */
export default {
  slug: 'emojionario',
  regras: REGRAS,
  conteudo: { tipo: 'fila', gerada, exemplo, validarFila },
  paraOAparelho,
  comunidade: { tipo: 'categorias', codigos: ['1', '2', '3', 'x'] },
};
