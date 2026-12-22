import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseHash, hashPara, agruparErros, errosSob, secaoDoCaminho, moverItem, removerItem,
  chaveItem, herdarChave, tituloDoItem, formatarTamanho, formatarEspera, validarArquivoMidia,
  rotuloAcao, idDoCampo, igual, formatarData, urlAbsoluta,
} from './logica.js';

test('urlAbsoluta: completa caminhos da loja privada e mantém URLs completas', () => {
  const origem = 'https://www.hdlsolucoes.dev.br';
  assert.equal(urlAbsoluta('/api/cms/midia-arquivo?p=cms%2F1-foto.png', origem), 'https://www.hdlsolucoes.dev.br/api/cms/midia-arquivo?p=cms%2F1-foto.png');
  assert.equal(urlAbsoluta('https://abc.public.blob.vercel-storage.com/cms/1-foto.png', origem), 'https://abc.public.blob.vercel-storage.com/cms/1-foto.png');
  assert.equal(urlAbsoluta('', origem), 'https://www.hdlsolucoes.dev.br/');
});

test('parseHash cobre todas as rotas', () => {
  assert.deepEqual(parseHash(''), { nome: 'inicio', param: null });
  assert.deepEqual(parseHash('#/'), { nome: 'inicio', param: null });
  assert.deepEqual(parseHash('#/conteudo'), { nome: 'conteudo', param: null });
  assert.deepEqual(parseHash('#/editar/hero'), { nome: 'editar', param: 'hero' });
  assert.deepEqual(parseHash('#/revisoes'), { nome: 'revisoes', param: null });
  assert.deepEqual(parseHash('#/revisoes/r_abc'), { nome: 'revisao', param: 'r_abc' });
  assert.equal(parseHash('#/xyz').nome, 'naoEncontrada');
  assert.equal(parseHash('#/editar').nome, 'naoEncontrada');
});

test('hashPara é inverso de parseHash', () => {
  for (const h of ['#/', '#/conta', '#/editar/hero', '#/revisoes/r_x']) {
    const { nome, param } = parseHash(h);
    assert.equal(hashPara(nome, param), h);
  }
});

test('erros por caminho', () => {
  const erros = [
    { caminho: 'menu.itens[0].rotulo', mensagem: 'a' },
    { caminho: 'menu.itens', mensagem: 'b' },
    { caminho: 'hero.titulo', mensagem: 'c' },
    { caminho: 'menu.itensX', mensagem: 'd' },
  ];
  assert.deepEqual(agruparErros(erros)['hero.titulo'], ['c']);
  assert.equal(errosSob(erros, 'menu.itens').length, 2);
  assert.equal(errosSob(erros, 'menu.itens[0]').length, 1);
  assert.equal(secaoDoCaminho('menu.itens[0].rotulo'), 'menu');
  assert.equal(idDoCampo('menu.itens[0].rotulo'), 'adm-f-menu-itens-0-rotulo');
});

test('mover e remover itens sem mutar', () => {
  const l = ['a', 'b', 'c'];
  assert.deepEqual(moverItem(l, 0, 1), ['b', 'a', 'c']);
  assert.deepEqual(moverItem(l, 2, 1), ['a', 'c', 'b']);
  assert.equal(moverItem(l, 0, -1), l);
  assert.equal(moverItem(l, 2, 3), l);
  assert.deepEqual(removerItem(l, 1), ['a', 'c']);
  assert.deepEqual(l, ['a', 'b', 'c']);
});

test('chaves estáveis de itens', () => {
  const a = { x: 1 };
  const b = herdarChave({ x: 2 }, a);
  assert.equal(chaveItem(a), chaveItem(b));
  assert.notEqual(chaveItem({}), chaveItem({}));
});

test('título do item', () => {
  const campo = { rotuloItem: 'Link', campos: [{ chave: 'h', tipo: 'link' }, { chave: 'r', tipo: 'texto' }] };
  assert.equal(tituloDoItem(campo, { r: '  Projetos ' }, 0), 'Projetos');
  assert.equal(tituloDoItem(campo, { r: '' }, 2), 'Link 3');
});

test('formatação e mídia', () => {
  assert.equal(formatarTamanho(512), '512 B');
  assert.equal(formatarTamanho(2048), '2,0 KB');
  assert.equal(formatarEspera(30), '30 segundos');
  assert.equal(formatarEspera(61), '2 minutos');
  assert.notEqual(validarArquivoMidia({ name: 'a.svg', type: 'image/svg+xml', size: 10 }), null);
  assert.notEqual(validarArquivoMidia({ name: 'a.png', type: 'image/png', size: 5 * 1024 * 1024 }), null);
  assert.equal(validarArquivoMidia({ name: 'a.png', type: 'image/png', size: 1000 }), null);
  assert.equal(rotuloAcao('publicar'), 'Publicação');
  assert.equal(rotuloAcao('nova'), 'nova');
  assert.equal(formatarData('lixo'), '—');
  assert.equal(igual({ a: 1 }, { a: 1 }), true);
});
