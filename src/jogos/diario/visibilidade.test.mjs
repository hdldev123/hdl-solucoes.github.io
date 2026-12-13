import test from 'node:test';
import assert from 'node:assert/strict';
import { visibilidadeDoJogo } from './visibilidade.js';

const diario = { diario: true, pronto: true };
const vaga = { diario: true, pronto: false };
const antigo = { diario: false, pronto: true };
const ESTREIA = '2026-12-20';

for (const ambiente of ['local', 'previa', 'producao']) {
  test(`${ambiente}: jogo que não é diário aparece sempre`, () => {
    for (const estreia of [null, ESTREIA]) {
      for (const hoje of ['2026-12-19', '2026-12-20']) {
        assert.deepEqual(visibilidadeDoJogo(antigo, { ambiente, estreia, hoje }), { visivel: true, ensaio: false });
      }
    }
  });
  test(`${ambiente}: vaga sem pronto nunca aparece`, () => {
    for (const estreia of [null, ESTREIA]) {
      for (const hoje of ['2026-12-19', '2026-12-20', '2027-01-01']) {
        assert.equal(visibilidadeDoJogo(vaga, { ambiente, estreia, hoje }).visivel, false);
      }
    }
  });
}

test('produção: esconde antes da estreia e sem data', () => {
  assert.deepEqual(visibilidadeDoJogo(diario, { ambiente: 'producao', estreia: null, hoje: '2030-01-01' }), { visivel: false, ensaio: false });
  assert.deepEqual(visibilidadeDoJogo(diario, { ambiente: 'producao', estreia: ESTREIA, hoje: '2026-12-19' }), { visivel: false, ensaio: false });
});

test('produção: mostra, sem selo, a partir do dia da estreia', () => {
  assert.deepEqual(visibilidadeDoJogo(diario, { ambiente: 'producao', estreia: ESTREIA, hoje: ESTREIA }), { visivel: true, ensaio: false });
  assert.deepEqual(visibilidadeDoJogo(diario, { ambiente: 'producao', estreia: ESTREIA, hoje: '2027-01-01' }), { visivel: true, ensaio: false });
});

for (const ambiente of ['previa', 'local']) {
  test(`${ambiente}: mostra com selo de ensaio antes da estreia e sem data`, () => {
    assert.deepEqual(visibilidadeDoJogo(diario, { ambiente, estreia: null, hoje: '2026-12-05' }), { visivel: true, ensaio: true });
    assert.deepEqual(visibilidadeDoJogo(diario, { ambiente, estreia: ESTREIA, hoje: '2026-12-19' }), { visivel: true, ensaio: true });
  });
  test(`${ambiente}: mostra sem selo depois da estreia`, () => {
    assert.deepEqual(visibilidadeDoJogo(diario, { ambiente, estreia: ESTREIA, hoje: ESTREIA }), { visivel: true, ensaio: false });
  });
}

test('início próprio do jogo vence a estreia conjunta (D-08)', () => {
  const comInicio = { diario: true, pronto: true, inicio: '2026-12-25' };
  assert.deepEqual(visibilidadeDoJogo(comInicio, { ambiente: 'producao', estreia: ESTREIA, hoje: '2026-12-24' }), { visivel: false, ensaio: false });
  assert.deepEqual(visibilidadeDoJogo(comInicio, { ambiente: 'producao', estreia: ESTREIA, hoje: '2026-12-25' }), { visivel: true, ensaio: false });
  assert.deepEqual(visibilidadeDoJogo(comInicio, { ambiente: 'previa', estreia: ESTREIA, hoje: '2026-12-24' }), { visivel: true, ensaio: true });
  assert.deepEqual(visibilidadeDoJogo(comInicio, { ambiente: 'previa', estreia: ESTREIA, hoje: '2026-12-25' }), { visivel: true, ensaio: false });
});

test('início próprio vale mesmo sem estreia conjunta, e null cai na conjunta', () => {
  assert.deepEqual(visibilidadeDoJogo({ ...diario, inicio: '2026-12-25' }, { ambiente: 'producao', estreia: null, hoje: '2026-12-25' }), { visivel: true, ensaio: false });
  assert.deepEqual(visibilidadeDoJogo({ ...diario, inicio: null }, { ambiente: 'producao', estreia: ESTREIA, hoje: ESTREIA }), { visivel: true, ensaio: false });
});
