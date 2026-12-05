// Testes do servidor do Emojionário (docs/jogos/emojionario/PLANO.md, seção 10.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { validarDefinicao } from '../_lib/jogos/diario/definicao.js';
import { validarEnvelopeFila, validarModuloFila } from '../_lib/jogos/diario/modulo-fila.js';
import { cifrar, gerarChave } from '../_lib/jogos/diario/cifra.js';
import { aadDaFila } from '../_lib/jogos/diario/chaves.js';
import { _limparCacheConteudo } from '../_lib/jogos/diario/conteudo.js';
import JOGO from '../_lib/jogos/emojionario/jogo.js';
import GERADA from '../_lib/jogos/emojionario/fila.gerada.js';
import EXEMPLO from '../_lib/jogos/emojionario/fila.exemplo.js';
import { normalizar, paraOAparelho, validarFila } from '../_lib/jogos/emojionario/validar-fila.js';
import { REGRAS } from '../../src/jogos/emojionario/regras.js';
import { META } from '../../src/jogos/emojionario/meta.js';

const AGORA = Date.parse('2026-12-05T15:00:00Z');
const HOJE = '2026-12-05';
const ENV = { JOGOS_SEGREDO_SESSAO: 'segredo-teste', CADERNO_SALT: 'sal', VERCEL_ENV: 'development' };
const DIAS = EXEMPLO.fila.dias;

const dia = (n, mudar = {}) => ({
  dia: n, categoria: 'filme', emojis: '🍎🍌', extra: '🍇', opcoes: [`A${n}`, `B${n}`, `C${n}`, `D${n}`], certa: 1, porque: 'Porque sim.', ...mudar,
});
const fila = (dias, rascunho = false) => ({ versao: 1, jogo: 'emojionario', geradoEm: '2026-12-05T12:00:00.000Z', rascunho, dias });
const filaDe = (n) => fila(Array.from({ length: n }, (_, k) => dia(k + 1)));

test('o jogo está pronto: meta, definição válida e as mesmas regras do cliente', () => {
  assert.equal(META.pronto, true);
  assert.deepEqual(validarDefinicao(JOGO), { ok: true, erros: [] });
  assert.equal(JOGO.slug, 'emojionario');
  assert.equal(JOGO.regras, REGRAS);
});

test('fila.gerada.js é vazia ou cifrada (o repositório é público: nunca em texto puro)', () => {
  if (GERADA === null) return;
  const v = validarModuloFila(GERADA, { jogo: 'emojionario' });
  assert.ok(v.ok, v.erros.join('; '));
  assert.equal(GERADA.formato, 'cifrado');
  assert.equal(GERADA.fila, undefined);
  assert.equal(GERADA.inicio, null);
});

test('todo fim possível das regras está nos códigos da comunidade', () => {
  const codigos = new Set(JOGO.comunidade.codigos);
  assert.deepEqual([...codigos], ['1', '2', '3', 'x']);
  for (let certa = 0; certa < 4; certa++) {
    const c = { certa };
    const visitar = (estado, depth) => {
      for (let opcao = 0; opcao < 4; opcao++) {
        const r = REGRAS.aplicar(estado, { opcao }, c);
        if (!r.ok) continue;
        if (r.fim) assert.ok(codigos.has(r.fim.codigo), r.fim.codigo);
        else if (depth < 4) visitar(r.estado, depth + 1);
      }
    };
    visitar(REGRAS.estadoInicial(c), 0);
  }
});

test('a fila de exemplo é válida, tem 5 dias, um por categoria, e cobre os casos de tela', () => {
  assert.equal(DIAS.length, 5);
  assert.deepEqual(DIAS.map((d) => d.categoria), ['filme', 'novela', 'serie', 'ditado', 'expressao']);
  assert.deepEqual(validarEnvelopeFila(EXEMPLO.fila, { jogo: 'emojionario', modo: 'parcial' }), { ok: true, erros: [] });
  assert.deepEqual(validarFila(EXEMPLO.fila, { modo: 'parcial' }), { ok: true, erros: [] });
  assert.ok(new Set(DIAS.map((d) => d.certa)).size >= 3, 'a certa varia de posição');
  assert.ok(DIAS.some((d) => d.opcoes.some((o) => o.length === 41)));
  assert.ok(DIAS.some((d) => [...new Intl.Segmenter('pt', { granularity: 'grapheme' }).segment(d.emojis)].length === 10));
  assert.ok(DIAS.some((d) => /[\u{1F3FB}-\u{1F3FF}]/u.test(d.emojis)), 'tom de pele');
  assert.ok(DIAS.some((d) => d.emojis.includes('⃣')), 'keycap');
});

test('validarFila confere a forma e cita só o número do dia', () => {
  assert.equal(validarFila(filaDe(30), { modo: 'final' }).ok, true);
  assert.equal(validarFila(filaDe(10), { modo: 'final' }).ok, false);
  assert.equal(validarFila(filaDe(10), { modo: 'parcial' }).ok, true);
  const ruins = [
    { categoria: 'musica' }, { emojis: '' }, { emojis: 'ab' }, { emojis: '🍎  🍌' }, { emojis: '🍎'.repeat(70) }, { extra: '🍇'.repeat(40) }, { extra: '' },
    { opcoes: ['a', 'b', 'c'] }, { opcoes: ['Um', 'um!', 'c', 'd'] }, { opcoes: ['a', 'b', 'c', 'x'.repeat(61)] }, { opcoes: ['a', 'b', 'c', ''] },
    { certa: 4 }, { certa: -1 }, { certa: 1.5 }, { certa: '1' }, { porque: '' }, { porque: 'x'.repeat(301) }, { extra: undefined }, { inesperado: 1 },
  ];
  for (const mudar of ruins) {
    const r = validarFila(fila([dia(1, mudar)]), { modo: 'parcial' });
    assert.equal(r.ok, false, JSON.stringify(mudar).slice(0, 40));
    assert.ok(r.erros.every((e) => /^dia 1: /.test(e) && !e.includes('🍎')), r.erros.join('|'));
  }
  assert.equal(validarFila({}, { modo: 'parcial' }).ok, false);
  assert.equal(validarFila(fila([dia(2)]), { modo: 'parcial' }).ok, false, 'o número do dia segue a posição');
});

test('normalizar tira acentos, maiúsculas e pontuação e junta os espaços', () => {
  assert.equal(normalizar('  Ação,  da   ÁRVORE! '), 'acao da arvore');
});

test('paraOAparelho leva exatamente os 6 campos, sem o dia, e fica abaixo de 100 KB comprimido', () => {
  for (const d of DIAS) {
    const p = paraOAparelho(d);
    assert.deepEqual(Object.keys(p).sort(), ['categoria', 'certa', 'emojis', 'extra', 'opcoes', 'porque']);
    assert.notEqual(p.opcoes, d.opcoes, 'cópia');
    assert.ok(gzipSync(JSON.stringify(p)).length < 100 * 1024);
    assert.ok(JSON.stringify(p).length < 1024);
  }
});

// ---- Handler em ensaio (fila de exemplo) ----
function redisFalso() {
  const r = { comandos: 0, marcas: new Set(), hash: {} };
  r.eval = async (_s, keys, args) => {
    r.comandos += 2;
    if (r.marcas.has(keys[0])) return 0;
    r.marcas.add(keys[0]);
    r.comandos += 1;
    r.hash[args[0]] = (r.hash[args[0]] ?? 0) + 1;
    return 1;
  };
  r.hgetall = async () => { r.comandos += 1; return { ...r.hash }; };
  return r;
}

function chamar(handler, { method = 'GET', rota, query = {}, body, cookie }) {
  const qs = new URLSearchParams({ jogo: 'emojionario', ...query }).toString();
  const headers = { host: 'site.test', 'x-forwarded-for': '1.2.3.4', ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) };
  if (cookie) headers.cookie = cookie;
  const res = { headers: {}, statusCode: 200, corpo: null };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.end = (s) => { res.corpo = s ? JSON.parse(s) : null; };
  return handler({ method, url: `/api/jogos/${rota}?${qs}`, body, headers }, res).then(() => res);
}

function montar(def = JOGO, env = ENV) {
  _limparCacheConteudo();
  const redis = redisFalso();
  const handler = criarHandlerJogos({
    redis, env, agora: AGORA, fetchFn: async () => ({ json: async () => ({ success: true }) }), diario: { jogos: { emojionario: def }, estreia: null },
  });
  return { redis, handler };
}

test('GET desafio em ensaio traz o dia do exemplo, sem o campo dia e sem custo de Redis', async () => {
  const { handler, redis } = montar();
  const res = await chamar(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.status, 'ativo');
  assert.equal(res.corpo.ensaio.conteudo, 'exemplo');
  assert.deepEqual(Object.keys(res.corpo.conteudo).sort(), ['categoria', 'certa', 'emojis', 'extra', 'opcoes', 'porque']);
  assert.deepEqual(res.corpo.conteudo, paraOAparelho(DIAS[res.corpo.numero - 1]));
  assert.equal(redis.comandos, 0);
});

test('partida legal pelo handler dá 200 e conta na comunidade; ilegal dá 400 sem comando', async () => {
  const { handler, redis } = montar();
  const d = (await chamar(handler, { rota: 'desafio', query: { dia: HOJE } })).corpo.conteudo;
  const errada = [0, 1, 2, 3].find((i) => i !== d.certa);
  const legal = [{ opcao: errada }, { opcao: d.certa }];
  const ruins = [
    [{ opcao: errada }], [{ opcao: 4 }], [{ opcao: errada }, { opcao: errada }], [{ opcao: d.certa }, { opcao: errada }],
    [0, 1, 2, 3].map((opcao) => ({ opcao })), [{ opcao: '0' }], [],
  ];
  for (const jogadas of ruins) {
    const r = await chamar(handler, { method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas, turnstile: 't' } });
    assert.equal(r.statusCode, 400, JSON.stringify(jogadas));
    assert.equal(r.corpo.codigo, 'resultado_invalido');
  }
  assert.equal(redis.comandos, 0, 'jogada ilegal custa 0 comandos');
  const ok = await chamar(handler, { method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas: legal, turnstile: 't' } });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.corpo.registrado, true);
  assert.equal(ok.corpo.codigo, '2');
  const com = await chamar(handler, { rota: 'comunidade', query: { dia: HOJE } });
  assert.deepEqual(com.corpo.comunidade.codigos, ['1', '2', '3', 'x']);
});

test('derrota (3 erros) conta como x', async () => {
  const { handler } = montar();
  const d = (await chamar(handler, { rota: 'desafio', query: { dia: HOJE } })).corpo.conteudo;
  const erradas = [0, 1, 2, 3].filter((i) => i !== d.certa).map((opcao) => ({ opcao }));
  const r = await chamar(handler, { method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas: erradas, turnstile: 't' } });
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.codigo, 'x');
});

test('fila real cifrada com chave temporária: decifra e valida, e chave errada vira invalida', async () => {
  const chave = gerarChave();
  const real = filaDe(30);
  const modulo = {
    versao: 1, formato: 'cifrado', jogo: 'emojionario', inicio: null, geradoEm: real.geradoEm, totalDias: 30,
    cifra: cifrar(JSON.stringify(real), chave, aadDaFila('emojionario')),
  };
  const comFila = { ...JOGO, conteudo: { ...JOGO.conteudo, gerada: modulo } };
  const { handler } = montar(comFila, { ...ENV, JOGOS_CHAVE_FILAS: chave });
  const res = await chamar(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.ensaio.filaReal, 'ok');
  assert.equal(res.corpo.ensaio.dias, 30);
  // Chave errada: o módulo não decifra e o ensaio informa, sem conteúdo.
  const errada = montar(comFila, { ...ENV, JOGOS_CHAVE_FILAS: gerarChave() });
  const r2 = await chamar(errada.handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(r2.corpo.ensaio.filaReal, 'invalida');
});
