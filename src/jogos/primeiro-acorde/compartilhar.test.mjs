import test from 'node:test';
import assert from 'node:assert/strict';
import { quadradinhos, textoCompartilhar, compartilharTexto } from './compartilhar.js';

const LINK = 'https://www.hdlsolucoes.dev.br/jogos/primeiro-acorde/';
const V = '\u{1F7E9}', R = '\u{1F7E5}', P = '\u2B1B', B = '\u2B1C';

test('quadradinhos sempre devolvem 4 símbolos', () => {
  assert.equal(quadradinhos(['a']), V + B + B + B);
  assert.equal(quadradinhos(['p', 'a']), P + V + B + B);
  assert.equal(quadradinhos(['e', 'e', 'e']), R + R + R + B);
  assert.equal(quadradinhos(['p', 'p', 'p', 'p']), P + P + P + P);
  assert.equal(quadradinhos('pa'), P + V + B + B);
  assert.equal(Array.from(quadradinhos([])).length, 4);
});

test('texto com x e com 2, terminando com o link do jogo', () => {
  assert.equal(textoCompartilhar({ numero: 12, resultado: '2', historico: ['p', 'a'] }), `Primeiro Acorde #12 · acertei em 2s\n${P}${V}${B}${B}
${LINK}`);
  const x = textoCompartilhar({ numero: 3, resultado: 'x', historico: 'peee' });
  assert.equal(x, `Primeiro Acorde #3 · não acertei\n${P}${R}${R}${R}
${LINK}`);
  assert.ok(x.endsWith(LINK));
});

test('compartilharTexto usa share quando existe', async () => {
  let enviado;
  const r = await compartilharTexto('oi', { share: async (d) => { enviado = d; } });
  assert.equal(r, 'compartilhado');
  assert.deepEqual(enviado, { text: 'oi' });
});

test('compartilharTexto sem share copia', async () => {
  let copiado;
  const r = await compartilharTexto('oi', { clipboard: { writeText: async (t) => { copiado = t; } } });
  assert.equal(r, 'copiado');
  assert.equal(copiado, 'oi');
});

test('compartilharTexto: cancelamento e falhas', async () => {
  const abort = Object.assign(new Error('x'), { name: 'AbortError' });
  assert.equal(await compartilharTexto('oi', { share: async () => { throw abort; } }), 'cancelado');
  assert.equal(await compartilharTexto('oi', {}), 'falhou');
  assert.equal(await compartilharTexto('oi', { clipboard: { writeText: async () => { throw new Error('negado'); } } }), 'falhou');
  // share quebrou por outro motivo: cai na área de transferência
  assert.equal(await compartilharTexto('oi', { share: async () => { throw new Error('x'); }, clipboard: { writeText: async () => {} } }), 'copiado');
});
