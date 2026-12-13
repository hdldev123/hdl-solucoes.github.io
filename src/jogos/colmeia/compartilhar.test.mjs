// Texto de compartilhar de Colmeia (docs/jogos/colmeia/PLANO.md, CM-16): sem letras e sem palavras. Conteúdo inventado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { barraDeNiveis, linhasDoCompartilhar } from './compartilhar.js';
import { NIVEIS } from './regras.js';
import { montarTextoCompartilhar } from '../diario/compartilhar.js';

// Pontos: 1 + 14 (pangrama) + 5 + 1 = 21.
const C = Object.freeze({ letras: 'abcdefg', centro: 'a', palavras: ['abcd', 'cabdefg', 'dagge', 'fagd'] });

test('nível, percentual, palavras, pangramas e a barra de 10 casas', () => {
  // 15 de 21 pontos: 71%, nível Genial (índice 8): 9 casas cheias.
  assert.deepEqual(linhasDoCompartilhar({ conteudo: C, estado: { achadas: [0, 1] } }), [
    'Nível Genial · 71%',
    '2 palavras · 1 pangrama ★',
    '🟨🟨🟨🟨🟨🟨🟨🟨🟨⬜',
  ]);
});

test('sem pangrama a linha só conta as palavras, e uma palavra fica no singular', () => {
  assert.deepEqual(linhasDoCompartilhar({ conteudo: C, estado: { achadas: [0] } }), [
    'Nível Bom começo · 4%',
    '1 palavra',
    '🟨🟨⬜⬜⬜⬜⬜⬜⬜⬜',
  ]);
});

test('Rainha: barra cheia e 100%', () => {
  const linhas = linhasDoCompartilhar({ conteudo: C, estado: { achadas: [3, 2, 1, 0] } });
  assert.equal(linhas[0], 'Nível Rainha · 100%');
  assert.equal(linhas[2], '🟨'.repeat(10));
});

test('a barra tem sempre 10 casas, uma por nível alcançado', () => {
  for (let i = 0; i < NIVEIS.length; i++) {
    const barra = [...barraDeNiveis(i)];
    assert.equal(barra.length, 10);
    assert.equal(barra.filter((c) => c === '🟨').length, i + 1);
  }
  assert.equal([...barraDeNiveis(99)].filter((c) => c === '🟨').length, 10);
  assert.equal([...barraDeNiveis(-5)].filter((c) => c === '🟨').length, 0);
});

test('o texto compartilhado não traz letras nem palavras do dia', () => {
  for (const achadas of [[0], [0, 1], [1, 3], [0, 1, 2, 3]]) {
    const linhas = linhasDoCompartilhar({ conteudo: C, estado: { achadas } });
    const texto = montarTextoCompartilhar({ titulo: 'Colmeia', numero: 3, slug: 'colmeia', linhas });
    assert.ok(texto.startsWith('Colmeia #3\n'));
    assert.ok(texto.endsWith('/jogos/colmeia/'));
    const corpo = linhas.join('\n').toLowerCase();
    for (const palavra of C.palavras) assert.ok(!corpo.includes(palavra), 'vazou uma palavra');
    assert.ok(!corpo.includes(C.letras), 'vazaram as letras');
    // Nenhuma sequência de 4 letras ou mais da colmeia (as 7 letras do dia, em qualquer ordem).
    assert.ok(!/[abcdefg]{4}/.test(corpo.replace(/começo|nível|incrível|genial|rainha|bom|avançando|firme|muito|ótimo|começando|palavra|palavras|pangrama|pangramas/g, '')));
  }
});
