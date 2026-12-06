import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGINAS_DIARIAS, PAGINAS_JOGOS } from './paginas.mjs';
import { JOGOS } from '../../src/jogos/registro.js';
import { SLUGS_DIARIOS } from '../../src/jogos/diario/contrato.js';

test('as 8 vagas estão no registro e só as prontas geram página (vale com qualquer número de jogos prontos)', () => {
  const diarios = JOGOS.filter((j) => j.diario);
  assert.deepEqual(diarios.map((j) => j.slug).sort(), [...SLUGS_DIARIOS].sort());
  assert.ok(diarios.every((j) => j.estreiaConjunta));
  const prontos = diarios.filter((j) => j.pronto);
  assert.equal(PAGINAS_DIARIAS.length, prontos.length);
  for (const vaga of diarios.filter((j) => !j.pronto)) {
    assert.ok(!PAGINAS_DIARIAS.some((p) => p.rota === vaga.rota), `${vaga.slug} não está pronto e não gera página`);
  }
  assert.equal(PAGINAS_JOGOS.length, 4);
});

test('a ordem do registro segue os grupos do hub e as rotas atuais não mudam', () => {
  assert.deepEqual(JOGOS.slice(0, 2).map((j) => [j.slug, j.rota, j.grupo]), [
    ['disco-de-ouro', '/jogos/disco-de-ouro/', 'musica'],
    ['primeiro-acorde', '/jogos/primeiro-acorde/', 'musica'],
  ]);
  assert.deepEqual(JOGOS.slice(2).map((j) => j.slug), [
    'panelinhas', 'colmeia', 'termometro', 'tarja-preta', 'quanto-custava', 'rumo-certo', 'emojionario', 'coroas',
  ]);
  assert.equal(JOGOS[1].chaveHistorico, 'hdl-jogos:pa:historico');
});
