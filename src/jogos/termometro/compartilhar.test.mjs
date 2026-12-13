// Texto de compartilhar do Termômetro (docs/jogos/termometro/PLANO.md, TM-16): sem palavras, só o resultado e a contagem por temperatura.
import test from 'node:test';
import assert from 'node:assert/strict';
import { contarPorTemperatura, linhasDoCompartilhar } from './compartilhar.js';
import { rotuloDaFatia } from './textos.js';
import { montarTextoCompartilhar } from '../diario/compartilhar.js';

// Posições inventadas: o id do palpite é o índice; a posição de cada um vem da tabela.
const POSICOES = [1, 5, 8, 40, 300, 1500, 1800, 4000, 9000, 12000];
const posicaoDe = (id) => POSICOES[id];

test('vitória: acertei em N palpites, com d dicas, e a contagem só das faixas com palpite', () => {
  const ids = [9, 8, 7, 3, 4, 2, 0];
  const linhas = linhasDoCompartilhar({ ids, dicas: 2, venceu: true, posicaoDe });
  assert.equal(linhas[0], 'Acertei em 7 palpites, com 2 dicas');
  assert.equal(linhas[1], '🟥 1 · 🟧 1 · 🟨 1 · 🟦 1 · ⬜ 2');
  assert.equal(linhas.length, 2);
});

test('só aparecem as temperaturas com palpite, e o acerto não entra na contagem', () => {
  const c = contarPorTemperatura([0, 5, 6], posicaoDe);
  assert.deepEqual(c, { fervendo: 0, 'muito-quente': 0, quente: 0, morno: 2, frio: 0, gelado: 0 });
  const linhas = linhasDoCompartilhar({ ids: [5, 6, 0], dicas: 0, venceu: true, posicaoDe });
  assert.deepEqual(linhas, ['Acertei em 3 palpites', '🟩 2']);
});

test('singular e sem dicas', () => {
  assert.deepEqual(linhasDoCompartilhar({ ids: [0], dicas: 0, venceu: true, posicaoDe }), ['Acertei em 1 palpite']);
  assert.equal(linhasDoCompartilhar({ ids: [1, 0], dicas: 1, venceu: true, posicaoDe })[0], 'Acertei em 2 palpites, com 1 dica');
});

test('quem não acertou: "Não acertei" com os palpites e a contagem', () => {
  const linhas = linhasDoCompartilhar({ ids: [8, 9, 7], dicas: 1, venceu: false, posicaoDe });
  assert.equal(linhas[0], 'Não acertei: 3 palpites');
  assert.equal(linhas[1], '🟦 1 · ⬜ 2');
  assert.deepEqual(linhasDoCompartilhar({ ids: [], dicas: 0, venceu: false, posicaoDe }), ['Não acertei: 0 palpites']);
});

test('o texto final leva título, número e link, e nenhuma palavra (só emojis, números e frases fixas)', () => {
  const linhas = linhasDoCompartilhar({ ids: [1, 2, 3, 0], dicas: 1, venceu: true, posicaoDe });
  const texto = montarTextoCompartilhar({ titulo: 'Termômetro', numero: 4, linhas, slug: 'termometro' });
  assert.ok(texto.startsWith('Termômetro #4\n'));
  assert.ok(texto.endsWith('/jogos/termometro/'));
  const corpo = linhas.join('\n');
  assert.match(corpo, /^Acertei em 4 palpites, com 1 dica\n[🟥🟧🟨🟩🟦⬜0-9 ·]+$/u);
});

test('rótulos das faixas da comunidade', () => {
  assert.equal(rotuloDaFatia('0'), 'até 5 palpites');
  assert.equal(rotuloDaFatia('1'), '6 a 10');
  assert.equal(rotuloDaFatia('13'), '501 a 1.000');
  assert.equal(rotuloDaFatia('14'), 'Não acertou');
  assert.equal(rotuloDaFatia('99'), '99');
});
