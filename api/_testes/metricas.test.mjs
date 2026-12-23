import test from 'node:test';
import assert from 'node:assert/strict';
import { chaveMetricas, resumirMetricas, pesosPorEditoria } from '../_lib/caderno/metricas.js';

const item = (extra = {}) => ({
  slug: 's', formato: 'carrossel', categoria: 'Direito', publicadoEm: '2026-12-02T10:30:00Z',
  alcance: 1000, curtidas: 0, comentarios: 0, salvamentos: 0, compartilhamentos: 0, ...extra,
});

test('chaveMetricas', () => {
  assert.equal(chaveMetricas('reel', 'x'), 'caderno:instagram:metricas:reel:x');
});

test('resumirMetricas: vazio', () => {
  assert.deepEqual(resumirMetricas([]), {
    total: 0, porEditoria: [], porHora: [], porFormato: [], melhores: [],
  });
  assert.equal(resumirMetricas(null).total, 0);
});

test('resumirMetricas: taxas como soma sobre soma, hora de Brasília e ordenações', () => {
  const r = resumirMetricas([
    item({ slug: 'a', alcance: 1000, compartilhamentos: 50, salvamentos: 10 }),
    item({ slug: 'b', alcance: 3000, compartilhamentos: 30, salvamentos: 30, publicadoEm: '2026-12-02T22:30:00Z' }),
    item({ slug: 'c', categoria: 'Tecnologia', formato: 'reel', alcance: 2000, compartilhamentos: 200, salvamentos: 0 }),
    item({ slug: 'z', alcance: 0, compartilhamentos: 9 }),
  ]);
  assert.equal(r.total, 4);
  const direito = r.porEditoria.find((e) => e.categoria === 'Direito');
  assert.equal(direito.posts, 3);
  assert.equal(direito.alcanceMedio, 2000);
  assert.equal(direito.taxaEnvios, 80 / 4000);
  assert.equal(direito.taxaSalvamentos, 40 / 4000);
  assert.equal(r.porEditoria[0].categoria, 'Tecnologia');
  assert.deepEqual(r.porHora.map((h) => h.hora), [7, 19]);
  assert.equal(r.porHora[0].posts, 3);
  assert.deepEqual(r.porFormato.map((f) => f.formato), ['reel', 'carrossel']);
  assert.deepEqual(r.melhores.map((m) => m.slug), ['c', 'a', 'b']);
  assert.deepEqual(Object.keys(r.melhores[0]).sort(), ['alcance', 'categoria', 'formato', 'publicadoEm', 'slug', 'taxaEnvios', 'titulo']);
  assert.equal(r.melhores[0].titulo, null);
});

test('resumirMetricas: reel-autoral em porFormato (com tempo médio assistido) e em melhores (com permalink)', () => {
  const autoral = (extra) => item({
    formato: 'reel-autoral', categoria: null, alcance: 4000, compartilhamentos: 400, ...extra,
  });
  const r = resumirMetricas([
    autoral({ slug: '111', tempoMedioAssistidoSeg: 10, permalink: 'https://www.instagram.com/reel/AAA/' }),
    autoral({ slug: '222', tempoMedioAssistidoSeg: 14.8 }),
    autoral({ slug: '333', tempoMedioAssistidoSeg: null }),
    item({ slug: 'r', formato: 'reel', tempoMedioAssistidoSeg: null }),
    item({ slug: 'c', formato: 'reel', tempoMedioAssistidoSeg: 6 }),
    item({ slug: 'k' }),
  ]);
  const linha = (f) => r.porFormato.find((x) => x.formato === f);
  assert.equal(linha('reel-autoral').posts, 3);
  assert.equal(linha('reel-autoral').tempoMedioAssistidoSeg, 12.4);
  assert.equal(linha('reel').tempoMedioAssistidoSeg, 6);
  assert.equal('tempoMedioAssistidoSeg' in linha('carrossel'), false);
  assert.equal(resumirMetricas([item({ formato: 'reel' })]).porFormato[0].tempoMedioAssistidoSeg, null);
  const m111 = r.melhores.find((m) => m.slug === '111');
  assert.equal(m111.permalink, 'https://www.instagram.com/reel/AAA/');
  assert.equal(m111.categoria, null);
  assert.equal('permalink' in r.melhores.find((m) => m.slug === '222'), false);
  assert.equal(r.porEditoria.some((e) => e.categoria === null), false);
});

test('resumirMetricas: melhores limitado a 5 e empate decidido pelo alcance', () => {
  const lista = Array.from({ length: 7 }, (_, n) => item({ slug: `p${n}`, alcance: 1000 + n, compartilhamentos: 0 }));
  const r = resumirMetricas(lista);
  assert.equal(r.melhores.length, 5);
  assert.equal(r.melhores[0].slug, 'p6');
});

test('pesosPorEditoria: {} com poucos dados, limites e mínimo de posts', () => {
  assert.deepEqual(pesosPorEditoria(Array.from({ length: 9 }, () => item({ compartilhamentos: 10 }))), {});
  const lista = [
    ...Array.from({ length: 5 }, () => item({ categoria: 'A', compartilhamentos: 100 })),
    ...Array.from({ length: 5 }, () => item({ categoria: 'B', compartilhamentos: 1 })),
    ...Array.from({ length: 2 }, () => item({ categoria: 'C', compartilhamentos: 1 })),
  ];
  const pesos = pesosPorEditoria(lista);
  assert.equal(pesos.A, 1.5);
  assert.equal(pesos.B, 0.6);
  assert.equal('C' in pesos, false);
  const equilibrado = pesosPorEditoria([
    ...Array.from({ length: 5 }, () => item({ categoria: 'A', compartilhamentos: 10, salvamentos: 10 })),
    ...Array.from({ length: 5 }, () => item({ categoria: 'B', compartilhamentos: 10, salvamentos: 10 })),
  ]);
  assert.equal(equilibrado.A, 1);
  assert.equal(equilibrado.B, 1);
});

test('resumirMetricas: melhores levam o título da notícia ou a legenda do Reel autoral', () => {
  const r = resumirMetricas([
    item({ slug: 'noticia', titulo: 'Nintendo revela o trailer', alcance: 500, compartilhamentos: 10 }),
    item({ slug: '999', formato: 'reel-autoral', categoria: null, legenda: 'Bastidores do estúdio', alcance: 400, compartilhamentos: 4 }),
  ]);
  assert.equal(r.melhores.find((m) => m.slug === 'noticia').titulo, 'Nintendo revela o trailer');
  assert.equal(r.melhores.find((m) => m.slug === '999').titulo, 'Bastidores do estúdio');
});
