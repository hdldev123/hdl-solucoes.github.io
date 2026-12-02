import test from 'node:test';
import assert from 'node:assert/strict';
import {
  notaRelevancia, zonaDe, normalizarPreferencias, passaNoFiltro, pausado, fimDaPausa, diaBRT,
  simularFiltro, registrarDesinteresse, paraAtributos, deAtributos, IDS_ASSUNTOS, NIVEL_PADRAO,
} from './relevancia.js';

test('notaRelevancia interpola as âncoras e respeita os limites', () => {
  assert.equal(notaRelevancia({ destaque: 3 }), 0);
  assert.equal(notaRelevancia({ destaque: 10.6 }), 50);
  assert.equal(notaRelevancia({ destaque: 12.9 }), 75);
  assert.equal(notaRelevancia({ destaque: 40 }), 100);
  assert.equal(notaRelevancia({}), 0);
  assert.equal(notaRelevancia({ destaque: 3, relevancia: 88.4 }), 88);
  const a = notaRelevancia({ destaque: 11 });
  const b = notaRelevancia({ destaque: 12 });
  assert.ok(a > 50 && b > a && b < 75);
});

test('zonaDe usa os limites inclusivos', () => {
  assert.equal(zonaDe(0).nome, 'Tudo');
  assert.equal(zonaDe(33).nome, 'Tudo');
  assert.equal(zonaDe(34).nome, 'Relevante');
  assert.equal(zonaDe(67).nome, 'Muda o jogo');
});

test('normalizarPreferencias aceita formulário, texto do Brevo e lixo', () => {
  const p = normalizarPreferencias({ nivel: '72.6', assuntos: 'ia, seguranca,xyz', mensal: 'nao', pausaAte: '2026-12-15', desinteresse: '{"hardware":2,"xyz":5}' });
  assert.deepEqual(p, { nivel: 73, assuntos: ['ia', 'seguranca'], mensal: false, pausaAte: '2026-12-15', desinteresse: { hardware: 2 } });
  const vazio = normalizarPreferencias({ nivel: 500, assuntos: [], pausaAte: '15/12', desinteresse: 'não é json' });
  assert.equal(vazio.nivel, 100);
  assert.deepEqual(vazio.assuntos, IDS_ASSUNTOS);
  assert.equal(vazio.mensal, true);
  assert.equal(vazio.pausaAte, '');
  assert.deepEqual(vazio.desinteresse, {});
  assert.equal(normalizarPreferencias({}).nivel, NIVEL_PADRAO);
  assert.equal(normalizarPreferencias({ nivel: 0 }).nivel, 0);
});

test('assinante legado (sem atributos) recebe tudo; novo usa o padrão', () => {
  assert.equal(deAtributos({}).nivel, 0);
  const prefs = normalizarPreferencias({ nivel: 40, assuntos: ['ia'], mensal: false });
  assert.deepEqual(deAtributos(paraAtributos(prefs)), prefs);
});

test('passaNoFiltro exige nota e assunto', () => {
  const prefs = normalizarPreferencias({ nivel: 50, assuntos: ['ia'] });
  assert.equal(passaNoFiltro({ destaque: 12, categoria: 'ia' }, prefs), true);
  assert.equal(passaNoFiltro({ destaque: 9, categoria: 'ia' }, prefs), false);
  assert.equal(passaNoFiltro({ destaque: 20, categoria: 'hardware' }, prefs), false);
});

test('pausa de 14 dias conta o dia de hoje em BRT', () => {
  const agora = new Date('2026-12-02T02:00:00Z'); // ainda 01/12 em Brasília
  assert.equal(diaBRT(agora), '2026-12-01');
  const fim = fimDaPausa(agora);
  assert.equal(fim, '2026-12-14');
  const prefs = normalizarPreferencias({ pausaAte: fim });
  assert.equal(pausado(prefs, new Date('2026-12-14T23:00:00Z')), true); // 14/12 20h BRT
  assert.equal(pausado(prefs, new Date('2026-12-15T12:00:00Z')), false);
  assert.equal(pausado(normalizarPreferencias({}), agora), false);
});

test('simularFiltro agrupa por dia BRT com no máximo 1 e-mail por dia', () => {
  const posts = [
    { publicadoEm: '2026-12-01T12:00:00Z', destaque: 20, categoria: 'ia' },
    { publicadoEm: '2026-12-01T20:00:00Z', destaque: 15, categoria: 'ia' },
    { publicadoEm: '2026-12-02T01:00:00Z', destaque: 6, categoria: 'ia' }, // 01/12 22h BRT
    { publicadoEm: '2026-12-02T12:00:00Z', destaque: 6, categoria: 'ia' },
  ];
  const s = simularFiltro(posts, normalizarPreferencias({ nivel: 50 }));
  assert.equal(s.dias.length, 2);
  assert.equal(s.diasComEmail, 1);
  assert.equal(s.dias[0].total, 3);
  assert.equal(s.dias[0].passaram, 2);
  assert.equal(s.dias[0].posts[0].destaque, 20);
});

test('registrarDesinteresse tira o assunto no 3º clique, mas nunca o último', () => {
  let prefs = normalizarPreferencias({ assuntos: ['ia', 'hardware'] });
  for (let i = 0; i < 2; i++) prefs = registrarDesinteresse(prefs, 'hardware').prefs;
  assert.deepEqual(prefs.assuntos, ['ia', 'hardware']);
  const r = registrarDesinteresse(prefs, 'hardware');
  assert.equal(r.removeu, true);
  assert.deepEqual(r.prefs.assuntos, ['ia']);
  assert.equal(r.prefs.desinteresse.hardware, 3);

  let unico = normalizarPreferencias({ assuntos: ['ia'] });
  for (let i = 0; i < 3; i++) unico = registrarDesinteresse(unico, 'ia').prefs;
  assert.deepEqual(unico.assuntos, ['ia']);
  assert.equal(registrarDesinteresse(unico, 'inexistente').removeu, false);
});
