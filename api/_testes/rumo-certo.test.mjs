// Testes do servidor do Rumo Certo (docs/jogos/rumo-certo/PLANO.md, seção 11.3): definição, forma da fila, o que vai ao aparelho,
// o grafo de imports (sem a tabela de municípios) e a partida refeita no servidor pelo handler real, em ensaio.
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { validarDefinicao } from '../_lib/jogos/diario/definicao.js';
import { _limparCacheMotor } from '../_lib/jogos/diario/motor.js';
import { _limparCacheConteudo } from '../_lib/jogos/diario/conteudo.js';
import { cifrar, decifrar, gerarChave } from '../_lib/jogos/diario/cifra.js';
import { aadDaFila } from '../_lib/jogos/diario/chaves.js';
import { validarEnvelopeFila, validarModuloFila } from '../_lib/jogos/diario/modulo-fila.js';
import JOGO from '../_lib/jogos/rumo-certo/jogo.js';
import EXEMPLO from '../_lib/jogos/rumo-certo/fila.exemplo.js';
import GERADA from '../_lib/jogos/rumo-certo/fila.gerada.js';
import { paraOAparelho, validarFila } from '../_lib/jogos/rumo-certo/validar-fila.js';
import { REGRAS } from '../../src/jogos/rumo-certo/regras.js';
import { META } from '../../src/jogos/rumo-certo/meta.js';
import { CAPITAIS, codigoPlausivel } from '../../src/jogos/rumo-certo/geo.js';
import { refazerPartida } from '../../src/jogos/diario/refazer.js';
import tabela from '../../src/jogos/rumo-certo/municipios.gerado.js';
import { montarIndice } from '../../src/jogos/rumo-certo/tabela.js';
import { AGORA, HOJE, ENV, redisContador, turnstileFalso, chamar, capturarErros } from './apoio-diario.mjs';

const SLUG = 'rumo-certo';
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
let erros;
beforeEach(() => { _limparCacheMotor(); _limparCacheConteudo(); erros = capturarErros(); });
afterEach(() => erros.restaurar());

// Códigos do exemplo público (municípios pequenos, fora do conjunto de respostas): nunca um da fila real.
const EX = EXEMPLO.fila.dias.map((d) => d.codigo);
const dia = (n, extra = {}) => ({ dia: n, codigo: EX[0], ...extra });
const fila = (dias) => ({ versao: 1, jogo: SLUG, geradoEm: '2026-12-05T00:00:00.000Z', rascunho: false, dias });
/** Códigos plausíveis que não são a resposta: capitais. */
const erradas = (resposta, n) => CAPITAIS.filter((c) => c !== resposta).slice(0, n);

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
  const c = { resposta: EX[0] };
  for (let n = 1; n <= 6; n++) {
    const jogadas = [...erradas(c.resposta, n - 1).map((codigo) => ({ codigo })), { codigo: c.resposta }];
    assert.equal(refazerPartida(REGRAS, c, jogadas)?.codigo, String(n));
  }
  assert.equal(refazerPartida(REGRAS, c, erradas(c.resposta, 6).map((codigo) => ({ codigo })))?.codigo, 'x');
});

test('a fila de exemplo é válida, com municípios reais e pequenos, de regiões diferentes e fora do conjunto de respostas', () => {
  assert.ok(validarEnvelopeFila(EXEMPLO.fila, { jogo: SLUG, modo: 'parcial' }).ok);
  assert.deepEqual(validarFila(EXEMPLO.fila, { modo: 'parcial' }), { ok: true, erros: [] });
  const n = EXEMPLO.fila.dias.length;
  assert.ok(n >= 3 && n <= 5);
  const indice = montarIndice(tabela);
  const regioes = new Set();
  for (const d of EXEMPLO.fila.dias) {
    const m = indice.porCodigo.get(d.codigo);
    assert.ok(m, 'o município existe na tabela');
    assert.ok(m.pop < 10000, 'menos de 10 mil habitantes');
    assert.ok(!CAPITAIS.includes(d.codigo));
    regioes.add(m.regiao);
  }
  assert.equal(regioes.size, n, 'uma região por dia');
  // Fora da lista de turísticas, quando a curadoria (fora do git) existe nesta máquina.
  const csv = resolve(RAIZ, 'scripts/jogos/rumo-certo/dados/turisticas.csv');
  if (existsSync(csv)) {
    const texto = readFileSync(csv, 'utf8');
    for (const d of EXEMPLO.fila.dias) assert.ok(!new RegExp(`^${d.codigo},`, 'm').test(texto), 'o exemplo não é turística');
  }
});

test('validarFila: forma do dia, mensagens com o número do dia e sem o código', () => {
  assert.ok(validarFila(fila([dia(1)]), { modo: 'parcial' }).ok);
  assert.ok(!validarFila(fila([dia(1)]), { modo: 'final' }).ok, 'final pede 30 dias');
  assert.ok(validarFila(fila(Array.from({ length: 30 }, (_, i) => ({ dia: i + 1, codigo: CAPITAIS.concat(EXEMPLO.fila.dias.map((d) => d.codigo))[i] }))), { modo: 'final' }).ok);
  const ruins = [{ codigo: EX[0] + 1 }, { codigo: 9999999 }, { codigo: Math.floor(EX[0] / 10) }, { codigo: EX[0] * 10 }, { codigo: String(EX[0]) }, { codigo: EX[0] + 0.5 }, { codigo: null }, { codigo: undefined }];
  for (const r of ruins) {
    const v = validarFila(fila([dia(1, r)]), { modo: 'parcial' });
    assert.equal(v.ok, false, JSON.stringify(r));
    assert.ok(v.erros.every((e) => e.startsWith('dia 1: ')));
    assert.ok(!v.erros.join().includes(String(r.codigo ?? 'zzz')) || r.codigo === undefined || r.codigo === null, 'a mensagem não repete o código');
  }
  const repetido = validarFila(fila([dia(1), dia(2, { codigo: dia(1).codigo })]), { modo: 'parcial' });
  assert.equal(repetido.ok, false);
  assert.ok(repetido.erros[0].startsWith('dia 2: '));
  assert.ok(!validarFila({}, { modo: 'parcial' }).ok);
});

test('paraOAparelho traz só a resposta, e o desafio cabe em menos de 100 bytes', () => {
  const p = paraOAparelho({ ...dia(7), segredo: 'não vai', outroDia: dia(8) });
  assert.deepEqual(p, { resposta: dia(7).codigo });
  assert.ok(JSON.stringify(p).length < 100);
  assert.ok(codigoPlausivel(p.resposta));
});

/** Todos os arquivos que um módulo importa, direta ou indiretamente (import estático e import() com texto literal). */
function grafoDeImports(entrada) {
  const vistos = new Set();
  const visitar = (arquivo) => {
    if (vistos.has(arquivo)) return;
    vistos.add(arquivo);
    const texto = readFileSync(arquivo, 'utf8');
    const re = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g;
    for (let m; (m = re.exec(texto));) {
      if (m[1].startsWith('.')) visitar(resolve(dirname(arquivo), m[1]));
    }
  };
  visitar(entrada);
  return [...vistos].map((a) => a.replace(/\\/g, '/'));
}

test('a função do servidor não importa a tabela de municípios nem o que depende dela', () => {
  const arquivos = grafoDeImports(resolve(RAIZ, 'api/_lib/jogos/rumo-certo/jogo.js'));
  const termina = (nome) => arquivos.some((a) => a.endsWith(nome));
  assert.ok(termina('src/jogos/rumo-certo/regras.js') && termina('src/jogos/rumo-certo/geo.js'), 'o grafo chega às regras e ao geo');
  for (const proibido of ['municipios.gerado.js', 'tabela.js', 'busca.js', 'pistas.js', 'textos.js']) {
    assert.ok(!termina(`rumo-certo/${proibido}`), `o servidor não pode importar ${proibido}`);
  }
});

/** Handler real, em ensaio (fila de exemplo), com a definição verdadeira do jogo. */
function montar(env = ENV, jogo = JOGO) {
  const redis = redisContador();
  const turnstile = turnstileFalso();
  const handler = criarHandlerJogos({ redis, env, agora: AGORA, fetchFn: turnstile.fetchFn, diario: { jogos: { [SLUG]: jogo }, estreia: null } });
  return { handler, redis };
}
const get = (handler, rota = 'desafio') => chamar(handler, { jogo: SLUG, rota, query: { dia: HOJE } });
const enviar = (handler, jogadas) => chamar(handler, { jogo: SLUG, method: 'POST', rota: 'resultado', body: { dia: HOJE, jogadas, turnstile: 't' } });

test('em ensaio o desafio traz só o código do dia de exemplo, com selo', async () => {
  const { handler, redis } = montar();
  const res = await get(handler);
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.status, 'ativo');
  assert.equal(res.corpo.ensaio.conteudo, 'exemplo');
  assert.deepEqual(Object.keys(res.corpo.conteudo), ['resposta']);
  assert.ok(EXEMPLO.fila.dias.some((d) => d.codigo === res.corpo.conteudo.resposta));
  assert.equal(redis.comandos, 0);
  const outros = EXEMPLO.fila.dias.filter((d) => d.codigo !== res.corpo.conteudo.resposta);
  for (const o of outros) assert.ok(!res.texto.includes(String(o.codigo)));
});

test('partida legal refeita no servidor: 200, conta uma vez, e 4 comandos no máximo', async () => {
  const { handler, redis } = montar();
  const { resposta } = (await get(handler)).corpo.conteudo;
  const jogadas = [...erradas(resposta, 1), resposta].map((codigo) => ({ codigo }));
  const res = await enviar(handler, jogadas);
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
  const { resposta } = (await get(handler)).corpo.conteudo;
  const [a, b, c, d, e, f, g] = erradas(resposta, 7);
  const ilegais = [
    [], [{ codigo: a }], [{ codigo: resposta }, { codigo: a }], [{ codigo: 1234567 }], [{ codigo: EX[0] + 1 }], [{ codigo: Math.floor(EX[0] / 10) }],
    [{ codigo: String(EX[0]) }], [{ codigo: EX[0] + 0.5 }], [{ codigo: a }, { codigo: a }, { codigo: resposta }], ['x'], [null], [{}],
    [a, b, c, d, e, f, g].map((codigo) => ({ codigo })),
    [a, b, c, d, e, f].map((codigo) => ({ codigo })).concat([{ codigo: resposta }]),
  ];
  for (const jogadas of ilegais) {
    const res = await enviar(handler, jogadas);
    assert.equal(res.statusCode, 400, JSON.stringify(jogadas));
    assert.equal(res.corpo.codigo, 'resultado_invalido');
  }
  assert.equal(redis.comandos, 0);
});

test('derrota no 6º palpite é aceita com o código x', async () => {
  const { handler } = montar();
  const { resposta } = (await get(handler)).corpo.conteudo;
  const res = await enviar(handler, erradas(resposta, 6).map((codigo) => ({ codigo })));
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.codigo, 'x');
});

test('fila cifrada com chave temporária (gerada no teste): o servidor decifra, valida e serve só o dia de hoje', async () => {
  const chave = gerarChave();
  const codigos = [...CAPITAIS, ...EXEMPLO.fila.dias.map((d) => d.codigo)].slice(0, 32);
  const f = fila(codigos.map((codigo, i) => ({ dia: i + 1, codigo })));
  const modulo = {
    versao: 1, formato: 'cifrado', jogo: SLUG, inicio: '2026-12-01', geradoEm: f.geradoEm, totalDias: f.dias.length,
    cifra: cifrar(JSON.stringify(f), chave, aadDaFila(SLUG)),
  };
  assert.ok(!JSON.stringify(modulo).includes(String(codigos[4])));
  assert.equal(JSON.parse(decifrar(modulo.cifra, chave, aadDaFila(SLUG))).dias.length, 32);
  const { handler } = montar({ ENV: 'x', VERCEL_ENV: 'development', JOGOS_SEGREDO_SESSAO: 's', JOGOS_CHAVE_FILAS: chave }, { ...JOGO, conteudo: { ...JOGO.conteudo, gerada: modulo } });
  const res = await get(handler);
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.ensaio, null, 'com chave e início, o dia é o real');
  assert.equal(res.corpo.numero, 5);
  assert.deepEqual(res.corpo.conteudo, { resposta: codigos[4] });
  assert.ok(!res.texto.includes(String(codigos[5])), 'nada de outro dia');
});
