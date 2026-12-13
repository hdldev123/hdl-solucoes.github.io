// @ts-check
// Definição do Termômetro no servidor (docs/jogos/termometro/PLANO.md, seção 7). Só monta o objeto: nada é executado aqui.
// Não importa o vocabulário: o servidor só refaz a partida com as posições do ranking (id, dica e desistência).
import { LIMITES, REGRAS } from '../../../../src/jogos/termometro/regras.js';
import { paraOAparelho, validarFila } from './validar-fila.js';
import gerada from './fila.gerada.js';
import exemplo from './fila.exemplo.js';

/** @type {import('../diario/definicao.js').DefinicaoJogoDiario} */
export default {
  slug: 'termometro',
  regras: REGRAS,
  conteudo: { tipo: 'fila', gerada, exemplo, validarFila },
  paraOAparelho,
  comunidade: { tipo: 'faixas', limites: [...LIMITES], melhorMenor: true },
};
