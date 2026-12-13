// Texto de compartilhar da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 10.1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { linhasDoCompartilhar } from './compartilhar.js';
import { indiceDoConteudo } from './regras.js';
import { COMUNS } from './comuns.js';
import { dividir, palavrasDe } from './texto.js';
import { TEXTOS, linksDoArtigo, rotuloDaFatia } from './textos.js';
import { montarTextoCompartilhar } from '../diario/compartilhar.js';

const C = { titulo: dividir('Zorbo Alado'), partes: dividir('O zorbo alado vive no mar. O peixe zorbo nada com calma, e o mar é azul.'), pagina: 'Exemplo inventado 9', revid: 9, dataRevisao: '2026-01-01' };

test('vitória: palpites e porcentagem, sem palavra nenhuma', () => {
  const jogadas = ['peixe', 'zorbo', 'alado'];
  const fim = { codigo: '0', valor: 3 };
  const linhas = linhasDoCompartilhar({ conteudo: C, jogadas, fim });
  assert.equal(linhas[0], 'Revelei o título em 3 palpites');
  assert.match(linhas[1], /^Texto revelado: \d+%$/);
  const texto = montarTextoCompartilhar({ titulo: 'Tarja Preta', numero: 7, linhas, slug: 'tarja-preta' });
  assert.ok(texto.startsWith('Tarja Preta #7\n'));
  assert.ok(texto.endsWith('/jogos/tarja-preta/'));
  const corpo = linhas.join('\n').toLowerCase();
  for (const p of [...indiceDoConteudo(C).texto.keys(), ...jogadas]) {
    if (p.length > 3) assert.ok(!corpo.includes(p), `vazou "${p}"`);
  }
});

test('um palpite só usa o singular; desistência e teto dizem que não revelou', () => {
  assert.equal(linhasDoCompartilhar({ conteudo: C, jogadas: ['zorbo'], fim: { codigo: '0', valor: 1 } })[0], 'Revelei o título em 1 palpite');
  const perdeu = linhasDoCompartilhar({ conteudo: C, jogadas: ['peixe', { desistir: true }], fim: { codigo: '14', valor: 401 } });
  assert.equal(perdeu[0], 'Não revelei o título');
  assert.match(perdeu[1], /^Texto revelado: \d+%$/);
});

test('o compartilhar não contém nenhuma palavra do título nem do texto', () => {
  const linhas = linhasDoCompartilhar({ conteudo: C, jogadas: ['peixe', { desistir: true }], fim: { codigo: '14', valor: 401 } }).join(' ').toLowerCase();
  for (const p of palavrasDe(C.titulo)) assert.ok(!linhas.includes(p.toLowerCase()), p);
});

test('rótulos das faixas da comunidade', () => {
  assert.equal(rotuloDaFatia('0'), 'até 10 palpites');
  assert.equal(rotuloDaFatia('1'), 'de 11 a 20');
  assert.equal(rotuloDaFatia('6'), 'de 61 a 80');
  assert.equal(rotuloDaFatia('13'), 'de 301 a 400');
  assert.equal(rotuloDaFatia('14'), 'Não revelou');
  assert.equal(rotuloDaFatia('99'), '99');
});

test('os links do artigo são montados no aparelho, sempre na Wikipédia em português', () => {
  const l = linksDoArtigo({ pagina: 'Rio de Janeiro (cidade)', revid: 123 });
  assert.equal(l.revisao, 'https://pt.wikipedia.org/w/index.php?title=Rio_de_Janeiro_(cidade)&oldid=123');
  assert.ok(l.historico.startsWith('https://pt.wikipedia.org/w/index.php?title='));
  assert.ok(l.historico.endsWith('&action=history'));
  assert.equal(l.licenca, 'https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br');
  const hostil = linksDoArtigo({ pagina: 'a&b=c#d?e "x" <y>', revid: 5 });
  for (const url of [hostil.revisao, hostil.historico]) {
    assert.ok(url.startsWith('https://pt.wikipedia.org/w/index.php?title='));
    assert.equal(new URL(url).origin, 'https://pt.wikipedia.org');
    assert.ok(!/[<>" ]/.test(url));
    assert.equal(new URL(url).searchParams.get('title'), 'a&b=c#d?e_"x"_<y>');
  }
});

test('a porcentagem ignora jogadas que não são palpite e chega a 100% quando tudo foi revelado', () => {
  const todas = [...indiceDoConteudo(C).texto.keys()].filter((f) => !COMUNS.has(f));
  const cheio = linhasDoCompartilhar({ conteudo: C, jogadas: [...todas, { desistir: true }], fim: { codigo: '14', valor: 401 } });
  assert.equal(cheio[1], 'Texto revelado: 100%');
  const vazio = linhasDoCompartilhar({ conteudo: C, jogadas: [{ desistir: true }], fim: { codigo: '14', valor: 401 } });
  assert.equal(vazio[1], 'Texto revelado: 0%');
  assert.equal(TEXTOS.compartilhar.texto(42), 'Texto revelado: 42%');
  assert.equal(TEXTOS.tabuleiro.restam(1), 'Resta 1 palpite.');
  assert.equal(TEXTOS.tabuleiro.restam(20), 'Restam 20 palpites.');
});

// Dicas (docs/jogos/tarja-preta/PLANO-dicas.md, seção 9.2): o compartilhar só conta as dicas, nunca leva o texto delas.
const DICAS = ['Vive em águas rasas.', 'Aparece em lendas antigas.', 'Tem asas e nada.', 'Colorido e raro.', 'Quase um peixe voador.'];
const CD = { ...C, dicas: DICAS };
const LIMPO = (linhas) => linhas.join('\n').toLowerCase();

test('sem dica, as linhas ficam como antes', () => {
  assert.deepEqual(linhasDoCompartilhar({ conteudo: CD, jogadas: ['peixe', 'zorbo', 'alado'], fim: { codigo: '0', valor: 3 } }).slice(0, 1), ['Revelei o título em 3 palpites']);
  assert.equal(linhasDoCompartilhar({ conteudo: CD, jogadas: ['peixe', { desistir: true }], fim: { codigo: '14', valor: 401 } })[0], 'Não revelei o título');
  assert.equal(TEXTOS.compartilhar.perdeu(0), 'Não revelei o título');
});

test('vitória com 1 dica usa o singular e com 2 usa o plural; o valor já traz as dicas', () => {
  const um = linhasDoCompartilhar({ conteudo: CD, jogadas: [{ dica: true }, 'peixe', 'zorbo', 'alado'], fim: { codigo: '0', valor: 8 } });
  assert.equal(um[0], 'Revelei o título em 8 palpites, com 1 dica');
  const dois = linhasDoCompartilhar({ conteudo: CD, jogadas: [{ dica: true }, 'peixe', { dica: true }, 'zorbo', 'alado'], fim: { codigo: '0', valor: 13 } });
  assert.equal(dois[0], 'Revelei o título em 13 palpites, com 2 dicas');
  assert.match(dois[1], /^Texto revelado: \d+%$/);
});

test('derrota com dicas diz quantas foram usadas; vitória com 1 dica fica no singular', () => {
  const um = linhasDoCompartilhar({ conteudo: CD, jogadas: [{ dica: true }, { desistir: true }], fim: { codigo: '14', valor: 401 } });
  assert.equal(um[0], 'Não revelei o título (usei 1 dica)');
  const dois = linhasDoCompartilhar({ conteudo: CD, jogadas: [{ dica: true }, 'peixe', { dica: true }, { desistir: true }], fim: { codigo: '14', valor: 401 } });
  assert.equal(dois[0], 'Não revelei o título (usei 2 dicas)');
  assert.equal(linhasDoCompartilhar({ conteudo: CD, jogadas: [{ dica: true }, 'zorbo'], fim: { codigo: '0', valor: 6 } })[0], 'Revelei o título em 6 palpites, com 1 dica');
});

test('com dicas, o compartilhar não traz título, trecho nem texto de dica', () => {
  const casos = [
    { jogadas: [{ dica: true }, { dica: true }, 'peixe', 'zorbo', 'alado'], fim: { codigo: '0', valor: 13 } },
    { jogadas: [{ dica: true }, { dica: true }, 'peixe', { desistir: true }], fim: { codigo: '14', valor: 401 } },
  ];
  for (const { jogadas, fim } of casos) {
    const corpo = LIMPO(linhasDoCompartilhar({ conteudo: CD, jogadas, fim }));
    for (const p of [...palavrasDe(CD.titulo), ...indiceDoConteudo(CD).texto.keys(), ...jogadas.filter((j) => typeof j === 'string')]) {
      if (p.length > 3) assert.ok(!corpo.includes(p.toLowerCase()), `vazou "${p}"`);
    }
    for (const d of DICAS) assert.ok(!corpo.includes(d.toLowerCase().slice(0, 12)), 'vazou texto de dica');
  }
});

test('textos das dicas na tela', () => {
  assert.equal(TEXTOS.tabuleiro.palpites(37), 'Palpites: 37 de 400');
  assert.equal(TEXTOS.tabuleiro.palpites(47, 2), 'Palpites: 47 de 400 (37 + 10 das dicas)');
  assert.equal(TEXTOS.tabuleiro.dicasTitulo(2), 'Dicas: 2 de 5');
  assert.equal(TEXTOS.tabuleiro.pedirDica, 'Pedir dica (+5 palpites)');
  assert.equal(TEXTOS.avisos.dica(3, 'Texto inventado.'), 'Dica 3 de 5: Texto inventado.');
  assert.equal(TEXTOS.fim.venceu(47, 2), 'Você revelou o título em 47 palpites, com 2 dicas!');
  assert.equal(TEXTOS.fim.venceu(47, 1), 'Você revelou o título em 47 palpites, com 1 dica!');
  assert.equal(TEXTOS.fim.venceu(47), 'Você revelou o título em 47 palpites!');
  assert.equal(TEXTOS.fim.dicasUsadas(2), 'Dicas usadas: 2 de 5 (+10 palpites).');
  assert.equal(TEXTOS.comoJogar.length, 5);
});
