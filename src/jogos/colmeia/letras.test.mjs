import test from 'node:test';
import assert from 'node:assert/strict';
import { BONUS_PANGRAMA, LETRAS_PROIBIDAS, MIN_LETRAS, TOTAL_LETRAS, chaveDe, contarBits, mascaraDe, pontosDe } from './letras.js';

// Só letras e palavras inventadas: nenhum dia real aparece aqui.

test('a chave tira acento, cedilha e til, põe em minúsculas e apara as pontas (é = e, ç = c)', () => {
  assert.equal(chaveDe('Éé'), 'ee');
  assert.equal(chaveDe('ção'), 'cao');
  assert.equal(chaveDe('  ÀÉÎÕÜ  '), 'aeiou');
  assert.equal(chaveDe('abc'), 'abc');
  assert.equal(chaveDe(''), '');
  // Letra já decomposta (a + acento combinante) dá a mesma chave que a letra pronta.
  assert.equal(chaveDe('a\u0301'), chaveDe('\u00e1'));
});

test('a máscara tem um bit por letra de a a z e ignora o que não é letra', () => {
  assert.equal(mascaraDe(''), 0);
  assert.equal(mascaraDe('a'), 1);
  assert.equal(mascaraDe('z'), 1 << 25);
  assert.equal(mascaraDe('aab'), 0b11);
  assert.equal(mascaraDe('ab-c 1'), 0b111);
  assert.equal(mascaraDe('ba'), mascaraDe('ab'), 'a ordem não conta');
  assert.equal(contarBits(mascaraDe('abcabc')), 3);
  assert.equal(contarBits(0), 0);
  assert.equal(contarBits(mascaraDe('abcdefghijklmnopqrstuvwxyz')), 26);
});

test('pontos: menos de 4 letras vale 0; 4 letras vale 1; de 5 em diante, 1 por letra; pangrama soma 7', () => {
  const dia = mascaraDe('abcdefg');
  assert.equal(pontosDe('abc', dia), 0);
  assert.equal(pontosDe('', dia), 0);
  assert.equal(pontosDe('abcd', dia), 1);
  assert.equal(pontosDe('abcda', dia), 5);
  assert.equal(pontosDe('aaaaaaaaaa', dia), 10);
  assert.equal(pontosDe('abcdefg', dia), 7 + BONUS_PANGRAMA);
  assert.equal(pontosDe('abcdefgabc', dia), 10 + BONUS_PANGRAMA, 'letras repetidas contam no tamanho');
  assert.equal(pontosDe('abcdef', dia), 6, 'seis letras distintas não é pangrama');
});

test('constantes do jogo: 4 letras no mínimo, 7 na colmeia, sem k, w e y', () => {
  assert.equal(MIN_LETRAS, 4);
  assert.equal(TOTAL_LETRAS, 7);
  assert.equal(LETRAS_PROIBIDAS, 'kwy');
  assert.equal(BONUS_PANGRAMA, 7);
});
