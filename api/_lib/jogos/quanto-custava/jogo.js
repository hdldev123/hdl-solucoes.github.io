// @ts-check
// Definição do Quanto Custava? no servidor (docs/jogos/quanto-custava/PLANO.md, seção 5). Só monta o objeto: não executa nada.
import { REGRAS } from '../../../../src/jogos/quanto-custava/regras.js';
import GERADA from './fila.gerada.js';
import EXEMPLO from './fila.exemplo.js';
import { paraOAparelho, validarFila } from './validar-fila.js';

/** @type {import('../diario/definicao.js').DefinicaoJogoDiario} */
const JOGO = {
  slug: 'quanto-custava',
  regras: REGRAS,
  conteudo: { tipo: 'fila', gerada: GERADA, exemplo: EXEMPLO, validarFila },
  paraOAparelho,
  comunidade: { tipo: 'categorias', codigos: ['1', '2', '3', '4', '5', '6', 'x'] },
};

export default JOGO;
