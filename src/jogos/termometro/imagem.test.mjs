// Imagem 9:16 do Termômetro: frases, texto alternativo e dados. Palavra inventada; o desenho só roda no navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dadosDaImagem, frasesDaImagem, imagemDoResultado, textoAlternativo } from './imagem.js';
import { VALOR_NAO_ACERTOU } from './regras.js';

// Posições inventadas: o id do palpite é o índice; a posição de cada um vem da tabela (id 0 é o acerto).
const POSICOES = [1, 5, 8, 40, 300, 1500, 1800, 4000, 9000, 12000];
const posicaoDe = (id) => POSICOES[id];
const COMUNIDADE = { tipo: 'faixas', total: 40, limites: [5, 10, 15], melhorMenor: true, pessoas: [10, 10, 10, 10] };
const EXTRAS = { sequencia: { atual: 1, melhor: 3 }, comunidade: COMUNIDADE, percentil: 33.3 };
const PALAVRA = 'zorbilho';
const ctx = (ids, dicas, valor) => ({ numero: 18, fim: { codigo: '1', valor }, ids, dicas, posicaoDe, palavra: PALAVRA, alvo: PALAVRA });

test('frasesDaImagem de vitória: sem dica e com dicas', () => {
  const sem = frasesDaImagem({ dicas: 0, venceu: true });
  assert.deepEqual(sem, { eyebrow: 'Acertei a palavra em', apoio: 'sem nenhuma dica', pergunta: 'Você acha a palavra?' });
  assert.equal(frasesDaImagem({ dicas: 1, venceu: true }).apoio, 'com 1 dica');
  assert.equal(frasesDaImagem({ dicas: 3, venceu: true }).apoio, 'com 3 dicas');
});

test('frasesDaImagem de derrota: a palavra escapou', () => {
  const f = frasesDaImagem({ dicas: 2, venceu: false });
  assert.deepEqual(f, { eyebrow: 'A palavra escapou em', apoio: 'e ficou para a próxima', pergunta: 'Você acharia a palavra?' });
});

test('textoAlternativo: vitória com e sem dica e derrota', () => {
  assert.equal(textoAlternativo({ numero: 18, palpites: 7, dicas: 0, venceu: true }), 'Imagem do Termômetro #18: acertei em 7 palpites.');
  assert.equal(textoAlternativo({ numero: 18, palpites: 1, dicas: 1, venceu: true }), 'Imagem do Termômetro #18: acertei em 1 palpite, com 1 dica.');
  assert.equal(textoAlternativo({ numero: 18, palpites: 20, dicas: 2, venceu: false }), 'Imagem do Termômetro #18: não acertei em 20 palpites, com 2 dicas.');
});

test('dadosDaImagem de vitória: palpites, dicas e contagem por temperatura sem o acerto', () => {
  const d = dadosDaImagem(ctx([9, 8, 7, 3, 4, 2, 0], 2, 7), EXTRAS);
  assert.equal(d.venceu, true);
  assert.equal(d.palpites, 7);
  assert.equal(d.dicas, 2);
  assert.equal(d.numero, 18);
  assert.deepEqual(d.contagem, { fervendo: 1, 'muito-quente': 1, quente: 1, morno: 0, frio: 1, gelado: 2 });
  assert.deepEqual(d.sequencia, { atual: 1, melhor: 3 });
  assert.deepEqual(d.comunidade, { valor: '33%', rotulo: 'usaram mais palpites' });
});

test('dadosDaImagem de derrota: venceu falso com valor de não acertou, ausente ou não numérico', () => {
  assert.equal(dadosDaImagem(ctx([8, 9], 0, VALOR_NAO_ACERTOU), EXTRAS).venceu, false);
  assert.equal(dadosDaImagem(ctx([8, 9], 0, null), EXTRAS).venceu, false);
  const d = dadosDaImagem(ctx([], 0, VALOR_NAO_ACERTOU), { ...EXTRAS, percentil: null });
  assert.equal(d.palpites, 0);
  assert.equal(d.comunidade, null);
});

test('sem spoiler: nem os dados nem os textos trazem a palavra do dia nem os ids dos palpites', () => {
  for (const valor of [4, VALOR_NAO_ACERTOU]) {
    const d = dadosDaImagem(ctx([9, 8, 7, 0], 1, valor), EXTRAS);
    const tudo = JSON.stringify(d) + textoAlternativo(d) + JSON.stringify(frasesDaImagem(d));
    assert.ok(!tudo.toLowerCase().includes(PALAVRA));
    assert.deepEqual(Object.keys(d).sort(), ['comunidade', 'contagem', 'dicas', 'numero', 'palpites', 'sequencia', 'venceu']);
  }
});

test('imagemDoResultado devolve gerar e alt, sem chamar o desenho', () => {
  const r = imagemDoResultado(ctx([9, 0], 0, 2), EXTRAS);
  assert.equal(typeof r.gerar, 'function');
  assert.equal(r.alt, 'Imagem do Termômetro #18: acertei em 2 palpites.');
});
