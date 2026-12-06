import test from 'node:test';
import assert from 'node:assert/strict';
import { embaralhar, lerSementeDoJogo } from './embaralhar.js';
import { armazenamentoFalso } from './armazenamento-falso.mjs';

test('a semente é por jogo, criada uma vez e estável', () => {
  const arm = armazenamentoFalso();
  const a = lerSementeDoJogo('zz', arm);
  assert.equal(lerSementeDoJogo('zz', arm), a);
  assert.ok(arm.dados.has('hdl-jogos:zz:semente'));
  assert.deepEqual(embaralhar([1, 2, 3, 4, 5], a, 3), embaralhar([1, 2, 3, 4, 5], a, 3));
});
