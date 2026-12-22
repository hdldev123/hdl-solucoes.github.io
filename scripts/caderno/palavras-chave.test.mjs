import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENTIDADES, TERMOS_POR_EDITORIA, palavraChavePrincipal, termosParaPrompt } from './palavras-chave.mjs';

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
