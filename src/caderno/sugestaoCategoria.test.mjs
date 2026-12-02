import test from 'node:test';
import assert from 'node:assert/strict';
import { distancia, montarIndiceSugestao, normalizar, sugerirCategorias } from './sugestaoCategoria.js';

const categorias = [
  { id: 'ia', rotulo: 'Inteligência Artificial', total: 3 },
  { id: 'seguranca', rotulo: 'Segurança', total: 2 },
  { id: 'hardware', rotulo: 'Hardware', total: 1 },
  { id: 'mobile', rotulo: 'Mobile', total: 1 },
  { id: 'negocios', rotulo: 'Negócios & Startups', total: 1 },
  { id: 'ciencia', rotulo: 'Ciência & Espaço', total: 1 },
];

const posts = [
  { categoria: 'ia', titulo: 'OpenAI lança novo modelo do ChatGPT', tags: ['openai'] },
  { categoria: 'ia', titulo: 'Anthropic amplia acesso ao Claude', tags: ['claude'] },
  { categoria: 'ia', titulo: 'Google testa Gemini no Android', tags: ['google'] },
  { categoria: 'seguranca', titulo: 'Vazamento expõe dados de clientes', tags: ['vazamento'] },
  { categoria: 'seguranca', titulo: 'Malware rouba e-mails do Gmail', tags: ['google', 'malware'] },
  { categoria: 'hardware', titulo: 'Nvidia apresenta nova GPU', tags: ['nvidia'] },
  { categoria: 'mobile', titulo: 'Google atualiza o Android', tags: ['android', 'google'] },
  { categoria: 'negocios', titulo: 'Startup capta aporte milionário', tags: ['startup'] },
  { categoria: 'ciencia', titulo: 'SpaceX lança novo foguete', tags: ['spacex'] },
];

const indice = montarIndiceSugestao(categorias, posts);
const primeira = (texto) => sugerirCategorias(indice, texto)[0];

test('normalizar remove acentos, pontuação e espaços extras', () => {
  assert.equal(normalizar('  Ciência & Espaço! '), 'ciencia espaco');
  assert.equal(normalizar(null), '');
});

test('distancia de Levenshtein com corte', () => {
  assert.equal(distancia('seguransa', 'seguranca'), 1);
  assert.equal(distancia('abc', 'abcdef'), 3);
});

test('nome da categoria abre a categoria', () => {
  const s = primeira('hard');
  assert.equal(s.categoria.id, 'hardware');
  assert.equal(s.acao, 'categoria');
});

test('tolera erro de digitação no nome', () => {
  const s = primeira('seguransa');
  assert.equal(s.categoria.id, 'seguranca');
});

test('palavra-chave aponta a categoria e sugere buscar nela', () => {
  const s = primeira('chatgpt');
  assert.equal(s.categoria.id, 'ia');
  assert.equal(s.acao, 'buscar');
  assert.equal(s.acertos, 1);
});

test('prefixo digitado casa com palavras das notícias', () => {
  const s = primeira('vazam');
  assert.equal(s.categoria.id, 'seguranca');
});

test('termo presente em várias categorias traz mais de uma sugestão', () => {
  const ids = sugerirCategorias(indice, 'google').map((s) => s.categoria.id);
  assert.ok(ids.length >= 2);
  assert.ok(ids.includes('mobile'));
  assert.ok(ids.includes('seguranca'));
});

test('respeita o limite e ignora texto vazio ou só stopwords', () => {
  assert.ok(sugerirCategorias(indice, 'google', { limite: 1 }).length <= 1);
  assert.deepEqual(sugerirCategorias(indice, ''), []);
  assert.deepEqual(sugerirCategorias(indice, 'de da'), []);
});

test('termo sem relação não sugere nada', () => {
  assert.deepEqual(sugerirCategorias(indice, 'xyzwq'), []);
});
