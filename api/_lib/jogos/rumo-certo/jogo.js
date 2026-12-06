// @ts-check
// Definição do Rumo Certo no servidor (docs/jogos/rumo-certo/PLANO.md, seção 5). Só monta o objeto: não executa nada.
// Não importa a tabela de municípios: o servidor só confere o registro de palpites (código plausível, sem repetição).
import { REGRAS } from '../../../../src/jogos/rumo-certo/regras.js';
import GERADA from './fila.gerada.js';
import EXEMPLO from './fila.exemplo.js';
import { paraOAparelho, validarFila } from './validar-fila.js';

/** @type {import('../diario/definicao.js').DefinicaoJogoDiario} */
const JOGO = {
  slug: 'rumo-certo',
  regras: REGRAS,
  conteudo: { tipo: 'fila', gerada: GERADA, exemplo: EXEMPLO, validarFila },
  paraOAparelho,
  comunidade: { tipo: 'categorias', codigos: ['1', '2', '3', '4', '5', '6', 'x'] },
};

export default JOGO;
