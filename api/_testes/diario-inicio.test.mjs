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
