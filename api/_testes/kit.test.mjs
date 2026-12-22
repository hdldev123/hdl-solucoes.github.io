import test from 'node:test';
import assert from 'node:assert/strict';
import { validarKit, gerarKit, salvarKit, lerKit, chaveKit, ErroKit, DIREITOS_KIT } from '../_lib/caderno/kit.js';

const CHAVE_API = 'segredo-api-123';

const dadosValidos = () => ({
  formato: 'recorte-quente',
  motivoFormato: 'O anúncio é recente e rende um comentário rápido sobre o impacto.',
  ganchos: ['A Acme lançou um novo modelo de IA hoje', 'Novo modelo da Acme chega ao Brasil', 'A Acme mudou o jogo dos modelos abertos'],
  roteiro: [
    { cena: 1, fala: 'A Acme lançou um novo modelo de IA.', tela: 'Apresentador em quadro cheio', segundos: 6 },
    { cena: 2, fala: 'Ele roda em hardware comum.', tela: 'Tela verde sobre imagem oficial', segundos: 8 },
    { cena: 3, fala: 'Os testes da empresa mostram ganho de velocidade.', tela: 'Cartão de texto com o dado', segundos: 8 },
    { cena: 4, fala: 'Para o Brasil, isso barateia o uso em startups.', tela: 'Apresentador', segundos: 8 },
    { cena: 5, fala: 'Na HDL, achamos que isso muda o jogo. E você, concorda? Manda este Reel para um colega dev.', tela: 'Cartão final', segundos: 5 },
  ],
  imagemOficial: [{ onde: 'Sala de imprensa da Acme', dica: 'Trecho de até 15 s da demonstração' }],
  abertura: 'A Acme lançou um novo modelo de IA que roda em hardware comum',
  contexto: 'A empresa apresentou o modelo em evento transmitido ao vivo e afirma ganho de velocidade.',
  porQueImporta: 'Equipes brasileiras podem reduzir custos de infraestrutura ao testar o modelo.',
  categoria: 'ia',
  tags: ['Acme', 'modelo aberto', 'inferência'],
});

const assunto = (extra = {}) => ({
  chave: 'acme-modelo',
  titulo: 'Acme lança novo modelo de IA',
  veiculos: [
    { nome: 'Veículo A', url: 'https://a.example/1', titulo: 'Acme lança modelo', publicadoEm: '2026-12-21T10:00:00Z', idioma: 'pt' },
    { nome: 'Veículo B', url: 'https://b.example/1', titulo: 'Acme apresenta modelo', publicadoEm: '2026-12-21T11:00:00Z', idioma: 'en' },
    { nome: 'Veículo A', url: 'https://a.example/2', titulo: 'Mais sobre a Acme', publicadoEm: '2026-12-21T12:00:00Z', idioma: 'pt' },
  ],
  slug: null,
  ...extra,
});

const resposta = (dados, status = 200) => ({
  status,
  json: async () => (status === 200 ? { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(dados) }] } }], modelVersion: 'gemini-teste' } : { error: { message: 'falhou' } }),
});

const env = { GEMINI_API_KEY: CHAVE_API };

/* ---------- validarKit ---------- */

test('validarKit aceita um kit válido e soma a duração', () => {
  const r = validarKit(dadosValidos());
  assert.equal(r.ok, true, r.erros.join('; '));
  assert.equal(r.kit.duracaoSegundos, 35);
  assert.deepEqual(r.kit.tags, ['acme', 'modelo aberto', 'inferência']);
  assert.equal(r.kit.roteiro[0].cena, 1);
});

test('validarKit rejeita cada violação', () => {
  const casos = [
    ['formato', (d) => { d.formato = 'outro'; }, /formato/],
    ['3 ganchos', (d) => { d.ganchos = ['a', 'b']; }, /3 ganchos/],
    ['gancho longo', (d) => { d.ganchos[0] = 'x'.repeat(91); }, /gancho 1/],
    ['poucas cenas', (d) => { d.roteiro = d.roteiro.slice(0, 3); }, /4 a 7 cenas/],
    ['muitas cenas', (d) => { d.roteiro = Array.from({ length: 8 }, () => ({ ...d.roteiro[0] })); }, /4 a 7 cenas/],
    ['fala longa', (d) => { d.roteiro[0].fala = 'x'.repeat(221); }, /fala passa de 220/],
    ['segundos fora', (d) => { d.roteiro[0].segundos = 13; }, /segundos/],
    ['duração curta', (d) => { d.roteiro.forEach((c) => { c.segundos = 3; }); }, /entre 25 e 60/],
    ['sem imagem', (d) => { d.imagemOficial = []; }, /imagemOficial/],
    ['4 imagens', (d) => { d.imagemOficial = Array.from({ length: 4 }, () => ({ onde: 'a', dica: 'b' })); }, /imagemOficial/],
    ['abertura curta', (d) => { d.abertura = 'curta'; }, /abertura/],
    ['contexto longo', (d) => { d.contexto = 'x'.repeat(321); }, /contexto/],
    ['porQueImporta longo', (d) => { d.porQueImporta = 'x'.repeat(401); }, /porQueImporta/],
    ['categoria', (d) => { d.categoria = 'esportes'; }, /categoria/],
    ['tags', (d) => { d.tags = ['uma']; }, /tags/],
    ['sem acentos', (d) => {
      d.motivoFormato = 'O anuncio e recente e rende um comentario rapido sobre o impacto.';
      d.ganchos = ['A Acme lancou um novo modelo de IA hoje', 'Novo modelo da Acme chega ao Brasil', 'A Acme mudou o jogo dos modelos abertos'];
      d.roteiro.forEach((c) => { c.fala = 'A Acme lancou um modelo que roda em hardware comum. Manda para alguem.'; });
      d.abertura = 'A Acme lancou um novo modelo de IA que roda em hardware comum';
      d.contexto = 'A empresa apresentou o modelo em evento transmitido ao vivo e afirma ganho de velocidade.';
      d.porQueImporta = 'Equipes brasileiras podem reduzir custos de infraestrutura ao testar o modelo.';
    }, /sem acentua/],
    ['última cena só resume', (d) => { d.roteiro[4].fala = 'Fim do resumo da notícia.'; }, /última cena/],
    ['gancho com exclamação', (d) => { d.ganchos[1] = 'A Acme lançou um modelo novo!'; }, /exclamação/],
  ];
  for (const [nome, mexer, padrao] of casos) {
    const d = dadosValidos();
    mexer(d);
    const r = validarKit(d);
    assert.equal(r.ok, false, nome);
    assert.ok(r.erros.some((e) => padrao.test(e)), `${nome}: ${r.erros.join('; ')}`);
  }
  assert.equal(validarKit(null).ok, false);
});

test('validarKit aceita a última cena com pergunta ou convite sem acento', () => {
  for (const fala of ['O que você acha disso?', 'Envia este Reel para um amigo.', 'Compartilha com o time.', 'COMENTA sua opinião']) {
    const d = dadosValidos();
    d.roteiro[4].fala = fala;
    assert.equal(validarKit(d).ok, true, fala);
  }
});

test('gerarKit com categoria games usa hashtags e pedido de games, nunca o de ciência', async () => {
  const d = dadosValidos();
  d.categoria = 'games';
  const kit = await gerarKit(assunto(), { env, fetchFn: async () => resposta(d) });
  assert.ok(kit.hashtags.includes('#Games'), kit.hashtags.join(' '));
  assert.ok(!kit.hashtags.includes('#Ciencia'));
  assert.ok(!kit.legenda.includes('espaço e ciência'));
});

test('validarKit limpa espaços e limita tags a 5', () => {
  const d = dadosValidos();
  d.ganchos[0] = '  A   Acme   lançou  ';
  d.tags = ['a1b', 'b2c', 'c3d', 'd4e', 'e5f', 'f6g'];
  const r = validarKit(d);
  assert.equal(r.kit.ganchos[0], 'A Acme lançou');
  assert.equal(r.kit.tags.length, 5);
});

/* ---------- gerarKit ---------- */

test('gerarKit monta o kit completo com legenda do código', async () => {
  let corpoEnviado;
  const fetchFn = async (url, init) => {
    corpoEnviado = init;
    assert.equal(init.headers['x-goog-api-key'], CHAVE_API);
    assert.ok(!url.includes(CHAVE_API));
    return resposta(dadosValidos());
  };
  const agora = new Date('2026-12-22T12:00:00Z');
  const kit = await gerarKit(assunto(), { env, fetchFn, agora, textos: ['Texto <b>extraído</b>'] });
  assert.ok(!JSON.parse(corpoEnviado.body).contents[0].parts[0].text.includes('<b>'));
  assert.equal(kit.chave, 'acme-modelo');
  assert.equal(kit.geradoEm, agora.toISOString());
  assert.equal(kit.modelo, 'gemini-teste');
  assert.equal(kit.duracaoSegundos, 35);
  assert.equal(kit.direitos, DIREITOS_KIT);
  assert.deepEqual(kit.fontes.map((f) => f.nome), ['Veículo A', 'Veículo B']);
  assert.ok(kit.legenda.includes(dadosValidos().abertura));
  assert.ok(kit.legenda.includes('Por que importa:'));
  assert.ok(kit.legenda.includes('Fontes: Veículo A, Veículo B.'));
  assert.ok(!kit.legenda.includes('Matéria completa'));
  assert.ok(kit.legenda.length <= 2200);
  assert.equal(kit.hashtags.length, 5);
  assert.ok(kit.legenda.endsWith(kit.hashtags.join(' ')));
});

test('gerarKit inclui o rodapé da matéria quando há slug', async () => {
  const kit = await gerarKit(assunto({ slug: 'acme-lanca-modelo' }), { env, fetchFn: async () => resposta(dadosValidos()) });
  assert.ok(kit.legenda.includes('📖 Matéria completa no Caderno HDL (link na bio)'));
});

test('gerarKit respeita o limite de 2200 caracteres da legenda', async () => {
  const d = dadosValidos();
  d.contexto = 'c'.repeat(320);
  d.porQueImporta = 'p'.repeat(400);
  const fontes = Array.from({ length: 40 }, (_, i) => ({ nome: `Veículo com nome bem longo número ${i}`, url: `https://v${i}.example`, titulo: 't' }));
  const kit = await gerarKit(assunto({ veiculos: fontes }), { env, fetchFn: async () => resposta(d) });
  assert.ok(kit.legenda.length <= 2200, String(kit.legenda.length));
});

test('gerarKit tenta de novo informando os erros quando a validação falha', async () => {
  const corpos = [];
  const ruim = dadosValidos();
  ruim.ganchos = ['só um'];
  const fetchFn = async (_u, init) => {
    corpos.push(init.body);
    return resposta(corpos.length === 1 ? ruim : dadosValidos());
  };
  const kit = await gerarKit(assunto(), { env, fetchFn });
  assert.equal(corpos.length, 2);
  assert.ok(corpos[1].includes('3 ganchos'));
  assert.equal(kit.ganchos.length, 3);
});

test('gerarKit falha com ErroKit se a segunda resposta também for inválida', async () => {
  const ruim = dadosValidos();
  ruim.categoria = 'x';
  await assert.rejects(gerarKit(assunto(), { env, fetchFn: async () => resposta(ruim) }), (e) => e instanceof ErroKit && /inválido/.test(e.mensagem));
});

test('gerarKit corta cada fonte em 3000 caracteres no prompt', async () => {
  const corpos = [];
  const fetchFn = async (_u, init) => { corpos.push(init.body); return resposta(dadosValidos()); };
  await gerarKit(assunto(), { env, fetchFn, textos: ['y'.repeat(5000)] });
  assert.ok(corpos[0].includes('y'.repeat(3000)));
  assert.ok(!corpos[0].includes('y'.repeat(3001)));
});

test('gerarKit sem tempo para a nova tentativa falha com os erros de validação, não com timeout', async () => {
  const ruim = dadosValidos();
  ruim.ganchos = ['só um'];
  let chamadas = 0;
  const fetchFn = async () => { chamadas++; return resposta(ruim); };
  await assert.rejects(gerarKit(assunto(), { env, fetchFn, orcamentoMs: 5000 }), (e) => e instanceof ErroKit && /kit inválido/.test(e.mensagem) && /3 ganchos/.test(e.mensagem) && !/timeout/.test(e.mensagem));
  assert.equal(chamadas, 1);
});

test('gerarKit usa o modelo reserva quando o principal responde 429', async () => {
  const urls = [];
  const fetchFn = async (url) => {
    urls.push(url);
    return url.includes('reserva-x') ? resposta(dadosValidos()) : resposta({}, 429);
  };
  await gerarKit(assunto(), { env: { ...env, CADERNO_MODELO: 'principal-x', CADERNO_MODELO_RESERVA: 'reserva-x' }, fetchFn });
  assert.ok(urls[0].includes('principal-x'));
  assert.ok(urls[1].includes('reserva-x'));
});

test('gerarKit informa cota esgotada quando os dois modelos dão 429, sem vazar a chave', async () => {
  await assert.rejects(gerarKit(assunto(), { env, fetchFn: async () => resposta({}, 429) }), (e) => {
    assert.ok(e instanceof ErroKit);
    assert.equal(e.status, 429);
    assert.match(e.mensagem, /cota/);
    assert.ok(!e.mensagem.includes(CHAVE_API));
    return true;
  });
});

test('gerarKit sem chave e erro de rede não vazam a chave', async () => {
  await assert.rejects(gerarKit(assunto(), { env: {}, fetchFn: async () => resposta(dadosValidos()) }), (e) => e instanceof ErroKit && /GEMINI_API_KEY/.test(e.mensagem));
  const fetchFn = async () => { throw new Error(`falha em ${CHAVE_API}`); };
  await assert.rejects(gerarKit(assunto(), { env, fetchFn, espera: 1 }), (e) => {
    assert.ok(e instanceof ErroKit);
    assert.ok(!e.mensagem.includes(CHAVE_API));
    return true;
  });
});

/* ---------- salvar / ler ---------- */

test('salvarKit e lerKit usam a chave e o TTL de 7 dias', async () => {
  const mem = new Map();
  const opcoes = [];
  const redis = {
    async set(k, v, o) { mem.set(k, v); opcoes.push(o); return 'OK'; },
    async get(k) { return mem.get(k) ?? null; },
  };
  const kit = await gerarKit(assunto(), { env, fetchFn: async () => resposta(dadosValidos()) });
  await salvarKit(redis, kit);
  assert.ok(mem.has(chaveKit('acme-modelo')));
  assert.equal(chaveKit('x'), 'caderno:radar:kit:x');
  assert.deepEqual(opcoes[0], { ex: 7 * 24 * 3600 });
  assert.deepEqual(await lerKit(redis, 'acme-modelo'), kit);
  assert.equal(await lerKit(redis, 'nao-existe'), null);
  assert.equal(await lerKit(null, 'x'), null);
  mem.set(chaveKit('quebrado'), '{não é json');
  assert.equal(await lerKit(redis, 'quebrado'), null);
  mem.set(chaveKit('objeto'), { chave: 'objeto' });
  assert.equal((await lerKit(redis, 'objeto')).chave, 'objeto');
});

test('gerarKit: modelo principal que trava não consome o orçamento e cai no reserva', async () => {
  const chamados = [];
  const fetchFn = (url, { signal }) => {
    chamados.push(url);
    if (url.includes('/gemini-3.8-flash:')) {
      return new Promise((_, rejeitar) => signal.addEventListener('abort', () => rejeitar(Object.assign(new Error('abortado'), { name: 'AbortError' }))));
    }
    return Promise.resolve(resposta(dadosValidos()));
  };
  const inicio = Date.now();
  const kit = await gerarKit(assunto(), { env, fetchFn, espera: 0, orcamentoMs: 10_000, limitePorChamadaMs: 200 });
  assert.equal(kit.formato, 'recorte-quente');
  assert.ok(Date.now() - inicio < 2_000);
  assert.equal(chamados.filter((u) => u.includes('/gemini-3.8-flash:')).length, 1);
  assert.ok(chamados.some((u) => u.includes('/gemini-3.5-flash-lite:')));
});

test('gerarKit: com os dois modelos sobrecarregados, insiste dentro do prazo até conseguir', async () => {
  let n = 0;
  const fetchFn = async () => (++n <= 3 ? resposta(null, 503) : resposta(dadosValidos()));
  const kit = await gerarKit(assunto(), { env, fetchFn, espera: 0, orcamentoMs: 30_000, limitePorChamadaMs: 1_000 });
  assert.equal(kit.formato, 'recorte-quente');
  assert.equal(n, 4);
});

test('gerarKit: sobrecarga em todas as tentativas vira erro claro', async () => {
  let n = 0;
  const fetchFn = async () => { n++; return resposta(null, 503); };
  await assert.rejects(gerarKit(assunto(), { env, fetchFn, espera: 0, orcamentoMs: 30_000, limitePorChamadaMs: 1_000 }), (e) => e instanceof ErroKit && /503/.test(e.mensagem));
  assert.equal(n, 6);
});
