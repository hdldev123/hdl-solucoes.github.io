import test from 'node:test';
import assert from 'node:assert/strict';
import { urlSeguirInstagram, PERFIL_INSTAGRAM } from './linkInstagram.js';

test('link do artigo leva ao perfil com UTMs de site/artigo/caderno', () => {
  assert.equal(urlSeguirInstagram(), 'https://www.instagram.com/hdlsolucoes/?utm_source=site&utm_medium=artigo&utm_campaign=caderno');
});

test('link aceita outra origem e mantém o perfil', () => {
  const u = new URL(urlSeguirInstagram('newsletter', 'email'));
  assert.equal(`${u.origin}${u.pathname}`, PERFIL_INSTAGRAM);
  assert.equal(u.searchParams.get('utm_medium'), 'email');
});
