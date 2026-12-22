import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idDoAssunto, montarRadar, gravarRadar, lerRadar, nivelDoAssunto, LIMIAR_QUENTE, CHAVE_RADAR } from '../_lib/caderno/radar.js';
import { avisarAssuntosQuentes, montarEmailAviso } from '../../scripts/caderno/radar-aviso.mjs';
import { atualizarRadar } from '../../scripts/caderno/coletar.mjs';
import { agrupar } from '../../scripts/caderno/agrupar.mjs';

const AGORA = new Date('2026-12-22T15:00:00Z'); // 12h em Brasília
const iso = (minAtras) => new Date(AGORA.getTime() - minAtras * 60000).toISOString();

function redisFalso() {
  const m = new Map();
  return {
    m,
    async get(k) { return m.has(k) ? m.get(k) : null; },
    async set(k, v, o = {}) {
      if (o.nx && m.has(k)) return null;
      m.set(k, v);
      return 'OK';
    },
    async del(k) { m.delete(k); },
    async incr(k) { const n = Number(m.get(k) || 0) + 1; m.set(k, n); return n; },
    async expire() {},
  };
}

function item(fonteId, fonteNome, titulo, minAtras = 30, url = `https://${fonteId}.exemplo/${encodeURIComponent(titulo)}`) {
  return { fonteId, fonteNome, titulo, url, publicadoEm: iso(minAtras), idioma: 'en' };
}

const TITULO_QUENTE = 'OpenAI launches GPT-6 model with new reasoning';
const itensQuentes = [
  item('verge', 'The Verge', TITULO_QUENTE),
  item('ars', 'Ars Technica', 'OpenAI releases GPT-6 reasoning model', 20),
  item('openai', 'OpenAI', 'Introducing GPT-6 reasoning model from OpenAI', 10),
  item('bbc', 'BBC Technology', 'OpenAI GPT-6 model launch explained', 15),
];
const itemSolo = item('krebs', 'Krebs on Security', 'Totally unrelated Zebra firmware vulnerability disclosed', 600);

test('nivelDoAssunto: quente, morno e frio', () => {
  assert.equal(nivelDoAssunto({ nVeiculos: 3, placar: LIMIAR_QUENTE }), 'quente');
  assert.equal(nivelDoAssunto({ nVeiculos: 3, placar: 11 }), 'morno');
  assert.equal(nivelDoAssunto({ nVeiculos: 2, placar: 1 }), 'morno');
  assert.equal(nivelDoAssunto({ nVeiculos: 1, placar: 8 }), 'morno');
  assert.equal(nivelDoAssunto({ nVeiculos: 1, placar: 3 }), 'frio');
});

test('montarRadar: nível, título, veículos e ordenação por placar', () => {
  const clusters = agrupar([...itensQuentes, itemSolo], { agora: AGORA.getTime() });
  const radar = montarRadar(clusters, [], AGORA);
  assert.equal(radar.atualizadoEm, AGORA.toISOString());
  assert.equal(radar.assuntos.length, 2);
  const [a, b] = radar.assuntos;
  assert.ok(a.placar >= b.placar);
  assert.equal(a.nivel, 'quente');
  assert.equal(a.nVeiculos, 4);
  assert.equal(a.slug, null);
  assert.equal(b.nivel, 'frio');
  assert.equal(a.veiculos.length, 4);
  assert.deepEqual(Object.keys(a.veiculos[0]).sort(), ['idioma', 'nome', 'publicadoEm', 'titulo', 'url']);
});

test('montarRadar: título vem da fonte de maior peso (empate: a mais recente) e limita a 10', () => {
  const clusters = agrupar([...itensQuentes], { agora: AGORA.getTime() });
  const radar = montarRadar(clusters, [], AGORA);
  // Ars (3) e BBC (3) empatam em peso; BBC é mais recente (15 min vs 20)
  assert.equal(radar.assuntos[0].titulo, 'OpenAI GPT-6 model launch explained');
  const muitos = Array.from({ length: 14 }, (_, i) => ({ itens: [item('verge', 'The Verge', `Assunto ${i} único ${i}x${i}`, i)], tokens: [`t${i}`], entidades: [], urls: [], titulosTokens: [[`t${i}`]] }));
  assert.equal(montarRadar(muitos, [], AGORA).assuntos.length, 10);
});

test('montarRadar: slug do post já publicado', () => {
  const clusters = agrupar([...itensQuentes], { agora: AGORA.getTime() });
  const posts = [{ slug: 'gpt-6-chegou', publicadoEm: iso(120), urls: [itensQuentes[0].url], chave: [], entidades: [] }];
  assert.equal(montarRadar(clusters, posts, AGORA).assuntos[0].slug, 'gpt-6-chegou');
});

test('gravarRadar/lerRadar: grava atual, retrato do dia e primeiroVisto com NX', async () => {
  const redis = redisFalso();
  const clusters = agrupar([...itensQuentes], { agora: AGORA.getTime() });
  const r1 = montarRadar(clusters, [], new Date(AGORA.getTime() - 3600000));
  await gravarRadar(redis, r1, new Date(AGORA.getTime() - 3600000));
  const r2 = montarRadar(clusters, [], AGORA);
  await gravarRadar(redis, r2, AGORA);
  assert.equal(r2.assuntos[0].primeiroVisto, r1.assuntos[0].primeiroVisto);
  assert.ok(redis.m.has(CHAVE_RADAR));
  assert.ok([...redis.m.keys()].some((k) => k.startsWith('caderno:radar:dia:2026-12-22')));
  const lido = await lerRadar(redis);
  assert.equal(lido.assuntos.length, 1);
  assert.deepEqual(await lerRadar(null), { atualizadoEm: null, assuntos: [] });
  assert.deepEqual(await lerRadar(redisFalso()), { atualizadoEm: null, assuntos: [] });
});

// ---------- aviso ----------

const KIT = {
  chave: 'x', formato: 'testei', motivoFormato: 'Dá pra testar <hoje>', ganchos: ['G1', 'G2', 'G3'],
  roteiro: [{ cena: 1, fala: 'Fala <b>1</b>', tela: 'Tela 1', segundos: 5 }], duracaoSegundos: 30,
  imagemOficial: [{ onde: 'Blog', dica: 'Print do anúncio' }], direitos: 'Use trechos curtos.', legenda: 'Legenda & hashtags #ia',
};

function assuntoQuente(extra = {}) {
  const radar = montarRadar(agrupar([...itensQuentes], { agora: AGORA.getTime() }), [], AGORA);
  return { ...radar.assuntos[0], ...extra };
}

const TRADUCAO = { titulo: 'FTC processa a Roblox por promessas vazias sobre segurança infantil', resumo: 'A agência americana abriu um processo contra a Roblox e seu CEO.' };

function ambiente(over = {}) {
  const redis = redisFalso();
  const chamadas = { enviar: [], gerar: 0, salvar: 0, extrair: 0, traduzir: 0, traducaoSalva: [] };
  const cacheTraducao = new Map();
  const base = {
    redis,
    radar: { atualizadoEm: AGORA.toISOString(), assuntos: [assuntoQuente()] },
    config: { radar: { avisoAtivo: true, destinatarios: ['a@x.com', 'b@x.com'], limiteDia: 3, horaInicio: 7, horaFim: 22 } },
    env: { BREVO_API_KEY: 'k', SITE_URL: 'https://site.exemplo' },
    agora: AGORA,
    fetchFn: async (url, op) => { chamadas.enviar.push({ url, corpo: JSON.parse(op.body) }); return { ok: true, status: 201 }; },
    gerarKit: async () => { chamadas.gerar++; return KIT; },
    salvarKit: async () => { chamadas.salvar++; },
    lerKit: async () => null,
    extrairTextos: async () => { chamadas.extrair++; return [{ nome: 'A', url: 'u', titulo: 't', texto: 'x' }]; },
    traduzirAssunto: async () => { chamadas.traduzir++; return TRADUCAO; },
    lerTraducao: async (_r, chave) => cacheTraducao.get(chave) ?? null,
    salvarTraducao: async (_r, chave, t) => { cacheTraducao.set(chave, t); chamadas.traducaoSalva.push(chave); },
    podeAvisarRadar: () => ({ pode: true, motivo: '' }),
  };
  return { args: { ...base, ...over }, chamadas, redis: over.redis || redis };
}

test('avisar: gera o kit, salva, envia um e-mail aos destinatários e marca avisado', async () => {
  const { args, chamadas, redis } = ambiente();
  const r = await avisarAssuntosQuentes(args);
  assert.equal(r.enviados, 1);
  assert.equal(chamadas.gerar, 1);
  assert.equal(chamadas.salvar, 1);
  assert.equal(chamadas.enviar.length, 1);
  assert.equal(chamadas.enviar[0].url, 'https://api.brevo.com/v3/smtp/email');
  assert.deepEqual(chamadas.enviar[0].corpo.to.map((t) => t.email), ['a@x.com', 'b@x.com']);
  assert.match(chamadas.enviar[0].corpo.subject, /^Assunto quente: /);
  assert.ok([...redis.m.keys()].some((k) => k.startsWith('caderno:radar:avisado:')));
  // segunda chamada: já avisado, não reenvia
  const r2 = await avisarAssuntosQuentes(args);
  assert.equal(r2.enviados, 0);
  assert.equal(chamadas.enviar.length, 1);
});

test('avisar: usa o kit existente sem gerar de novo', async () => {
  const { args, chamadas } = ambiente({ lerKit: async () => KIT });
  assert.equal((await avisarAssuntosQuentes(args)).enviados, 1);
  assert.equal(chamadas.gerar, 0);
  assert.equal(chamadas.extrair, 0);
});

test('avisar: ignora assuntos que não são quentes', async () => {
  const { args, chamadas } = ambiente();
  args.radar.assuntos = [assuntoQuente({ nivel: 'morno' })];
  assert.equal((await avisarAssuntosQuentes(args)).enviados, 0);
  assert.equal(chamadas.enviar.length, 0);
});

test('avisar: respeita o limite diário', async () => {
  const { args, chamadas } = ambiente();
  args.radar.assuntos = ['a', 'b', 'c'].map((k) => assuntoQuente({ chave: k, veiculos: [{ nome: 'V', titulo: 't', url: `https://x.test/${k}` }] }));
  args.config.radar.limiteDia = 2;
  const r = await avisarAssuntosQuentes(args);
  assert.equal(r.enviados, 2);
  assert.equal(chamadas.enviar.length, 2);
  assert.match(r.motivo, /limite/);
});

const tres = (args) => {
  args.radar.assuntos = ['a', 'b', 'c'].map((k) => assuntoQuente({ chave: k, veiculos: [{ nome: 'V', titulo: 't', url: `https://x.test/${k}` }] }));
  args.config.radar.limiteDia = 10;
};

test('avisar: envia no máximo 2 avisos por rodada', async () => {
  const { args, chamadas } = ambiente();
  tres(args);
  const r = await avisarAssuntosQuentes(args);
  assert.equal(r.enviados, 2);
  assert.equal(chamadas.enviar.length, 2);
  assert.match(r.motivo, /rodada/);
});

test('avisar: para de iniciar avisos depois do prazo de 5 minutos', async () => {
  const { args, chamadas } = ambiente();
  tres(args);
  let t = 0;
  args.agoraMs = () => t;
  args.gerarKit = async () => { chamadas.gerar++; t += 6 * 60000; return KIT; };
  const r = await avisarAssuntosQuentes(args);
  assert.equal(r.enviados, 1);
  assert.match(r.motivo, /prazo/);
});

test('avisar: não repete a mesma história se qualquer URL de fonte já foi avisada', async () => {
  const { args, chamadas, redis } = ambiente();
  args.radar.assuntos = [assuntoQuente({ chave: 'a', veiculos: [{ nome: 'V', titulo: 't', url: 'https://x.test/1' }, { nome: 'W', titulo: 't', url: 'https://x.test/2' }] })];
  assert.equal((await avisarAssuntosQuentes(args)).enviados, 1);
  assert.ok([...redis.m.keys()].filter((k) => k.startsWith('caderno:radar:avisado-url:')).length === 2);
  args.radar.assuntos = [assuntoQuente({ chave: 'outra', veiculos: [{ nome: 'W', titulo: 't', url: 'https://x.test/2' }, { nome: 'Z', titulo: 't', url: 'https://x.test/3' }] })];
  assert.equal((await avisarAssuntosQuentes(args)).enviados, 0);
  assert.equal(chamadas.enviar.length, 1);
});

test('avisar: falha do Brevo também libera as marcas por URL', async () => {
  const { args, redis } = ambiente({ fetchFn: async () => ({ ok: false, status: 500 }) });
  await avisarAssuntosQuentes(args);
  assert.ok(![...redis.m.keys()].some((k) => k.startsWith('caderno:radar:avisado-url:')));
});

test('avisar: falha do Brevo libera a marca de avisado e não lança', async () => {
  const { args, redis } = ambiente({ fetchFn: async () => ({ ok: false, status: 500 }) });
  const r = await avisarAssuntosQuentes(args);
  assert.equal(r.enviados, 0);
  assert.ok(![...redis.m.keys()].some((k) => k.startsWith('caderno:radar:avisado:')));
});

test('avisar: sem chave, sem destinatários ou fora da janela não envia', async () => {
  let e = ambiente({ env: {} });
  assert.equal((await avisarAssuntosQuentes(e.args)).enviados, 0);
  e = ambiente();
  e.args.config.radar.destinatarios = [];
  assert.equal((await avisarAssuntosQuentes(e.args)).enviados, 0);
  e = ambiente({ podeAvisarRadar: () => ({ pode: false, motivo: 'fora da janela' }) });
  const r = await avisarAssuntosQuentes(e.args);
  assert.equal(r.enviados, 0);
  assert.equal(r.motivo, 'fora da janela');
  assert.equal(e.chamadas.enviar.length, 0);
});

test('avisar: falha ao gerar o kit ainda envia o aviso, sem o kit', async () => {
  const { args, chamadas } = ambiente({ gerarKit: async () => { throw new Error('sem cota'); } });
  assert.equal((await avisarAssuntosQuentes(args)).enviados, 1);
  assert.match(chamadas.enviar[0].corpo.htmlContent, /kit de produção não pôde ser gerado/);
});

test('avisar: traduz o assunto só em inglês uma vez, grava no cache e usa o título em português', async () => {
  const { args, chamadas } = ambiente();
  assert.equal((await avisarAssuntosQuentes(args)).enviados, 1);
  assert.equal(chamadas.traduzir, 1);
  assert.equal(chamadas.traducaoSalva.length, 1);
  const corpo = chamadas.enviar[0].corpo;
  assert.equal(corpo.subject, `Assunto quente: ${TRADUCAO.titulo}`);
  assert.match(corpo.htmlContent, new RegExp(`<h1>${TRADUCAO.titulo}</h1>`));
  assert.match(corpo.htmlContent, /Manchete original:/);
  assert.match(corpo.textContent, /Manchete original:/);
});

test('avisar: usa a tradução do cache sem chamar o tradutor', async () => {
  const { args, chamadas } = ambiente({ lerTraducao: async () => ({ titulo: 'Título em cache', resumo: 'Resumo em cache.' }) });
  await avisarAssuntosQuentes(args);
  assert.equal(chamadas.traduzir, 0);
  assert.equal(chamadas.enviar[0].corpo.subject, 'Assunto quente: Título em cache');
});

test('avisar: não traduz quando algum veículo é em português', async () => {
  const { args, chamadas } = ambiente();
  args.radar.assuntos = [assuntoQuente({ veiculos: [{ nome: 'G1', titulo: 'Título', url: 'https://g1.test/1', idioma: 'pt' }, { nome: 'V', titulo: 'T', url: 'https://v.test/1', idioma: 'en' }] })];
  await avisarAssuntosQuentes(args);
  assert.equal(chamadas.traduzir, 0);
  assert.ok(!chamadas.enviar[0].corpo.htmlContent.includes('Manchete original'));
});

test('avisar: falha na tradução mantém o título original e envia mesmo assim', async () => {
  const { args, chamadas } = ambiente({ traduzirAssunto: async () => { throw new Error('sem cota'); } });
  assert.equal((await avisarAssuntosQuentes(args)).enviados, 1);
  assert.ok(!chamadas.enviar[0].corpo.htmlContent.includes('Manchete original'));
  assert.equal(chamadas.traducaoSalva.length, 0);
});

test('montarEmailAviso: título em português no assunto e no H1, com a manchete original', () => {
  const a = assuntoQuente({ titulo: 'FTC sues Roblox' });
  const { assunto, html, texto } = montarEmailAviso(a, null, { site: 'https://site.exemplo', agora: AGORA, traducao: TRADUCAO });
  assert.equal(assunto, `Assunto quente: ${TRADUCAO.titulo}`);
  assert.ok(html.includes(`<h1>${TRADUCAO.titulo}</h1>`));
  assert.ok(html.includes('Manchete original: FTC sues Roblox'));
  assert.ok(html.includes(TRADUCAO.resumo));
  assert.ok(texto.includes('Manchete original: FTC sues Roblox'));
  assert.ok(texto.includes(TRADUCAO.resumo));
});

test('montarEmailAviso: escapa HTML e traz o kit completo', () => {
  const a = assuntoQuente({ titulo: 'Título <script>x</script>', slug: 'post-1' });
  const { assunto, html, texto } = montarEmailAviso(a, KIT, { site: 'https://site.exemplo', agora: AGORA });
  assert.equal(assunto, 'Assunto quente: Título <script>x</script>');
  assert.ok(!html.includes('<script>'));
  assert.match(html, /&lt;script&gt;/);
  assert.ok(!html.includes('<b>1</b>'));
  for (const trecho of ['Testei pra você', 'G1', 'Print do anúncio', 'Use trechos curtos.', '<pre', 'Legenda &amp; hashtags', 'https://site.exemplo/admin/#/radar', 'https://site.exemplo/caderno/post-1', 'placar', '4 veículos']) {
    assert.ok(html.includes(trecho), trecho);
  }
  assert.match(texto, /Roteiro:/);
});

// ---------- integração com a coleta ----------

test('atualizarRadar: grava e avisa; falha de gravação só gera aviso', async () => {
  const clusters = agrupar([...itensQuentes], { agora: AGORA.getTime() });
  const chamadas = [];
  const radar = await atualizarRadar({
    clusters, index: { posts: [] }, config: {}, redis: redisFalso(), agora: AGORA,
    deps: { gravarRadar: async () => chamadas.push('gravar'), avisarAssuntosQuentes: async () => { chamadas.push('avisar'); return { enviados: 1, motivo: '' }; } },
  });
  assert.deepEqual(chamadas, ['gravar', 'avisar']);
  assert.equal(radar.assuntos.length, 1);
  const falho = await atualizarRadar({
    clusters, index: { posts: [] }, config: {}, redis: redisFalso(), agora: AGORA,
    deps: { gravarRadar: async () => { throw new Error('redis fora'); } },
  });
  assert.equal(falho, null);
  const semRedis = await atualizarRadar({ clusters, index: { posts: [] }, config: {}, redis: null, agora: AGORA });
  assert.equal(semRedis.assuntos.length, 1);
});

test('idDoAssunto: estável quando um veículo novo entra no assunto', () => {
  const antigo = { url: 'https://exemplo.com/a', publicadoEm: '2026-12-22T10:00:00Z' };
  const outro = { url: 'https://exemplo.com/b', publicadoEm: '2026-12-22T11:00:00Z' };
  const novo = { url: 'https://exemplo.com/c', publicadoEm: '2026-12-22T15:00:00Z' };
  const id = idDoAssunto([outro, antigo]);
  assert.match(id, /^a[0-9a-z]+$/);
  assert.equal(idDoAssunto([novo, antigo, outro]), id);
  assert.notEqual(idDoAssunto([outro]), id);
  assert.equal(idDoAssunto([]), '');
});

test('montarRadar: título em português quando o grupo tem fonte em português', () => {
  const agora = new Date('2026-12-22T16:00:00Z');
  const item = (fonteId, titulo, idioma, url) => ({ fonteId, fonteNome: fonteId, titulo, idioma, url, publicadoEm: '2026-12-22T15:00:00Z' });
  const comPt = {
    tokens: ['zelda', 'trailer'], entidades: [],
    itens: [
      item('theverge', 'First trailer for The Legend of Zelda movie released', 'en', 'https://v.example/1'),
      item('canaltech', 'Filme de The Legend of Zelda ganha 1º trailer', 'pt', 'https://c.example/1'),
    ],
  };
  const soIngles = { tokens: ['xbox'], entidades: [], itens: [item('theverge', 'Xbox is down', 'en', 'https://v.example/2')] };
  const r = montarRadar([comPt, soIngles], [], agora);
  const titulos = r.assuntos.map((a) => a.titulo);
  assert.ok(titulos.includes('Filme de The Legend of Zelda ganha 1º trailer'));
  assert.ok(titulos.includes('Xbox is down'));
});
