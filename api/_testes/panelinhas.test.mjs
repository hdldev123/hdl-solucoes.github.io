// Servidor da Panelinhas (docs/jogos/panelinhas/PLANO.md, seção 10.3): definição, exemplo, o que vai ao aparelho e a
// partida refeita pelo handler real, em ensaio. Conteúdo só do exemplo público (inventado).
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import DEFINICAO from '../_lib/jogos/panelinhas/jogo.js';
import EXEMPLO from '../_lib/jogos/panelinhas/fila.exemplo.js';
import GERADA from '../_lib/jogos/panelinhas/fila.gerada.js';
import { validarModuloFila } from '../_lib/jogos/diario/modulo-fila.js';
import { normalizar, paraOAparelho, validarFila } from '../_lib/jogos/panelinhas/validar-fila.js';
import { validarDefinicao } from '../_lib/jogos/diario/definicao.js';
import { validarEnvelopeFila } from '../_lib/jogos/diario/modulo-fila.js';
import { cifrar, decifrar, gerarChave } from '../_lib/jogos/diario/cifra.js';
import { aadDaFila } from '../_lib/jogos/diario/chaves.js';
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { REGRAS } from '../../src/jogos/panelinhas/regras.js';
import { META } from '../../src/jogos/panelinhas/meta.js';
import { refazerPartida } from '../../src/jogos/diario/refazer.js';
import { AGORA, ENV, HOJE, capturarErros, chamar, cookieDe, redisContador, turnstileFalso } from './apoio-diario.mjs';

const logs = capturarErros(); // a fila real ausente gera um log sem conteúdo
test.after(() => logs.restaurar());
const dias = EXEMPLO.fila.dias;
const mudar = (fn) => { const f = structuredClone(EXEMPLO.fila); fn(f.dias[0]); return f; };

test('a definição é válida, usa o mesmo objeto REGRAS do cliente e a meta está pronta', () => {
  assert.deepEqual(validarDefinicao(DEFINICAO), { ok: true, erros: [] });
  assert.equal(DEFINICAO.slug, 'panelinhas');
  assert.equal(DEFINICAO.regras, REGRAS);
  assert.equal(META.pronto, true);
  assert.equal(DEFINICAO.conteudo.tipo, 'fila');
  // A fila real é ausente (null) ou um módulo cifrado válido: nunca em texto puro, e o início só sai no PR de release.
  if (GERADA !== null) {
    assert.deepEqual(validarModuloFila(GERADA, { jogo: 'panelinhas' }), { ok: true, erros: [] });
    assert.equal(GERADA.formato, 'cifrado');
    assert.equal(GERADA.fila, undefined);
    assert.equal(GERADA.inicio, null);
  }
});

test('todo fim possível está em comunidade.codigos', () => {
  const codigos = new Set(DEFINICAO.comunidade.codigos);
  assert.deepEqual(DEFINICAO.comunidade, { tipo: 'categorias', codigos: ['0', '1', '2', '3', 'x'] });
  for (let erros = 0; erros <= 3; erros++) assert.ok(codigos.has(String(erros)));
  assert.ok(codigos.has('x'));
});

test('o exemplo tem 3 dias, passa em validarFila e no envelope', () => {
  assert.equal(dias.length, 3);
  assert.deepEqual(validarFila(EXEMPLO.fila, { modo: 'parcial' }), { ok: true, erros: [] });
  assert.deepEqual(validarEnvelopeFila(EXEMPLO.fila, { jogo: 'panelinhas', modo: 'parcial' }), { ok: true, erros: [] });
  assert.equal(validarFila(EXEMPLO.fila, { modo: 'final' }).ok, false, 'o modo final exige 30 dias');
  const todas = dias.flatMap((d) => d.palavras);
  assert.ok(todas.some((p) => [...p].length === 12 && !/[ -]/.test(p)), '12 caracteres sem espaço');
  assert.ok(todas.some((p) => p.includes(' ')), 'item de duas palavras');
  assert.ok(todas.some((p) => p.includes('-')), 'item com hífen');
});

test('validarFila recusa a forma errada, citando o dia e nunca o conteúdo', () => {
  const casos = {
    'menos de 16 palavras': (d) => d.palavras.pop(),
    'palavra longa': (d) => { d.palavras[0] = 'ABCDEFGHIJKLM'; },
    'palavras iguais depois de normalizar': (d) => { d.palavras[1] = `${d.palavras[0].toLowerCase()}-`; },
    'nível fora de ordem': (d) => { d.grupos.reverse(); },
    'tema vazio': (d) => { d.grupos[2].tema = ''; },
    'tema longo': (d) => { d.grupos[2].tema = 'x'.repeat(81); },
    'itens repetidos': (d) => { d.grupos[0].itens[1] = d.grupos[0].itens[0]; },
    'índice fora': (d) => { d.grupos[0].itens[0] = 16; },
    'união que não fecha': (d) => { d.grupos[0].itens = d.grupos[1].itens.slice(); },
    'tecnologia fora': (d) => { d.tecnologia = 5; },
  };
  for (const [nome, fn] of Object.entries(casos)) {
    const r = validarFila(mudar(fn), { modo: 'parcial' });
    assert.equal(r.ok, false, nome);
    assert.ok(r.erros.every((e) => /^dia 1: /.test(e)), `${nome}: ${r.erros}`);
    for (const e of r.erros) for (const p of dias[0].palavras) assert.ok(!e.includes(p) || p.length < 3, nome);
  }
  assert.equal(validarFila({}, { modo: 'parcial' }).ok, false);
});

test('normalizar tira acento, caixa, espaço e hífen', () => {
  assert.equal(normalizar('Qx-Ção Zé'), 'QXCAOZE');
  assert.equal(normalizar('qx ab'), 'QXAB');
});

test('paraOAparelho traz só palavras e grupos (sem dia nem tecnologia) e cabe em 100 KB com gzip', () => {
  const saida = paraOAparelho(dias[0]);
  assert.deepEqual(Object.keys(saida), ['palavras', 'grupos']);
  for (const g of saida.grupos) assert.deepEqual(Object.keys(g), ['nivel', 'tema', 'itens']);
  assert.equal('tecnologia' in saida, false);
  assert.notEqual(saida.palavras, dias[0].palavras, 'cópia, não a referência');
  assert.ok(gzipSync(JSON.stringify(saida)).length < 100 * 1024);
  assert.ok(JSON.stringify(saida).length < 2048);
});

test('a fila cifrada de 30 dias decifra com a chave e só com ela (chave temporária do teste)', () => {
  const fila = { ...EXEMPLO.fila, rascunho: false, dias: Array.from({ length: 30 }, (_, i) => ({ ...dias[i % 3], dia: i + 1 })) };
  assert.equal(validarFila(fila, { modo: 'final' }).ok, true);
  const chave = gerarChave();
  const cifra = cifrar(JSON.stringify(fila), chave, aadDaFila('panelinhas'));
  assert.deepEqual(JSON.parse(decifrar(cifra, chave, aadDaFila('panelinhas'))), fila);
  assert.throws(() => decifrar(cifra, gerarChave(), aadDaFila('panelinhas')));
  assert.throws(() => decifrar(cifra, chave, aadDaFila('emojionario')));
});

// ---------- Partida pelo handler real, em ensaio ----------

function montarHandler() {
  const redis = redisContador();
  const handler = criarHandlerJogos({
    redis, env: ENV, agora: AGORA, fetchFn: turnstileFalso().fetchFn, diario: { jogos: { panelinhas: DEFINICAO }, estreia: null },
  });
  return { redis, handler };
}
const pedir = (handler, args) => chamar(handler, { jogo: 'panelinhas', ...args });

async function desafio(handler) {
  const res = await pedir(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.ensaio.conteudo, 'exemplo');
  return { res, conteudo: res.corpo.conteudo };
}

test('GET desafio em ensaio entrega só palavras e grupos do exemplo', async () => {
  const { handler } = montarHandler();
  const { conteudo } = await desafio(handler);
  assert.deepEqual(Object.keys(conteudo), ['palavras', 'grupos']);
  assert.equal(conteudo.palavras.length, 16);
});

test('registro legal dá 200 com o código; registro ilegal dá 400 resultado_invalido sem tocar o Redis', async () => {
  const { handler, redis } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const cookie = cookieDe(d);
  const g = conteudo.grupos.map((x) => ({ palavras: x.itens }));
  const erro = { palavras: [conteudo.grupos[0].itens[0], conteudo.grupos[0].itens[1], conteudo.grupos[0].itens[2], conteudo.grupos[1].itens[0]] };

  // Ilegais: nenhum comando.
  const antes = redis.comandos;
  for (const jogadas of [
    [], [g[0]], [{ palavras: [0, 1, 2] }], [{ palavras: [0, 1, 2, 16] }], [g[0], g[0]], [erro, erro], [...g, g[0]],
    [erro, erro, erro, erro, erro, erro, erro, erro],
  ]) {
    const r = await pedir(handler, { method: 'POST', rota: 'resultado', cookie, body: { dia: HOJE, jogadas, turnstile: 't' } });
    assert.equal(r.statusCode, 400, JSON.stringify(jogadas).slice(0, 60));
    assert.equal(r.corpo.codigo, 'resultado_invalido');
  }
  assert.equal(redis.comandos, antes, '0 comandos nos registros ilegais');

  // Legal: vitória sem erro (código 0).
  const ok = await pedir(handler, { method: 'POST', rota: 'resultado', cookie, body: { dia: HOJE, jogadas: g, turnstile: 't' } });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.corpo.codigo, '0');
  assert.equal(refazerPartida(REGRAS, conteudo, g).codigo, '0');
});

test('registro legal de derrota dá código x', async () => {
  const { handler } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const [a, b, c] = conteudo.grupos;
  const jogadas = [
    { palavras: [a.itens[0], a.itens[1], a.itens[2], b.itens[0]] },
    { palavras: [a.itens[0], a.itens[1], a.itens[3], b.itens[0]] },
    { palavras: [a.itens[0], a.itens[2], a.itens[3], b.itens[0]] },
    { palavras: [a.itens[1], a.itens[2], a.itens[3], c.itens[0]] },
  ];
  const r = await pedir(handler, { method: 'POST', rota: 'resultado', cookie: cookieDe(d), body: { dia: HOJE, jogadas, turnstile: 't' } });
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.codigo, 'x');
});

test('o log do servidor não traz palavra nem tema', () => {
  const todos = dias.flatMap((d) => [...d.palavras, ...d.grupos.map((g) => g.tema)]);
  for (const linha of logs.linhas) for (const t of todos) assert.ok(!linha.includes(t), 'log com conteúdo');
});
