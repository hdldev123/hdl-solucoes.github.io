import test from 'node:test';
import assert from 'node:assert/strict';
import { linkComUtm, capaInstagram, maisRecentes, filtrarNoticias } from './linksBio.js';

test('linkComUtm monta o link da matéria com UTM do Instagram', () => {
  assert.equal(
    linkComUtm('novo-modelo-20261125'),
    '/caderno/novo-modelo-20261125/?utm_source=instagram&utm_medium=bio&utm_campaign=caderno',
  );
});

test('capaInstagram aponta para o slide 1 do carrossel', () => {
  assert.equal(capaInstagram('abc-123'), '/api/caderno/ig/abc-123.1.jpg');
});

test('maisRecentes ordena do mais novo ao mais antigo e limita', () => {
  const posts = [
    { slug: 'a', publicadoEm: '2026-12-01T10:00:00Z' },
    { slug: 'c', publicadoEm: '2026-12-03T10:00:00Z' },
    { slug: 'b', publicadoEm: '2026-12-02T10:00:00Z' },
  ];
  assert.deepEqual(maisRecentes(posts, 2).map((p) => p.slug), ['c', 'b']);
});

test('filtrarNoticias ignora acentos e caixa, busca título e subtítulo', () => {
  const posts = [
    { slug: 'a', titulo: 'Segurança no Pix', subtitulo: '' },
    { slug: 'b', titulo: 'Novo chip', subtitulo: 'Arquitetura inédita' },
  ];
  assert.deepEqual(filtrarNoticias(posts, 'SEGURANCA').map((p) => p.slug), ['a']);
  assert.deepEqual(filtrarNoticias(posts, 'inedita').map((p) => p.slug), ['b']);
  assert.equal(filtrarNoticias(posts, '  ').length, 2);
  assert.equal(filtrarNoticias(posts, 'zzz').length, 0);
});
