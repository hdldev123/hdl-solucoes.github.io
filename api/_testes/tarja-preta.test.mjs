// Servidor da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 10.3): definição, exemplo, o que vai ao aparelho e a
// partida refeita pelo handler real, em ensaio. Conteúdo só do exemplo público (inventado).
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import DEFINICAO from '../_lib/jogos/tarja-preta/jogo.js';
import EXEMPLO from '../_lib/jogos/tarja-preta/fila.exemplo.js';
import GERADA from '../_lib/jogos/tarja-preta/fila.gerada.js';
import { validarModuloFila, validarEnvelopeFila } from '../_lib/jogos/diario/modulo-fila.js';
import { chaveDaPagina, paraOAparelho, validarFila } from '../_lib/jogos/tarja-preta/validar-fila.js';
import { validarDefinicao } from '../_lib/jogos/diario/definicao.js';
import { cifrar, decifrar, gerarChave } from '../_lib/jogos/diario/cifra.js';
import { aadDaFila } from '../_lib/jogos/diario/chaves.js';
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { LIMITES, REGRAS, VALOR_NAO_REVELOU, indiceDoConteudo } from '../../src/jogos/tarja-preta/regras.js';
import { META } from '../../src/jogos/tarja-preta/meta.js';
import { dividir, palavrasDe } from '../../src/jogos/tarja-preta/texto.js';
import { codigoDaFaixa } from '../../src/jogos/diario/comunidade.js';
import { refazerPartida } from '../../src/jogos/diario/refazer.js';
import { AGORA, ENV, HOJE, capturarErros, chamar, cookieDe, redisContador, turnstileFalso } from './apoio-diario.mjs';

const logs = capturarErros(); // a fila real ausente gera um log sem conteúdo
test.after(() => logs.restaurar());
const dias = EXEMPLO.fila.dias;
const mudar = (fn, i = 0) => { const f = structuredClone(EXEMPLO.fila); fn(f.dias[i]); return f; };

test('a definição é válida, usa o mesmo objeto REGRAS do cliente e a meta está pronta', () => {
  assert.deepEqual(validarDefinicao(DEFINICAO), { ok: true, erros: [] });
  assert.equal(DEFINICAO.slug, 'tarja-preta');
  assert.equal(DEFINICAO.regras, REGRAS);
  assert.equal(META.pronto, true);
  assert.equal(DEFINICAO.conteudo.tipo, 'fila');
  assert.equal(DEFINICAO.limiteCorpo, undefined, 'os 16 KB da base bastam');
  // A fila real é ausente (null) ou um módulo cifrado válido: nunca em texto puro, e o início só sai no PR de release.
  if (GERADA !== null) {
    assert.deepEqual(validarModuloFila(GERADA, { jogo: 'tarja-preta' }), { ok: true, erros: [] });
    assert.equal(GERADA.formato, 'cifrado');
    assert.equal(GERADA.fila, undefined);
    assert.equal(GERADA.inicio, null);
  }
});

test('todo fim possível está nas faixas da comunidade', () => {
  assert.deepEqual(DEFINICAO.comunidade, { tipo: 'faixas', limites: [...LIMITES], melhorMenor: true });
  assert.equal(DEFINICAO.comunidade.limites.length + 1, 15);
  const codigos = new Set(Array.from({ length: DEFINICAO.comunidade.limites.length + 1 }, (_, i) => String(i)));
  for (const n of [1, 10, 11, 60, 61, 125, 300, 301, 400]) assert.ok(codigos.has(codigoDaFaixa(DEFINICAO.comunidade.limites, n)), String(n));
  assert.ok(codigos.has(codigoDaFaixa(DEFINICAO.comunidade.limites, VALOR_NAO_REVELOU)));
  assert.equal(codigoDaFaixa(DEFINICAO.comunidade.limites, VALOR_NAO_REVELOU), '14');
});

test('o exemplo tem 3 dias, passa em validarFila e no envelope, e não é da Wikipédia', () => {
  assert.equal(dias.length, 3);
  assert.deepEqual(validarFila(EXEMPLO.fila, { modo: 'parcial' }), { ok: true, erros: [] });
  assert.deepEqual(validarEnvelopeFila(EXEMPLO.fila, { jogo: 'tarja-preta', modo: 'parcial' }), { ok: true, erros: [] });
  assert.equal(validarFila(EXEMPLO.fila, { modo: 'final' }).ok, false, 'o modo final exige 30 dias');
  assert.deepEqual(dias.map((d) => palavrasDe(d.titulo).length), [1, 2, 3]);
  const titulos = dias.map((d) => d.titulo.join(''));
  assert.ok(titulos.some((t) => /[áâãéêíóôõúç]/i.test(t)), 'título com acento');
  assert.ok(titulos.some((t) => /\d/.test(t)), 'título com número');
  assert.ok(dias.some((d) => palavrasDe(d.titulo).some((p) => ['do', 'da', 'de'].includes(p.toLowerCase()))), 'título com palavra comum');
  for (const d of dias) {
    assert.match(d.pagina, /^Exemplo inventado \d$/);
    const n = palavrasDe(d.partes).length;
    assert.ok(n >= 60 && n <= 120, `${n} palavras`);
    assert.ok(indiceDoConteudo(d).doTitulo.size >= 1);
  }
});

test('validarFila recusa a forma errada, citando o dia e nunca o conteúdo', () => {
  const casos = {
    'texto sem alternância': (d) => { d.partes[2] = 'palavra'; },
    'partes de tamanho par': (d) => { d.partes.push('x'); },
    'separador com letra': (d) => { d.partes[0] = 'ab'; },
    'palavra com símbolo': (d) => { d.partes[1] = 'a-b'; },
    'palavra fora do alfabeto': (d) => { d.partes[1] = 'ßeta'; },
    'palavra com 25 letras': (d) => { d.partes[1] = 'a'.repeat(25); },
    'separador invisível': (d) => { d.partes[2] = ' ​ '; },
    'separador longo': (d) => { d.partes[2] = '.'.repeat(81); },
    'texto curto': (d) => { d.partes.splice(1, 120); },
    'texto longo': (d) => { d.partes.push(...Array.from({ length: 400 }, (_, k) => (k % 2 === 0 ? 'beta' : ' '))); },
    'título com 7 palavras': (d) => { d.titulo = dividir('um dois tres quatro cinco seis sete'); },
    'título só com comuns': (d) => { d.titulo = dividir('de o que'); },
    'título vazio': (d) => { d.titulo = ['']; },
    'página vazia': (d) => { d.pagina = ''; },
    'página com símbolo': (d) => { d.pagina = 'a#b'; },
    'página com 201 caracteres': (d) => { d.pagina = 'a'.repeat(201); },
    'revid zero': (d) => { d.revid = 0; },
    'revid decimal': (d) => { d.revid = 1.5; },
    'data inválida': (d) => { d.dataRevisao = '2026-02-30'; },
    'mês inválido': (d) => { d.dataRevisao = '2026-13-01'; },
  };
  for (const [nome, fn] of Object.entries(casos)) {
    const r = validarFila(mudar(fn), { modo: 'parcial' });
    assert.equal(r.ok, false, nome);
    assert.ok(r.erros.every((e) => /^dia 1: /.test(e)), `${nome}: ${r.erros}`);
    for (const e of r.erros) for (const p of palavrasDe(dias[0].partes)) assert.ok(!e.includes(`"${p}"`) && !e.includes(`'${p}'`), nome);
  }
  const repetida = structuredClone(EXEMPLO.fila);
  repetida.dias[1].pagina = repetida.dias[0].pagina.toUpperCase().replace(/ /g, '_');
  assert.deepEqual(validarFila(repetida, { modo: 'parcial' }).erros, ['dia 2: pagina repete a do dia 1']);
  assert.equal(validarFila({}, { modo: 'parcial' }).ok, false);
  assert.equal(chaveDaPagina('Ação  Famosa_'), 'acao famosa');
});

test('paraOAparelho traz só as 5 chaves e cabe em 100 KB com gzip (na prática, menos de 3 KB)', () => {
  for (const d of dias) {
    const saida = paraOAparelho(d);
    assert.deepEqual(Object.keys(saida), ['titulo', 'partes', 'pagina', 'revid', 'dataRevisao']);
    assert.notEqual(saida.partes, d.partes, 'cópia, não a referência');
    assert.ok(gzipSync(JSON.stringify(saida)).length < 3 * 1024);
    assert.ok(JSON.stringify(saida).length < 8 * 1024);
  }
  // Pior caso aceito pelo validador: 300 palavras de 24 letras continua abaixo do limite do desafio.
  const gigante = { ...dias[0], partes: dividir(Array.from({ length: 300 }, () => 'a'.repeat(24)).join(' ')) };
  assert.ok(gzipSync(JSON.stringify(paraOAparelho(gigante))).length < 100 * 1024);
});

test('a fila cifrada de 30 dias decifra com a chave e só com ela (chave temporária do teste)', () => {
  const fila = {
    ...EXEMPLO.fila, rascunho: false, dias: Array.from({ length: 30 }, (_, i) => ({ ...dias[i % 3], dia: i + 1, pagina: `${dias[i % 3].pagina} ${i}` })),
  };
  assert.equal(validarFila(fila, { modo: 'final' }).ok, true);
  const chave = gerarChave();
  const cifra = cifrar(JSON.stringify(fila), chave, aadDaFila('tarja-preta'));
  assert.deepEqual(JSON.parse(decifrar(cifra, chave, aadDaFila('tarja-preta'))), fila);
  assert.equal(aadDaFila('tarja-preta'), 'tarja-preta:fila:v1');
  assert.throws(() => decifrar(cifra, gerarChave(), aadDaFila('tarja-preta')));
  assert.throws(() => decifrar(cifra, chave, aadDaFila('panelinhas')));
});

// ---------- Partida pelo handler real, em ensaio ----------

function montarHandler() {
  const redis = redisContador();
  const handler = criarHandlerJogos({
    redis, env: ENV, agora: AGORA, fetchFn: turnstileFalso().fetchFn, diario: { jogos: { 'tarja-preta': DEFINICAO }, estreia: null },
  });
  return { redis, handler };
}
const pedir = (handler, args) => chamar(handler, { jogo: 'tarja-preta', ...args });
const registro = (handler, cookie, jogadas, turnstile = 't') => pedir(handler, { method: 'POST', rota: 'resultado', cookie, body: { dia: HOJE, jogadas, turnstile } });

async function desafio(handler) {
  const res = await pedir(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.ensaio.conteudo, 'exemplo');
  return { res, conteudo: res.corpo.conteudo };
}
/** 400 palpites distintos de 24 letras, nenhum do título nem comum. */
const quatrocentos = Array.from({ length: 400 }, (_, i) => `x${String(i).padStart(23, 'q')}`);

test('GET desafio em ensaio entrega só título, partes, página, revisão e data do exemplo', async () => {
  const { handler } = montarHandler();
  const { conteudo } = await desafio(handler);
  assert.deepEqual(Object.keys(conteudo), ['titulo', 'partes', 'pagina', 'revid', 'dataRevisao']);
  assert.ok(conteudo.pagina.startsWith('Exemplo inventado'));
  assert.equal(conteudo.partes.length % 2, 1);
});

test('vitória e desistência dão 200 com o código da faixa; a distribuição conta uma vez', async () => {
  const { handler } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const cookie = cookieDe(d);
  const titulo = [...indiceDoConteudo(conteudo).doTitulo];
  const ok = await registro(handler, cookie, ['qxa', 'qxb', ...titulo]);
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.corpo.codigo, '0');
  assert.deepEqual(refazerPartida(REGRAS, conteudo, ['qxa', 'qxb', ...titulo]), { codigo: '0', valor: 2 + titulo.length });

  const outra = montarHandler();
  const { res: d2 } = await desafio(outra.handler);
  const desistiu = await registro(outra.handler, cookieDe(d2), ['qxa', { desistir: true }]);
  assert.equal(desistiu.statusCode, 200);
  assert.equal(desistiu.corpo.codigo, '14');
});

test('400 palpites com um token do Turnstile de 2.048 caracteres dão 200 e cabem nos 16 KB da base', async () => {
  const { handler } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const corpo = JSON.stringify({ dia: HOJE, jogadas: quatrocentos, turnstile: 't'.repeat(2048) });
  assert.ok(Buffer.byteLength(corpo) < 16 * 1024, `${Buffer.byteLength(corpo)} bytes`);
  assert.deepEqual(refazerPartida(REGRAS, conteudo, quatrocentos), { codigo: '14', valor: VALOR_NAO_REVELOU });
  const r = await registro(handler, cookieDe(d), quatrocentos, 't'.repeat(2048));
  assert.equal(r.statusCode, 200, r.texto);
  assert.equal(r.corpo.codigo, '14');
});

test('registro ilegal dá 400 resultado_invalido sem tocar o Redis', async () => {
  const { handler, redis } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const cookie = cookieDe(d);
  const titulo = [...indiceDoConteudo(conteudo).doTitulo];
  const antes = redis.comandos;
  for (const jogadas of [
    [], ['qxa'], ['de', { desistir: true }], ['qxa', 'qxa', { desistir: true }], ['Qxa', { desistir: true }], ['qxa b', { desistir: true }],
    [{ desistir: true }, 'qxa'], [{ desistir: true, x: 1 }], [...quatrocentos, 'extra'], [...quatrocentos.slice(0, 399), { desistir: true }, { desistir: true }],
    [...titulo, 'qxa'], [5], [null], ['x'.repeat(25), { desistir: true }],
  ]) {
    const r = await registro(handler, cookie, jogadas);
    assert.equal(r.statusCode, 400, JSON.stringify(jogadas).slice(0, 60));
    assert.equal(r.corpo.codigo, 'resultado_invalido');
  }
  assert.equal(redis.comandos, antes, '0 comandos nos registros ilegais');
});

test('o log do servidor não traz título nem trecho', () => {
  const todos = dias.flatMap((d) => [...palavrasDe(d.titulo), d.pagina]).filter((p) => p.length > 4);
  for (const linha of logs.linhas) for (const t of todos) assert.ok(!linha.includes(t), 'log com conteúdo');
});
