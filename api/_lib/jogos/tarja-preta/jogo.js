// @ts-check
// Definição da Tarja Preta no servidor (docs/jogos/tarja-preta/PLANO.md, seção 5). Só monta o objeto: nada é executado aqui.
import { LIMITES, REGRAS } from '../../../../src/jogos/tarja-preta/regras.js';
import { validarFila, paraOAparelho } from './validar-fila.js';
import gerada from './fila.gerada.js';
import exemplo from './fila.exemplo.js';

/** @type {import('../diario/definicao.js').DefinicaoJogoDiario} */
export default {
  slug: 'tarja-preta',
  regras: REGRAS,
  conteudo: { tipo: 'fila', gerada, exemplo, validarFila },
  paraOAparelho,
  comunidade: { tipo: 'faixas', limites: [...LIMITES], melhorMenor: true },
};
