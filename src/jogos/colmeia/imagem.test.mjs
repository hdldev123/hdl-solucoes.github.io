// Imagem 9:16 da Colmeia: frases, texto alternativo e dados. Letras e palavras inventadas; o desenho só roda no navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dadosDaImagem, frasesDaImagem, imagemDoResultado, textoAlternativo } from './imagem.js';
import { NIVEIS, resumoDaPartida } from './regras.js';

const PALAVRAS = ['cadefgo', 'café', 'fogaça', 'gado'];
const CONTEUDO = { versao: 1, letras: 'acdefgo', centro: 'a', palavras: PALAVRAS };
const COMUNIDADE = { tipo: 'faixas', total: 25, limites: [1, 4, 7], melhorMenor: false, pessoas: [10, 5, 5, 5] };
const EXTRAS = { sequencia: { atual: 6, melhor: 8 }, comunidade: COMUNIDADE, percentil: 55.6 };
const ctx = (achadas) => ({ numero: 30, conteudo: CONTEUDO, estado: { achadas } });

test('frasesDaImagem sem pangrama: só a contagem de palavras, no singular e no plural', () => {
  assert.equal(frasesDaImagem({ achadas: 1, pangramas: 0 }).apoio, '1 palavra');
  assert.equal(frasesDaImagem({ achadas: 12, pangramas: 0 }).apoio, '12 palavras');
});

test('frasesDaImagem com pangrama: a contagem leva os pangramas', () => {
  const f = frasesDaImagem({ achadas: 9, pangramas: 1 });
  assert.equal(f.eyebrow, 'Cheguei ao nível');
  assert.equal(f.apoio, '9 palavras · 1 pangrama');
  assert.equal(f.pergunta, 'Quantas palavras você acha?');
  assert.equal(frasesDaImagem({ achadas: 9, pangramas: 2 }).apoio, '9 palavras · 2 pangramas');
});

test('textoAlternativo traz nível, percentual e palavras achadas', () => {
  assert.equal(textoAlternativo({ numero: 30, nivelNome: 'Zangão', percentual: 42, achadas: 1 }), 'Imagem de Colmeia #30: nível Zangão, 42%, 1 palavra.');
  assert.equal(textoAlternativo({ numero: 30, nivelNome: 'Rainha', percentual: 100, achadas: 20 }), 'Imagem de Colmeia #30: nível Rainha, 100%, 20 palavras.');
});

test('dadosDaImagem acompanha o resumo da partida', () => {
  const r = resumoDaPartida(CONTEUDO, { achadas: [0, 1] });
  const d = dadosDaImagem(ctx([0, 1]), EXTRAS);
  assert.equal(d.numero, 30);
  assert.equal(d.nivelIndice, r.nivel.indice);
  assert.equal(d.nivelNome, r.nivel.nome);
  assert.equal(d.percentual, r.percentual);
  assert.equal(d.achadas, 2);
  assert.equal(d.pangramas, 1);
  assert.deepEqual(d.sequencia, { atual: 6, melhor: 8 });
  assert.deepEqual(d.comunidade, { valor: '56%', rotulo: 'ficaram abaixo de você' });
});

test('dadosDaImagem sem nenhuma palavra: zero achadas e primeiro nível', () => {
  const d = dadosDaImagem(ctx([]), { ...EXTRAS, percentil: null });
  assert.equal(d.achadas, 0);
  assert.equal(d.pangramas, 0);
  assert.equal(d.percentual, 0);
  assert.equal(d.nivelNome, NIVEIS[0].nome);
  assert.equal(d.comunidade, null);
});

test('dadosDaImagem com tudo achado: 100% e o último nível', () => {
  const d = dadosDaImagem(ctx([0, 1, 2, 3]), EXTRAS);
  assert.equal(d.percentual, 100);
  assert.equal(d.nivelNome, NIVEIS[NIVEIS.length - 1].nome);
  assert.equal(d.achadas, 4);
});

test('sem spoiler: nem os dados nem os textos trazem palavra, letra ou lista de palavras do dia', () => {
  for (const achadas of [[], [0, 1], [0, 1, 2, 3]]) {
    const d = dadosDaImagem(ctx(achadas), EXTRAS);
    const tudo = JSON.stringify(d) + textoAlternativo(d) + JSON.stringify(frasesDaImagem(d));
    for (const p of PALAVRAS) assert.ok(!tudo.includes(p), p);
    assert.ok(!tudo.includes('acdefgo'));
    assert.ok(!tudo.includes('letras') && !tudo.includes('centro'));
  }
});

test('imagemDoResultado devolve gerar e alt, sem chamar o desenho', () => {
  const r = imagemDoResultado(ctx([0]), EXTRAS);
  assert.equal(typeof r.gerar, 'function');
  assert.match(r.alt, /^Imagem de Colmeia #30: nível .+, \d+%, 1 palavra\.$/);
});
