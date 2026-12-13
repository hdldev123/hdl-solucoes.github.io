// Peças puras da tela de Colmeia (docs/jogos/colmeia/PLANO.md, seção 9). Conteúdo inventado e pequeno, sem relação com dia real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITES, NIVEIS, conteudoValido } from './regras.js';
import {
  acrescentarLetra, achadasEmOrdem, apagarUltima, ehVitoria, embaralharFora, formatarPontos, letrasDaPalavra, letrasDeFora,
  lerTecla, listaDoFim, progressoDoNivel, textoDaFalta,
} from './tela.js';
import { LINKS, TEXTOS, formatarPalavras, mensagemDaTentativa, rotuloDaFatia, textoDaAcao } from './textos.js';

// 7 letras inventadas, a central é "a"; pontos: 1 + 14 (pangrama) + 5 + 1 = 21.
const C = Object.freeze({ letras: 'abcdefg', centro: 'a', palavras: ['abcd', 'cabdefg', 'dagge', 'fagd'] });

/** Gerador pseudoaleatório fixo, para o teste não depender do acaso. */
function sequencia(valores) {
  let i = 0;
  return () => valores[i++ % valores.length];
}

test('o conteúdo de teste é válido', () => {
  assert.ok(conteudoValido(C));
});

test('as 6 letras de fora saem em ordem alfabética, sem a central', () => {
  assert.deepEqual(letrasDeFora(C), ['b', 'c', 'd', 'e', 'f', 'g']);
});

test('embaralhar só muda a ordem: mesmas 6 letras, sempre numa ordem diferente', () => {
  const fora = letrasDeFora(C);
  for (const v of [[0], [0.99], [0.5, 0.1, 0.9], [0.3]]) {
    const nova = embaralharFora(fora, sequencia(v));
    assert.deepEqual([...nova].sort(), fora);
    assert.notDeepEqual(nova, fora);
  }
  assert.deepEqual(embaralharFora(fora, sequencia([0.5, 0.2, 0.7, 0.1])), embaralharFora(fora, sequencia([0.5, 0.2, 0.7, 0.1])));
  assert.deepEqual(fora, ['b', 'c', 'd', 'e', 'f', 'g']);
});

test('teclado: letra sem acento, Backspace, Enter e Espaço; o resto é ignorado', () => {
  assert.deepEqual(lerTecla('a'), { tipo: 'letra', letra: 'a' });
  assert.deepEqual(lerTecla('A'), { tipo: 'letra', letra: 'a' });
  assert.deepEqual(lerTecla('é'), { tipo: 'letra', letra: 'e' });
  assert.deepEqual(lerTecla('Ç'), { tipo: 'letra', letra: 'c' });
  assert.deepEqual(lerTecla('Backspace'), { tipo: 'apagar' });
  assert.deepEqual(lerTecla('Enter'), { tipo: 'enviar' });
  assert.deepEqual(lerTecla(' '), { tipo: 'embaralhar' });
  for (const t of ['Dead', 'Shift', 'Tab', 'Escape', 'ArrowLeft', '1', '-', '.', '', 'ab']) assert.deepEqual(lerTecla(t), { tipo: 'ignorar' }, t);
});

test('acrescentar letra: só as da colmeia, sem acento, com teto de tamanho', () => {
  assert.deepEqual(acrescentarLetra('ab', 'c', C), { texto: 'abc', aviso: null });
  assert.deepEqual(acrescentarLetra('ab', 'É', C), { texto: 'abe', aviso: null });
  assert.deepEqual(acrescentarLetra('ab', 'h', C), { texto: 'ab', aviso: 'letra_fora' });
  assert.deepEqual(acrescentarLetra('ab', 'k', C), { texto: 'ab', aviso: 'letra_fora' });
  assert.deepEqual(acrescentarLetra('ab', '1', C), { texto: 'ab', aviso: 'letra_fora' });
  const cheio = 'a'.repeat(40);
  assert.deepEqual(acrescentarLetra(cheio, 'a', C), { texto: cheio, aviso: null });
});

test('apagar e montar a palavra com a central marcada', () => {
  assert.equal(apagarUltima('abc'), 'ab');
  assert.equal(apagarUltima(''), '');
  assert.deepEqual(letrasDaPalavra('bad', 'a'), [
    { letra: 'b', central: false },
    { letra: 'a', central: true },
    { letra: 'd', central: false },
  ]);
  assert.deepEqual(letrasDaPalavra('', 'a'), []);
});

test('as palavras achadas saem na ordem da lista do dia (alfabética)', () => {
  assert.deepEqual(achadasEmOrdem({ achadas: [3, 0, 2] }), [0, 2, 3]);
});

test('pontos no singular e no plural', () => {
  assert.equal(formatarPontos(1), '1 ponto');
  assert.equal(formatarPontos(0), '0 pontos');
  assert.equal(formatarPontos(38), '38 pontos');
  assert.equal(formatarPalavras(1), '1 palavra');
});

test('barra de nível: nível, pontos e quanto falta para o próximo', () => {
  const vazio = progressoDoNivel(C, { achadas: [] });
  assert.equal(vazio.nome, 'Começando');
  assert.equal(vazio.textoPontos, '0 pontos');
  assert.equal(vazio.largura, 0);
  assert.equal(textoDaFalta(vazio), 'falta 1 para Bom começo');

  const pangrama = progressoDoNivel(C, { achadas: [1] });
  assert.equal(pangrama.percentual, 66);
  assert.equal(pangrama.nome, 'Incrível');
  assert.equal(pangrama.textoPontos, '14 pontos');
  assert.equal(textoDaFalta(pangrama), 'falta 1 para Genial');

  const quase = progressoDoNivel(C, { achadas: [0, 2] });
  assert.equal(quase.nome, 'Muito bom');
  assert.equal(textoDaFalta(quase), 'faltam 3 para Ótimo');

  const tudo = progressoDoNivel(C, { achadas: [0, 1, 2, 3] });
  assert.equal(tudo.nome, 'Rainha');
  assert.equal(tudo.largura, 100);
  assert.equal(textoDaFalta(tudo), 'Nível máximo');
  assert.equal(tudo.marcas.length, NIVEIS.length - 1);
});

test('mensagens das tentativas recusadas, como na tabela do plano', () => {
  assert.equal(mensagemDaTentativa('curta', 'a'), 'Use pelo menos 4 letras.');
  assert.equal(mensagemDaTentativa('letra_fora', 'a'), 'Use só as letras da colmeia.');
  assert.equal(mensagemDaTentativa('sem_centro', 'a'), 'Use a letra central (A).');
  assert.equal(mensagemDaTentativa('nao_esta', 'a'), 'Essa palavra não está na lista de hoje.');
  assert.equal(mensagemDaTentativa('repetida', 'a'), 'Você já achou essa palavra.');
  assert.equal(mensagemDaTentativa('conteudo_invalido', 'a'), TEXTOS.erros.generico);
});

test('texto da ação: achou, pangrama, novo nível, rainha e encerrou', () => {
  const um = (achadas, acao, jogadas = achadas.map(() => 0)) => textoDaAcao(acao, { conteudo: C, estado: { achadas }, jogadas });
  // 1 ponto leva de 0% a 4%: sobe de Começando para Bom começo.
  assert.equal(um([0], 'achou', [0, 0]), 'Boa! +1 ponto. Você chegou ao nível Bom começo.');
  // Pangrama de 14 pontos, de Bom começo (4%) a Genial (71%).
  assert.equal(um([0, 1], 'pangrama', [0, 0]), 'Pangrama! +14 pontos. Você chegou ao nível Genial.');
  // Sem mudar de nível, só os pontos: com 6 palavras de 4 letras e 1 pangrama (20 pontos), de 15% a 20% fica em Firme.
  const D = { letras: 'abcdefg', centro: 'a', palavras: ['abcd', 'abce', 'abcf', 'abcg', 'abde', 'abdf', 'cabdefg'] };
  assert.equal(textoDaAcao('achou', { conteudo: D, estado: { achadas: [0, 1, 2, 3] }, jogadas: [0, 0, 0, 0] }), 'Boa! +1 ponto.');
  assert.equal(um([0, 1, 2, 3], 'rainha', [0, 0, 0, 0]), 'Rainha! Você achou todas as palavras de hoje.');
  assert.equal(um([0, 1], 'encerrou', [0, 0]), 'Dia encerrado no nível Genial.');
  assert.equal(um([0], 'qualquer', [0]), '');
});

test('texto da ação alterna um espaço invisível para o leitor de tela repetir uma mensagem igual', () => {
  const a = textoDaAcao('achou', { conteudo: C, estado: { achadas: [2, 0] }, jogadas: [2] });
  const b = textoDaAcao('achou', { conteudo: C, estado: { achadas: [2, 0] }, jogadas: [2, 0] });
  assert.notEqual(a, b);
  assert.equal(a.trim(), b.trim());
});

test('rótulos da comunidade: uma faixa por nível', () => {
  assert.equal(LIMITES.length + 1, NIVEIS.length);
  for (let i = 0; i < NIVEIS.length; i++) assert.equal(rotuloDaFatia(String(i)), NIVEIS[i].nome);
  assert.equal(rotuloDaFatia('0'), 'Começando');
  assert.equal(rotuloDaFatia('9'), 'Rainha');
  assert.equal(rotuloDaFatia('10'), '');
  assert.equal(rotuloDaFatia('x'), '');
  assert.equal(rotuloDaFatia('-1'), '');
});

test('lista do fim: achadas e não achadas, com o pangrama marcado', () => {
  const lista = listaDoFim(C, { achadas: [1, 3] });
  assert.deepEqual(lista.map((p) => p.achou), [false, true, false, true]);
  assert.deepEqual(lista.map((p) => p.pangrama), [false, true, false, false]);
  assert.deepEqual(lista.map((p) => p.palavra), C.palavras);
  assert.deepEqual(listaDoFim({ letras: 'zz', centro: 'z', palavras: [] }, { achadas: [] }), []);
});

test('textos aprovados: como jogar com 5 itens, vitória em todo fim', () => {
  assert.equal(TEXTOS.comoJogar.length, 5);
  assert.equal(TEXTOS.tabuleiro.encerrarPergunta, 'Encerrar a partida de hoje? Você não vai poder achar mais palavras hoje, e sua pontuação vai para a comunidade.');
  assert.equal(TEXTOS.tabuleiro.encerrar, 'Encerrar o dia');
  assert.equal(TEXTOS.tabuleiro.letra('e'), 'Letra E');
  assert.equal(TEXTOS.tabuleiro.letraCentral('a'), 'Letra central A');
  assert.equal(TEXTOS.tabuleiro.verAchadas(7), 'Ver as 7 palavras');
  assert.equal(TEXTOS.tabuleiro.achadas(3), 'Palavras achadas: 3');
  assert.equal(ehVitoria({ codigo: '0', valor: 0 }), true);
  assert.equal(ehVitoria({ codigo: '9', valor: 100 }), true);
});

test('fim: textos de nível, pontos, contagens e créditos com as duas licenças', () => {
  assert.equal(TEXTOS.fim.nivel('Ótimo'), 'Nível Ótimo');
  assert.equal(TEXTOS.fim.pontos(38, 208, 18), '38 de 208 pontos (18%)');
  assert.equal(TEXTOS.fim.achou(28, 43), 'Você achou 28 de 43 palavras');
  assert.equal(TEXTOS.fim.pangramas(1, 2), 'Pangramas: 1 de 2');
  const creditos = Object.values(TEXTOS.creditos).join(' ');
  for (const trecho of ['Copyright (c) 2023 Lucelene Lopes', 'MIT', 'CC BY 4.0', 'Hartmann et al., 2017', 'algoritmo']) assert.ok(creditos.includes(trecho), trecho);
  for (const url of Object.values(LINKS)) assert.ok(url.startsWith('https://'), url);
  assert.equal(Object.keys(LINKS).length, 4);
});
