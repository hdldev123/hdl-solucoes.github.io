import test from 'node:test';
import assert from 'node:assert/strict';
import { prepararEvento, traduzir } from './avisos.js';

const evento = (tags, type, value, resto = {}) => prepararEvento({ level: 'error', tags, exception: { values: [{ type, value }] }, ...resto });

test('traduz as mensagens comuns dos navegadores e do Node e guarda a original', () => {
  const casos = [
    ['TypeError', "Cannot read properties of undefined (reading 'titulo')", 'O código tentou ler "titulo" de um dado que não existe (undefined)'],
    ['TypeError', "undefined is not an object (evaluating 'post.titulo')", 'O código tentou usar um dado que não existe (post.titulo)'],
    ['TypeError', 'can\'t access property "titulo", post is undefined', 'O código tentou ler "titulo" de um dado que não existe (undefined)'],
    ['TypeError', 'x.map is not a function', 'O código chamou "x.map" como função, mas não é uma'],
    ['ReferenceError', 'grecaptcha is not defined', 'O código usou "grecaptcha", que não foi definido'],
    ['ReferenceError', "Can't find variable: grecaptcha", 'O código usou "grecaptcha", que não foi definido'],
    ['TypeError', 'Failed to fetch dynamically imported module: https://hdl.dev/assets/a.js', 'Uma parte do site não carregou'],
    ['SyntaxError', '[conteúdo] is not valid JSON', 'A resposta veio em um formato que o código não consegue ler'],
    ['UpstashError', 'ERR max requests limit exceeded. Limit: 500000', 'O limite de uso do Redis (Upstash) acabou'],
    ['TypeError', 'fetch failed', 'Não foi possível conectar ao serviço'],
    ['RangeError', 'Invalid array length', 'Um valor ficou fora do limite aceito'],
    ['Error', 'Something odd at x.com', 'Erro inesperado'],
  ];
  for (const [tipo, original, texto] of casos) assert.deepEqual(traduzir(tipo, original), { texto, original });
});

test('mensagem que já está em português fica como está', () => {
  assert.deepEqual(traduzir('Error', 'GitHub respondeu 401 ao disparar caderno-hdl.yml'), { texto: 'GitHub respondeu 401 ao disparar caderno-hdl.yml' });
});

test('texto escrito pelo site nunca é traduzido', () => {
  const texto = 'O servidor demorou demais (HTTP 504): timeout';
  assert.deepEqual(traduzir('Aviso', texto), { texto });
});

test('erro de página: título com a área, mensagem em português e resumo', () => {
  const e = evento({ parte: 'navegador', pagina: '/jogos/colmeia/' }, 'TypeError', 'x is not a function');
  assert.equal(e.exception.values[0].type, '[Site] Jogos');
  assert.equal(e.exception.values[0].value, 'O código chamou "x" como função, mas não é uma (mensagem original: x is not a function)');
  assert.deepEqual(e.tags, { parte: 'navegador', pagina: '/jogos/colmeia/', area: 'Jogos', tipo_tecnico: 'TypeError' });
  assert.deepEqual(Object.keys(e.contexts.Resumo), ['O que aconteceu', 'Onde', 'Impacto', 'O que fazer', 'Mensagem original']);
  assert.equal(e.contexts.Resumo['Mensagem original'], 'TypeError: x is not a function');
  assert.match(e.contexts.Resumo.Onde, /\/jogos\/colmeia\//);
});

test('o lugar vem da origem mais específica; origem sem cadastro ainda é legível', () => {
  const titulo = (tags) => evento(tags, 'Error', 'x').exception.values[0].type;
  assert.equal(titulo({ parte: 'navegador', pagina: '/' }), '[Site] Página inicial');
  assert.equal(titulo({ parte: 'navegador', pagina: '/', origem: 'contato' }), '[Site] Formulário de contato');
  assert.equal(titulo({ parte: 'api', origem: 'caderno:newsletter' }), '[API] Inscrição na newsletter');
  assert.equal(titulo({ parte: 'api', origem: 'caderno:newsletter-preferencias-ler' }), '[API] Preferências da newsletter');
  assert.equal(titulo({ parte: 'api', origem: 'cms:rascunho' }), '[API] Painel de edição');
  assert.equal(titulo({ parte: 'robos', origem: 'robo:caderno-coleta' }), '[Robô] Coleta de notícias');
  assert.equal(titulo({ parte: 'api', origem: 'nova' }), '[API] nova');
});

test('a orientação combina com a falha', () => {
  const oQueFazer = (tags, msg) => evento({ parte: 'api', origem: 'caderno:voz', ...tags }, 'Error', msg).contexts.Resumo['O que fazer'];
  assert.match(oQueFazer({}, 'BREVO_API_KEY ausente: sem inscrições.'), /variável de ambiente/);
  assert.match(oQueFazer({ status: 401 }, 'Brevo recusou'), /chave do serviço/);
  assert.match(oQueFazer({}, 'Falha ao gerar o áudio. (HTTP 429)'), /limite de uso/);
  assert.match(oQueFazer({}, 'Falha ao gerar o áudio. (HTTP 503)'), /fora do ar/);
  assert.match(oQueFazer({}, 'algo'), /stack trace/);
  assert.match(oQueFazer({}, 'BREVO_API_KEY ausente: o formulário de contato não envia mensagens.'), /variável de ambiente/);
  assert.match(oQueFazer({}, 'O formulário de contato passou do limite de 60 mensagens por dia.'), /limite de uso/);
  assert.match(oQueFazer({}, 'O Brevo recusou o cadastro (HTTP 400) no formulário de contato.'), /segue por e-mail/);
});

test('só o erro avisado ganha o título; as causas mantêm o tipo', () => {
  const e = prepararEvento({ tags: { parte: 'api', origem: 'cms' }, exception: { values: [{ type: 'RangeError', value: 'a' }, { type: 'Error', value: 'b' }] } });
  assert.deepEqual(e.exception.values.map((x) => x.type), ['RangeError', '[API] Painel de edição']);
});

test('o log vai limpo e só com as últimas linhas', () => {
  const registro = [...Array.from({ length: 40 }, (_, i) => `linha ${i}`), 'enviado para ana@hdl.dev'];
  const linhas = Object.values(evento({ parte: 'robos', origem: 'robo:x' }, 'Error', 'x', { extra: { registro, outro: 'y' } }).contexts['Últimas linhas do log']);
  assert.equal(linhas.length, 25);
  assert.equal(linhas.at(-1), 'enviado para [e-mail]');
});
