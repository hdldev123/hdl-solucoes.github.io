import test from 'node:test';
import assert from 'node:assert/strict';
import { fraseDestaque, fraseApoio, fraseComunidade, textoAlternativo } from './imagem.js';

const fatia = (percentual) => ({ pessoas: 1, percentual });
const comunidade = (total, r) => ({ total, resultados: { '1': fatia(r[0]), '2': fatia(r[1]), '4': fatia(r[2]), '8': fatia(r[3]), x: fatia(r[4]) } });

test('fraseDestaque', () => {
  assert.equal(fraseDestaque('2'), 'ACERTEI A MÚSICA EM');
  assert.equal(fraseDestaque('x'), 'A MÚSICA DE HOJE ME VENCEU');
});

test('fraseApoio cobre todos os resultados', () => {
  assert.equal(fraseApoio('1'), 'Só 1 segundo de música bastou.');
  assert.equal(fraseApoio('2'), 'Só 2 segundos de música bastaram.');
  assert.equal(fraseApoio('4'), '4 segundos de música bastaram.');
  assert.equal(fraseApoio('8'), 'Na última chance: 8 segundos.');
  assert.equal(fraseApoio('x'), 'Nem 8 segundos de música bastaram.');
});

test('fraseComunidade: nula sem dado ou com menos de 10 jogadas', () => {
  assert.equal(fraseComunidade(null, '1'), null);
  assert.equal(fraseComunidade(comunidade(9, [50, 20, 10, 10, 10]), '1'), null);
  assert.notEqual(fraseComunidade(comunidade(10, [50, 20, 10, 10, 10]), '1'), null);
});

test('fraseComunidade: acertou, minoria e maioria, inteiro e decimal', () => {
  assert.deepEqual(fraseComunidade(comunidade(100, [12.5, 20, 30, 20, 17.5]), '1'), { antes: 'Só ', destaque: '12,5%', depois: ' acertaram em 1 s hoje' });
  assert.deepEqual(fraseComunidade(comunidade(100, [12, 20, 30, 20, 18]), '1'), { antes: 'Só ', destaque: '12%', depois: ' acertaram em 1 s hoje' });
  assert.deepEqual(fraseComunidade(comunidade(100, [10, 20, 60, 5, 5]), '4'), { antes: '', destaque: '60%', depois: ' acertaram em 4 s hoje' });
  assert.deepEqual(fraseComunidade(comunidade(100, [10, 20, 50, 5, 15]), '4'), { antes: 'Só ', destaque: '50%', depois: ' acertaram em 4 s hoje' });
});

test('fraseComunidade: x soma os acertos', () => {
  assert.deepEqual(fraseComunidade(comunidade(100, [10.5, 20, 30, 20.25, 19.25]), 'x'), { antes: '', destaque: '80,8%', depois: ' acertaram hoje' });
  assert.deepEqual(fraseComunidade(comunidade(100, [10, 20, 30, 20, 20]), 'x'), { antes: '', destaque: '80%', depois: ' acertaram hoje' });
  assert.equal(fraseComunidade(comunidade(100, [0, 0, 0, 0, 100]), 'x'), null);
});

test('textoAlternativo: singular, plural, erro e sequência', () => {
  assert.equal(textoAlternativo({ numero: 12, resultado: '1', historico: 'a', sequencia: { atual: 5, melhor: 7 } }), 'Imagem do Primeiro Acorde #12: acertei em 1 segundo. Sequência de 5 dias.');
  assert.equal(textoAlternativo({ numero: 12, resultado: '4', historico: 'ppa', sequencia: { atual: 1, melhor: 1 } }), 'Imagem do Primeiro Acorde #12: acertei em 4 segundos. Sequência de 1 dia.');
  assert.equal(textoAlternativo({ numero: 3, resultado: 'x', historico: 'eeee', sequencia: { atual: 0, melhor: 2 } }), 'Imagem do Primeiro Acorde #3: não acertei.');
});
