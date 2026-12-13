// Consistência do início de cada jogo diário pronto (docs/jogos/diario/PLANO.md, D-08): a data que o hub lê
// (`inicio` do meta.js, senão a estreia conjunta) é a mesma que o servidor usa (`inicioDoModulo(def)`, senão a estreia
// conjunta). Lê só o `inicio` do módulo da fila, sem decifrar nada: não precisa de chave.
import test from 'node:test';
import assert from 'node:assert/strict';
import { JOGOS_PRONTOS } from '../../src/jogos/registro.js';
import { ESTREIA_DIARIOS } from '../../src/jogos/diario/estreia.js';
import { diaValido } from '../../src/jogos/diario/dia.js';
import { DEFINICOES_DIARIAS } from '../_lib/jogos/diario/registro.js';
import { inicioDoModulo } from '../_lib/jogos/diario/conteudo.js';

for (const jogo of JOGOS_PRONTOS.filter((j) => j.diario)) {
  test(`${jogo.slug}: início do cliente e do servidor coincidem`, () => {
    const def = DEFINICOES_DIARIAS[jogo.slug];
    assert.ok(def, 'jogo pronto precisa de definição no servidor');
    if (jogo.inicio !== null && jogo.inicio !== undefined) assert.ok(diaValido(jogo.inicio), 'meta.inicio inválido');
    const cliente = jogo.inicio ?? ESTREIA_DIARIOS;
    const servidor = inicioDoModulo(def) ?? ESTREIA_DIARIOS;
    assert.equal(cliente, servidor);
  });
}

// Jogo diário novo não pode herdar a estreia conjunta por esquecimento: fora desta lista fixa (os que estrearam
// juntos), o `inicio` do meta.js e o do servidor são obrigatórios e no formato AAAA-MM-DD.
const ESTREARAM_JUNTOS = ['panelinhas', 'emojionario', 'quanto-custava', 'rumo-certo', 'coroas', 'tarja-preta'];
const FORMATO_DIA = /^\d{4}-\d{2}-\d{2}$/;

function problemasDeInicioProprio(inicioMeta, inicioServidor) {
  const problemas = [];
  for (const [onde, valor] of [['meta.js', inicioMeta], ['servidor', inicioServidor]]) {
    if (valor === null || valor === undefined) problemas.push(`\`inicio\` ausente (${onde})`);
    else if (!FORMATO_DIA.test(valor) || !diaValido(valor)) problemas.push(`\`inicio\` fora de AAAA-MM-DD (${onde})`);
  }
  return problemas;
}

for (const jogo of JOGOS_PRONTOS.filter((j) => j.diario && !ESTREARAM_JUNTOS.includes(j.slug))) {
  test(`${jogo.slug}: jogo novo tem início próprio no meta.js e no servidor`, () => {
    const def = DEFINICOES_DIARIAS[jogo.slug];
    assert.ok(def, 'jogo pronto precisa de definição no servidor');
    assert.deepEqual(problemasDeInicioProprio(jogo.inicio, inicioDoModulo(def)), []);
  });
}

test('regra do início próprio recusa null, ausente e formato inválido; aceita data válida', () => {
  assert.equal(problemasDeInicioProprio(null, '2026-12-20').length, 1);
  assert.equal(problemasDeInicioProprio('2026-12-20', null).length, 1);
  assert.equal(problemasDeInicioProprio(undefined, undefined).length, 2);
  assert.equal(problemasDeInicioProprio('2026-13-40', '2026-12-20').length, 1);
  assert.equal(problemasDeInicioProprio('2026-12-20', '2026-12-20'.replace(/-/g, '/')).length, 1);
  assert.deepEqual(problemasDeInicioProprio('2026-12-20', '2026-12-20'), []);
  // Com uma definição falsa sem `conteudo.inicio`, o servidor devolve null e a regra recusa.
  const falsa = { slug: 'falso', conteudo: { tipo: 'gerado' } };
  assert.equal(inicioDoModulo(falsa), null);
  assert.ok(problemasDeInicioProprio('2026-12-20', inicioDoModulo(falsa)).length > 0);
});
