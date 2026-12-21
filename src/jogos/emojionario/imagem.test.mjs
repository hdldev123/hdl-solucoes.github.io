// Imagem 9:16 do Emojionário: frases, texto alternativo e dados. Resposta inventada; o desenho só roda no navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dadosDaImagem, frasesDaImagem, imagemDoResultado, textoAlternativo } from './imagem.js';

const COMUNIDADE = { tipo: 'categorias', total: 40, codigos: ['1', '2', '3', 'x'], pessoas: [10, 10, 10, 10] };
const EXTRAS = { sequencia: { atual: 1, melhor: 2 }, comunidade: COMUNIDADE, percentil: null };
const RESPOSTA = 'Zorbolino Fantasma';
const ctx = (codigo) => ({ numero: 12, conteudo: { resposta: RESPOSTA, emojis: '🦄🧩' }, jogadas: ['a', 'b'], fim: { codigo, valor: codigo === 'x' ? null : Number(codigo) } });

test('acerto de primeira: frase de primeira e sem descartar opção', () => {
  const f = frasesDaImagem({ codigo: '1' });
  assert.equal(f.eyebrow, 'Acertei de primeira');
  assert.equal(f.apoio, 'Sem descartar nenhuma opção.');
  assert.equal(f.pergunta, 'Você decifra os emojis?');
});

test('acerto no 2º e no 3º palpite: conta os erros no singular e no plural', () => {
  assert.deepEqual([frasesDaImagem({ codigo: '2' }).eyebrow, frasesDaImagem({ codigo: '2' }).apoio], ['Acertei no 2º palpite', '1 erro antes de acertar.']);
  assert.deepEqual([frasesDaImagem({ codigo: '3' }).eyebrow, frasesDaImagem({ codigo: '3' }).apoio], ['Acertei no 3º palpite', '2 erros antes de acertar.']);
});

test('derrota: os emojis venceram', () => {
  const f = frasesDaImagem({ codigo: 'x' });
  assert.equal(f.eyebrow, 'Os emojis me venceram');
  assert.equal(f.apoio, 'Três erros e a rodada acabou.');
});

test('textoAlternativo para cada resultado', () => {
  assert.equal(textoAlternativo({ numero: 12, codigo: '1' }), 'Imagem do Emojionário #12: acertei de primeira.');
  assert.equal(textoAlternativo({ numero: 12, codigo: '3' }), 'Imagem do Emojionário #12: acertei no 3º palpite.');
  assert.equal(textoAlternativo({ numero: 12, codigo: 'x' }), 'Imagem do Emojionário #12: não acertei.');
});

test('dadosDaImagem leva só número, código, sequência e comunidade', () => {
  const d = dadosDaImagem(ctx('2'), EXTRAS);
  assert.deepEqual(d, { numero: 12, codigo: '2', sequencia: { atual: 1, melhor: 2 }, comunidade: { valor: '75%', rotulo: 'acertaram hoje' } });
  assert.equal(dadosDaImagem(ctx('x'), { ...EXTRAS, comunidade: null }).comunidade, null);
});

test('sem spoiler: nem os dados nem os textos trazem a resposta nem os emojis do dia', () => {
  for (const codigo of ['1', '2', '3', 'x']) {
    const d = dadosDaImagem(ctx(codigo), EXTRAS);
    const tudo = JSON.stringify(d) + textoAlternativo(d) + JSON.stringify(frasesDaImagem(d));
    assert.ok(!tudo.toLowerCase().includes('zorbolino'));
    assert.ok(!tudo.includes('🦄') && !tudo.includes('🧩'));
  }
});

test('imagemDoResultado devolve gerar e alt, sem chamar o desenho', () => {
  const r = imagemDoResultado(ctx('3'), EXTRAS);
  assert.equal(typeof r.gerar, 'function');
  assert.equal(r.alt, 'Imagem do Emojionário #12: acertei no 3º palpite.');
});
