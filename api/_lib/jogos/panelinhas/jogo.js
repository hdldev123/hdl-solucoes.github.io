// @ts-check
// Definição da Panelinhas no servidor (docs/jogos/panelinhas/PLANO.md, seção 5). Só monta o objeto: nada é executado aqui.
import { REGRAS } from '../../../../src/jogos/panelinhas/regras.js';
import { validarFila, paraOAparelho } from './validar-fila.js';
import gerada from './fila.gerada.js';
import exemplo from './fila.exemplo.js';

/** @type {import('../diario/definicao.js').DefinicaoJogoDiario} */
export default {
  slug: 'panelinhas',
  regras: REGRAS,
  conteudo: { tipo: 'fila', gerada, exemplo, validarFila },
  paraOAparelho,
  comunidade: { tipo: 'categorias', codigos: ['0', '1', '2', '3', 'x'] },
};
