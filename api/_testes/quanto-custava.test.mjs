// Testes do servidor do Quanto Custava? (docs/jogos/quanto-custava/PLANO.md, seção 10.3): definição, forma da fila,
// o que vai ao aparelho e a partida refeita no servidor pelo handler real, em ensaio. Só dados inventados.
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { validarDefinicao } from '../_lib/jogos/diario/definicao.js';
import { _limparCacheMotor } from '../_lib/jogos/diario/motor.js';
import { _limparCacheConteudo } from '../_lib/jogos/diario/conteudo.js';
import { cifrar, decifrar, gerarChave } from '../_lib/jogos/diario/cifra.js';
import { aadDaFila } from '../_lib/jogos/diario/chaves.js';
import { validarEnvelopeFila, validarModuloFila } from '../_lib/jogos/diario/modulo-fila.js';
import JOGO from '../_lib/jogos/quanto-custava/jogo.js';
import EXEMPLO from '../_lib/jogos/quanto-custava/fila.exemplo.js';
import GERADA from '../_lib/jogos/quanto-custava/fila.gerada.js';
import { paraOAparelho, validarFila, normalizar } from '../_lib/jogos/quanto-custava/validar-fila.js';
import { REGRAS, LIMITE_CENTAVOS } from '../../src/jogos/quanto-custava/regras.js';
import { META } from '../../src/jogos/quanto-custava/meta.js';
import { refazerPartida } from '../../src/jogos/diario/refazer.js';
import { AGORA, HOJE, ENV, redisContador, turnstileFalso, chamar, capturarErros } from './apoio-diario.mjs';

const SLUG = 'quanto-custava';
let erros;
beforeEach(() => { _limparCacheMotor(); _limparCacheConteudo(); erros = capturarErros(); });
afterEach(() => erros.restaurar());

const dia = (n, extra = {}) => ({
  dia: n, enunciado: `Quanto custava a coisa inventada ${n} em 2012?`, preco: 1234, explicacao: 'Explicação inventada.', fonte: 'Fonte inventada',
  url: 'https://exemplo.gov.br/a', corrigidoCentavos: 2345, refCorrecao: '2026-10', ...extra,
});
const fila = (dias) => ({ versao: 1, jogo: SLUG, geradoEm: '2026-12-05T00:00:00.000Z', rascunho: false, dias });

test('meta pronta e definição válida, com as mesmas regras do cliente', () => {
  assert.equal(META.pronto, true);
  assert.deepEqual(validarDefinicao(JOGO), { ok: true, erros: [] });
  assert.equal(JOGO.slug, SLUG);
  assert.equal(JOGO.regras, REGRAS);
  // A fila real é ausente (null) ou um módulo cifrado válido: nunca em texto puro, e o início só sai no PR de release.
  if (GERADA !== null) {
    assert.deepEqual(validarModuloFila(GERADA, { jogo: SLUG }), { ok: true, erros: [] });
    assert.equal(GERADA.formato, 'cifrado');
    assert.equal(GERADA.fila, undefined);
    assert.equal(GERADA.inicio, null);
  }
});

test('todo fim possível das regras está nos códigos da comunidade', () => {
  const { codigos } = JOGO.comunidade;
  assert.deepEqual(codigos, ['1', '2', '3', '4', '5', '6', 'x']);
  const c = { preco: 100000 };
  for (let n = 1; n <= 6; n++) {
    const jogadas = [...Array.from({ length: n - 1 }, (_, i) => ({ centavos: 1000 + i })), { centavos: 100000 }];
    assert.equal(refazerPartida(REGRAS, c, jogadas)?.codigo, String(n));
  }
  assert.equal(refazerPartida(REGRAS, c, Array.from({ length: 6 }, (_, i) => ({ centavos: 1000 + i })))?.codigo, 'x');
});

test('a fila de exemplo é válida, inventada, e tem preços de formatos diferentes', () => {
  assert.ok(validarEnvelopeFila(EXEMPLO.fila, { jogo: SLUG, modo: 'parcial' }).ok);
  assert.deepEqual(validarFila(EXEMPLO.fila, { modo: 'parcial' }), { ok: true, erros: [] });
  assert.equal(EXEMPLO.fila.dias.length, 3);
  const [a, b, c] = EXEMPLO.fila.dias.map((d) => d.preco);
  assert.ok(a < 100 && b % 100 !== 0 && c > 100000);
  for (const d of EXEMPLO.fila.dias) assert.equal(d.fonte, 'Exemplo inventado (ensaio)');
});

test('validarFila: forma do dia, mensagens com o número do dia e sem conteúdo', () => {
  assert.ok(validarFila(fila([dia(1)]), { modo: 'parcial' }).ok);
  assert.ok(!validarFila(fila([dia(1)]), { modo: 'final' }).ok, 'final pede 30 dias');
  assert.ok(validarFila(fila(Array.from({ length: 30 }, (_, i) => dia(i + 1))), { modo: 'final' }).ok);
  const ruins = [
    { enunciado: 'curto' }, { enunciado: 'x'.repeat(201) }, { preco: 19 }, { preco: 900000001 }, { preco: 12.5 }, { preco: '1234' },
    { explicacao: '' }, { explicacao: 'x'.repeat(501) }, { fonte: '' }, { fonte: 'x'.repeat(161) },
    { url: 'http://exemplo.gov.br/a' }, { url: 'https://u:s@exemplo.gov.br/a' }, { url: 'javascript:alert(1)' }, { url: `https://a.b/${'x'.repeat(300)}` }, { url: 'https://' },
    { corrigidoCentavos: 0 }, { corrigidoCentavos: 1.5 }, { refCorrecao: '2026-13' }, { refCorrecao: '2026-1' }, { refCorrecao: undefined },
  ];
  for (const r of ruins) {
    const v = validarFila(fila([dia(1, r)]), { modo: 'parcial' });
    assert.equal(v.ok, false, JSON.stringify(r));
    assert.ok(v.erros.every((e) => e.startsWith('dia 1: ')));
    assert.ok(!v.erros.join().includes('inventad'), 'a mensagem não repete o conteúdo');
  }
  assert.ok(!validarFila({}, { modo: 'parcial' }).ok);
  assert.equal(normalizar('  Quanto Custava? Ão! '), 'quanto custava ao');
});

test('paraOAparelho traz só os campos do dia atual e o desafio cabe em muito menos de 100 KB comprimido', () => {
  const d = { ...dia(7), segredo: 'não vai', outroDia: dia(8) };
  const p = paraOAparelho(d);
  assert.deepEqual(Object.keys(p).sort(), ['corrigidoCentavos', 'enunciado', 'explicacao', 'fonte', 'preco', 'refCorrecao', 'url']);
  const pior = paraOAparelho(dia(1, { enunciado: 'e'.repeat(200), explicacao: 'x'.repeat(500), fonte: 'f'.repeat(160), url: `https://a.b/${'u'.repeat(280)}` }));
  assert.ok(JSON.stringify(pior).length < 1500);
  assert.ok(gzipSync(JSON.stringify(pior)).length < 100 * 1024);
});

/** Handler real, em ensaio (fila de exemplo), com a definição verdadeira do jogo. */
function montar(env = ENV, jogo = JOGO) {
  const redis = redisContador();
  const turnstile = turnstileFalso();
  const handler = criarHandlerJogos({ redis, env, agora: AGORA, fetchFn: turnstile.fetchFn, diario: { jogos: { [SLUG]: jogo }, estreia: null } });
  return { handler, redis };
}
const get = (handler, rota = 'desafio') => chamar(handler, { jogo: SLUG, rota, query: { dia: HOJE } });

test('em ensaio o desafio traz o dia de exemplo, com selo e sem nada de outro dia', async () => {
  const { handler, redis } = montar();
  const res = await get(handler);
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.status, 'ativo');
  assert.equal(res.corpo.ensaio.conteudo, 'exemplo');
  assert.deepEqual(Object.keys(res.corpo.conteudo).sort(), ['corrigidoCentavos', 'enunciado', 'explicacao', 'fonte', 'preco', 'refCorrecao', 'url']);
  assert.equal(redis.comandos, 0);
  const outros = EXEMPLO.fila.dias.filter((d) => d.enunciado !== res.corpo.conteudo.enunciado);
  for (const o of outros) assert.ok(!res.texto.includes(o.enunciado));
});

test('partida legal refeita no servidor: 200, conta uma vez, e 4 comandos no máximo', async () => {
  const { handler, redis } = montar();
  const { conteudo } = (await get(handler)).corpo;
  const jogadas = [{ centavos: Math.max(1, Math.floor(conteudo.preco / 3)) }, { centavos: conteudo.preco }];
  const res = await chamar(handler, { jogo: SLUG, method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas, turnstile: 't' } });
  assert.equal(res.statusCode, 200, res.texto);
  assert.equal(res.corpo.registrado, true);
  assert.equal(res.corpo.codigo, '2');
  assert.ok(redis.comandos <= 4);
  const com = await get(handler, 'comunidade');
  assert.equal(com.statusCode, 200);
  assert.equal(com.corpo.comunidade.tipo, 'categorias');
  assert.deepEqual(com.corpo.comunidade.codigos, JOGO.comunidade.codigos);
});

test('partida ilegal: 400 resultado_invalido e 0 comandos no Redis', async () => {
  const { handler, redis } = montar();
  const { conteudo } = (await get(handler)).corpo;
  const p = conteudo.preco;
  const ilegais = [
    [], [{ centavos: 1 }], [{ centavos: p }, { centavos: 1 }], [{ centavos: 0 }], [{ centavos: 1.5 }], [{ centavos: '100' }],
    [{ centavos: LIMITE_CENTAVOS + 1 }], [{ centavos: 5 }, { centavos: 5 }, { centavos: p }], ['x'], [null], [{}],
    Array.from({ length: 7 }, (_, i) => ({ centavos: 1000 * (i + 1) + p * 3 })),
  ];
  for (const jogadas of ilegais) {
    const res = await chamar(handler, { jogo: SLUG, method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas, turnstile: 't' } });
    assert.equal(res.statusCode, 400, JSON.stringify(jogadas));
    assert.equal(res.corpo.codigo, 'resultado_invalido');
  }
  assert.equal(redis.comandos, 0);
});

test('derrota no 6º chute é aceita com o código x', async () => {
  const { handler } = montar();
  const { conteudo } = (await get(handler)).corpo;
  const jogadas = Array.from({ length: 6 }, (_, i) => ({ centavos: conteudo.preco * 3 + i }));
  const res = await chamar(handler, { jogo: SLUG, method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas, turnstile: 't' } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.codigo, 'x');
});

test('fila cifrada com chave temporária (gerada no teste): o servidor decifra, valida e serve só o dia de hoje', async () => {
  const chave = gerarChave();
  const f = fila(Array.from({ length: 40 }, (_, i) => dia(i + 1, { enunciado: `Quanto custava a coisa REALSECRETA ${i + 1} em 2012?`, preco: 5000 + i })));
  const modulo = {
    versao: 1, formato: 'cifrado', jogo: SLUG, inicio: '2026-12-01', geradoEm: f.geradoEm, totalDias: f.dias.length,
    cifra: cifrar(JSON.stringify(f), chave, aadDaFila(SLUG)),
  };
  assert.ok(!JSON.stringify(modulo).includes('REALSECRETA'));
  assert.equal(JSON.parse(decifrar(modulo.cifra, chave, aadDaFila(SLUG))).dias.length, 40);
  const { handler } = montar({ ENV: 'x', VERCEL_ENV: 'development', JOGOS_SEGREDO_SESSAO: 's', JOGOS_CHAVE_FILAS: chave }, { ...JOGO, conteudo: { ...JOGO.conteudo, gerada: modulo } });
  const res = await get(handler);
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.ensaio, null, 'com chave e início, o dia é o real');
  assert.equal(res.corpo.numero, 5);
  assert.equal(res.corpo.conteudo.preco, 5004);
  assert.equal(res.corpo.conteudo.corrigidoCentavos, 2345);
  assert.ok(res.corpo.conteudo.enunciado.includes('REALSECRETA 5'));
  assert.ok(!res.texto.includes('REALSECRETA 6'), 'nada de outro dia');
  assert.ok(!erros.linhas.join().includes('REALSECRETA'));
});
