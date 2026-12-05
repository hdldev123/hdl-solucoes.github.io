import test from 'node:test';
import assert from 'node:assert/strict';
import { gruposAchados, linhaDeQuadrados, linhasDoCompartilhar, niveisDaJogada, resumoDaTentativa } from './compartilhar.js';
import { montarTextoCompartilhar } from '../diario/compartilhar.js';
import { CONTEUDO_TESTE as C } from './conteudo-teste.mjs';
import { TEXTOS } from './textos.js';

const [G1, G2, G3, G4] = C.grupos.map((g) => g.itens);
const j = (...palavras) => ({ palavras });

test('a cor segue o nível e a ordem segue o toque', () => {
  assert.deepEqual(niveisDaJogada(C, j(G4[0], G1[0], G3[0], G2[0])), [4, 1, 3, 2]);
  assert.equal(linhaDeQuadrados([4, 1, 3, 2]), '🟪🟨🟦🟩');
  assert.equal(linhaDeQuadrados([1, 1, 1, 1]), '🟨🟨🟨🟨');
});

test('vitória sem erro, com 1 erro e com N erros', () => {
  const ganhou = [j(...G1), j(...G2), j(...G3), j(...G4)];
  assert.equal(linhasDoCompartilhar({ conteudo: C, jogadas: ganhou, fim: { codigo: '0', valor: 0 } })[0], 'Achei os 4 grupos sem erro');
  const um = [j(G1[0], G1[1], G1[2], G2[0]), ...ganhou];
  assert.equal(linhasDoCompartilhar({ conteudo: C, jogadas: um, fim: { codigo: '1', valor: 1 } })[0], 'Achei os 4 grupos com 1 erro');
  assert.equal(linhasDoCompartilhar({ conteudo: C, jogadas: um, fim: { codigo: '3', valor: 3 } })[0], 'Achei os 4 grupos com 3 erros');
});

test('derrota: "Achei N de 4 grupos", com uma linha por jogada', () => {
  const jogadas = [j(...G2), j(G1[0], G3[0], G4[0], G1[1]), j(G1[0], G1[1], G1[2], G3[1]), j(G3[0], G3[1], G4[0], G4[1]), j(G1[0], G2[0], G3[0], G4[0])];
  const linhas = linhasDoCompartilhar({ conteudo: C, jogadas, fim: { codigo: 'x' } });
  assert.equal(linhas[0], 'Achei 1 de 4 grupos');
  assert.equal(linhas.length, 6);
  assert.equal(gruposAchados(jogadas.map((x) => niveisDaJogada(C, x))), 1);
  assert.equal(linhas[1], '🟩🟩🟩🟩');
  assert.equal(linhas[5], '🟨🟩🟦🟪');
});

test('o texto não traz palavra nem tema, só quadrados', () => {
  const jogadas = [j(...G1), j(...G2), j(...G3), j(...G4)];
  const texto = montarTextoCompartilhar({
    titulo: 'Panelinhas', numero: 3, slug: 'panelinhas', linhas: linhasDoCompartilhar({ conteudo: C, jogadas, fim: { codigo: '0', valor: 0 } }),
  });
  for (const p of C.palavras) assert.ok(!texto.includes(p), p);
  for (const g of C.grupos) assert.ok(!texto.includes(g.tema), g.tema);
  assert.match(texto, /^Panelinhas #3\nAchei os 4 grupos sem erro\n🟨🟨🟨🟨\n/);
  assert.match(texto, /\/jogos\/panelinhas\/$/);
});

test('jogada de formato estranho vira linha vazia, sem lançar erro', () => {
  assert.deepEqual(niveisDaJogada(C, null), []);
  assert.deepEqual(niveisDaJogada(C, { palavras: 'x' }), []);
});

test('descrição falada da tentativa', () => {
  assert.equal(resumoDaTentativa([1, 1, 1, 2]), '3 palavras do nível 1 e 1 do nível 2');
  assert.equal(resumoDaTentativa([2, 1, 1, 2]), '2 palavras do nível 1 e 2 do nível 2');
  assert.equal(resumoDaTentativa([4, 3, 2, 1]), '1 palavra do nível 1, 1 do nível 2, 1 do nível 3 e 1 do nível 4');
});

test('rótulos da comunidade e textos aprovados', () => {
  assert.equal(TEXTOS.fatia('0'), 'Sem erro');
  assert.equal(TEXTOS.fatia('1'), '1 erro');
  assert.equal(TEXTOS.fatia('3'), '3 erros');
  assert.equal(TEXTOS.fatia('x'), 'Não fechou');
  assert.equal(TEXTOS.comoJogar.length, 4);
});
