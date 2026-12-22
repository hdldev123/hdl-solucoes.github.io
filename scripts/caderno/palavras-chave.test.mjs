import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENTIDADES, TERMOS_POR_EDITORIA, entidadeNoTexto, palavraChavePrincipal, termosParaPrompt } from './palavras-chave.mjs';

test('há termos para as 8 editorias e games', () => {
  for (const e of ['ia', 'seguranca', 'desenvolvimento', 'nuvem', 'hardware', 'mobile', 'negocios', 'ciencia', 'games']) {
    assert.ok(TERMOS_POR_EDITORIA[e].length >= 4, e);
  }
  assert.equal(ENTIDADES.openai, 'OpenAI');
  assert.equal(ENTIDADES.iphone, 'iPhone');
});

test('palavraChavePrincipal prefere o título, ignora caixa e acento', () => {
  assert.equal(palavraChavePrincipal({ titulo: 'OPENAI lança novo modelo', tags: ['google'] }), 'OpenAI');
  assert.equal(palavraChavePrincipal({ titulo: 'Novo iphone chega ao Brasil' }), 'iPhone');
});

test('palavraChavePrincipal usa tags, depois editoria, depois tecnologia', () => {
  assert.equal(palavraChavePrincipal({ titulo: 'Novo modelo de linguagem', tags: ['openai'] }), 'OpenAI');
  assert.equal(palavraChavePrincipal({ titulo: 'Algo genérico', categoria: 'seguranca' }), 'golpe');
  assert.equal(palavraChavePrincipal({ titulo: 'Algo genérico' }), 'tecnologia');
});

test('palavraChavePrincipal exige palavra inteira e trata "meta" comum', () => {
  assert.equal(palavraChavePrincipal({ titulo: 'Amazonas tem nova meta de energia' }), 'tecnologia');
  assert.equal(palavraChavePrincipal({ titulo: 'Meta anuncia óculos' }), 'Meta');
});

test('termosParaPrompt é compacto e lista as editorias', () => {
  const t = termosParaPrompt();
  assert.match(t, /ia: inteligência artificial, IA, ChatGPT/);
  assert.ok(t.length <= 900);
});

test('"meta" minúscula ou entre pontuação não vira a empresa Meta', () => {
  assert.equal(palavraChavePrincipal({ titulo: 'Governo define meta para IA.' }), 'tecnologia');
  assert.equal(palavraChavePrincipal({ titulo: '"Bater a meta" vira lema' }), 'tecnologia');
  assert.equal(entidadeNoTexto('"Bater a meta" vira lema'), '');
  assert.equal(entidadeNoTexto('Governo define meta para IA.'), '');
});

test('"Meta" no início só conta com verbo de empresa em seguida', () => {
  assert.equal(entidadeNoTexto('Meta lança novo modelo de IA'), 'Meta');
  assert.equal(entidadeNoTexto('Meta de 2027 da Apple é ambiciosa'), 'Apple');
  assert.equal(entidadeNoTexto('Executivos da Meta depõem no Senado.'), 'Meta');
});

test('termosParaPrompt não inclui editorias fora do pipeline de matérias', () => {
  assert.doesNotMatch(termosParaPrompt(), /games:/);
  assert.ok(TERMOS_POR_EDITORIA.games);
});
