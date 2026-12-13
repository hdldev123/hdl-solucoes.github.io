// Conteúdo do dia dos jogos diários: cifra, chaves, semente, aleatório, módulo de fila e modo do dia
// (docs/jogos/diario/PLANO.md, seções 4.3 e 4.8). Só dados fictícios; nenhuma chave real.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { cifrar, decifrar, gerarChave, chaveValida } from '../_lib/jogos/diario/cifra.js';
import { aadDaFila, CHAVE_ENSAIO, chaveDasFilas, sementeDoDia } from '../_lib/jogos/diario/chaves.js';
import { criarAleatorio } from '../_lib/jogos/diario/aleatorio.js';
import { validarEnvelopeFila, validarModuloFila } from '../_lib/jogos/diario/modulo-fila.js';
import { validarModuloFila as validarModuloFilaPa } from '../_lib/jogos/primeiro-acorde/validar-fila.js';
import { cifrar as cifrarPa, decifrar as decifrarPa, AAD_FILA } from '../_lib/jogos/primeiro-acorde/cifra.js';
import { ambienteDoServidor, modoDoDia, numeroNoModo } from '../_lib/jogos/diario/estreia.js';
import { _limparCacheConteudo, conteudoDoDia, infoEnsaio, inicioDoModulo } from '../_lib/jogos/diario/conteudo.js';

const CHAVE = gerarChave();
const ESTREIA = '2026-12-10';
const ANTES = '2026-12-05';
const DEPOIS = '2026-12-12'; // número 3 da fila real
const silencio = () => {};
const originalErro = console.error;
beforeEach(() => { _limparCacheConteudo(); console.error = silencio; });
test.afterEach(() => { console.error = originalErro; });

// ---- cifra ----
test('cifra: ida e volta com rótulo, e o rótulo é obrigatório', () => {
  const texto = JSON.stringify({ x: 'ação' });
  assert.equal(decifrar(cifrar(texto, CHAVE, 'a:fila:v1'), CHAVE, 'a:fila:v1'), texto);
  assert.throws(() => cifrar('x', CHAVE), /AAD obrigatório/);
  assert.throws(() => cifrar('x', CHAVE, ''), /AAD obrigatório/);
  assert.throws(() => decifrar(cifrar('x', CHAVE, 'a'), CHAVE), /AAD obrigatório/);
});

test('cifra: a fila de um jogo não decifra com o rótulo de outro', () => {
  const c = cifrar('segredo', CHAVE, aadDaFila('panelinhas'));
  assert.equal(decifrar(c, CHAVE, aadDaFila('panelinhas')), 'segredo');
  assert.throws(() => decifrar(c, CHAVE, aadDaFila('coroas')));
  assert.throws(() => decifrar(c, CHAVE, 'panelinhas:fila:v2'));
  assert.equal(aadDaFila('coroas'), 'coroas:fila:v1');
});

test('cifra: chave errada, dados e tag adulterados lançam', () => {
  const c = cifrar('segredo', CHAVE, 'r');
  assert.throws(() => decifrar(c, gerarChave(), 'r'));
  const dados = Buffer.from(c.dados, 'base64');
  dados[0] ^= 1;
  assert.throws(() => decifrar({ ...c, dados: dados.toString('base64') }, CHAVE, 'r'));
  const tag = Buffer.from(c.tag, 'base64');
  tag[0] ^= 1;
  assert.throws(() => decifrar({ ...c, tag: tag.toString('base64') }, CHAVE, 'r'));
  assert.throws(() => cifrar('x', 'curta', 'r'), /Chave inválida/);
  assert.equal(chaveValida(CHAVE), true);
  assert.equal(chaveValida('abc'), false);
});

test('cifra do PA: invólucro com o AAD do PA como padrão, compatível com a cifra comum', () => {
  const c = cifrarPa('x', CHAVE);
  assert.equal(decifrarPa(c, CHAVE), 'x');
  assert.equal(decifrar(c, CHAVE, AAD_FILA), 'x');
  assert.throws(() => decifrarPa(c, CHAVE, 'outro:aad'));
  assert.equal(AAD_FILA, 'primeiro-acorde:fila:v1');
});

// ---- chaves e semente ----
test('chaveDasFilas lê JOGOS_CHAVE_FILAS e devolve null sem ela', () => {
  assert.equal(chaveDasFilas({ JOGOS_CHAVE_FILAS: CHAVE }), CHAVE);
  assert.equal(chaveDasFilas({}), null);
  assert.equal(chaveDasFilas({ JOGOS_CHAVE_FILAS: '' }), null);
  assert.equal(chaveValida(CHAVE_ENSAIO), true);
});

test('semente: determinística, 32 bytes e diferente por jogo, dia, ensaio e chave', () => {
  const base = { chave: CHAVE, slug: 'coroas', dia: '2026-12-10', ensaio: false };
  const a = sementeDoDia(base);
  assert.equal(a.length, 32);
  assert.deepEqual(sementeDoDia({ ...base }), a);
  assert.notDeepEqual(sementeDoDia({ ...base, slug: 'colmeia' }), a);
  assert.notDeepEqual(sementeDoDia({ ...base, dia: '2026-12-11' }), a);
  assert.notDeepEqual(sementeDoDia({ ...base, ensaio: true }), a);
  assert.notDeepEqual(sementeDoDia({ ...base, chave: gerarChave() }), a);
});

test('semente de ensaio usa a chave de ensaio e ignora a chave real', () => {
  const base = { slug: 'coroas', dia: '2026-12-10', ensaio: true };
  assert.deepEqual(sementeDoDia({ ...base, chave: CHAVE }), sementeDoDia({ ...base, chave: null }));
  assert.deepEqual(sementeDoDia({ ...base, chave: gerarChave() }), sementeDoDia({ ...base, chave: CHAVE }));
});

test('semente: recusa chave ausente ou inválida no real, dia inválido e slug vazio', () => {
  assert.throws(() => sementeDoDia({ chave: null, slug: 'coroas', dia: '2026-12-10', ensaio: false }));
  assert.throws(() => sementeDoDia({ chave: 'x', slug: 'coroas', dia: '2026-12-10', ensaio: false }));
  assert.throws(() => sementeDoDia({ chave: CHAVE, slug: 'coroas', dia: '2026-13-40', ensaio: false }));
  assert.throws(() => sementeDoDia({ chave: CHAVE, slug: '', dia: '2026-12-10', ensaio: false }));
});

// ---- aleatório ----
test('aleatório: mesma semente, mesma sequência; semente diferente, outra', () => {
  const s = sementeDoDia({ chave: CHAVE, slug: 'coroas', dia: '2026-12-10', ensaio: false });
  const seq = (sem) => { const r = criarAleatorio(sem); return Array.from({ length: 50 }, () => r.inteiro(1000)); };
  assert.deepEqual(seq(s), seq(Buffer.from(s)));
  assert.notDeepEqual(seq(s), seq(sementeDoDia({ chave: CHAVE, slug: 'coroas', dia: '2026-12-11', ensaio: false })));
});

test('aleatório: valores fixos para a semente de 32 bytes zero (estável entre máquinas)', () => {
  const r = criarAleatorio(Buffer.alloc(32));
  const seq = Array.from({ length: 5 }, () => r.inteiro(100));
  const r2 = criarAleatorio(Buffer.alloc(32));
  assert.deepEqual(Array.from({ length: 5 }, () => r2.inteiro(100)), seq);
  assert.ok(seq.every((n) => Number.isInteger(n) && n >= 0 && n < 100));
});

test('aleatório: inteiro cobre o intervalo, embaralhar é permutação e não muda a lista', () => {
  const r = criarAleatorio(Buffer.alloc(32, 7));
  const vistos = new Set(Array.from({ length: 400 }, () => r.inteiro(6)));
  assert.deepEqual([...vistos].sort(), [0, 1, 2, 3, 4, 5]);
  assert.equal(r.inteiro(1), 0);
  const lista = [1, 2, 3, 4, 5, 6, 7, 8];
  const emb = r.embaralhar(lista);
  assert.deepEqual(lista, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...emb].sort(), lista);
  assert.deepEqual(r.embaralhar([]), []);
  assert.throws(() => r.inteiro(0));
  assert.throws(() => r.inteiro(1.5));
  assert.throws(() => criarAleatorio(Buffer.alloc(4)));
});

test('aleatório: sem viés evidente (cada posição recebe cada item perto de 1/3)', () => {
  const r = criarAleatorio(Buffer.alloc(32, 9));
  const conta = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const n = 3000;
  for (let i = 0; i < n; i++) r.embaralhar([0, 1, 2]).forEach((item, pos) => { conta[pos][item]++; });
  for (const linha of conta) for (const c of linha) assert.ok(Math.abs(c - n / 3) < n * 0.06, `contagem ${c}`);
});

// ---- módulo de fila ----
const moduloCifrado = (extra = {}) => ({
  versao: 1, formato: 'cifrado', jogo: 'panelinhas', inicio: null, geradoEm: '2026-12-04T12:00:00.000Z', totalDias: 3,
  cifra: { iv: Buffer.alloc(12).toString('base64'), tag: Buffer.alloc(16).toString('base64'), dados: Buffer.from('x').toString('base64') },
  ...extra,
});

test('módulo de fila: mensagens idênticas às do PA, e o invólucro do PA é a mesma função', () => {
  const casos = [
    null, [], {}, { versao: 2, formato: 'x', inicio: 'ontem' },
    moduloCifrado({ geradoEm: 'x', totalDias: 0, cifra: null }),
    moduloCifrado({ cifra: { iv: 'a', tag: 'b', dados: '' } }),
    { versao: 1, formato: 'aberto', inicio: null, fila: 3 },
    { versao: 1, formato: 'aberto', inicio: '2026-12-10', fila: {} },
  ];
  for (const m of casos) assert.deepEqual(validarModuloFila(m), validarModuloFilaPa(m));
  assert.equal(validarModuloFilaPa, validarModuloFila);
  assert.deepEqual(validarModuloFila(4).erros, ['módulo deve ser um objeto']);
  assert.deepEqual(validarModuloFila({ versao: 1, formato: 'aberto', inicio: null, fila: {} }).erros, []);
  assert.ok(validarModuloFila({ versao: 2, formato: 'x', inicio: 'ontem' }).erros.includes('versao deve ser 1'));
  assert.ok(validarModuloFila({ versao: 2, formato: 'x', inicio: 'ontem' }).erros.includes("formato deve ser 'cifrado' ou 'aberto'"));
});

test('módulo de fila: com a opção jogo, exige o mesmo jogo', () => {
  assert.equal(validarModuloFila(moduloCifrado(), { jogo: 'panelinhas' }).ok, true);
  const r = validarModuloFila(moduloCifrado({ jogo: 'coroas' }), { jogo: 'panelinhas' });
  assert.deepEqual(r.erros, ["jogo deve ser 'panelinhas'"]);
  assert.equal(validarModuloFila(moduloCifrado({ jogo: undefined }), { jogo: 'panelinhas' }).ok, false);
});

const filaDe = (jogo, n, extra = {}) => ({
  versao: 1, jogo, geradoEm: '2026-12-04T12:00:00.000Z', rascunho: false,
  dias: Array.from({ length: n }, (_, i) => ({ dia: i + 1, texto: `item ${i + 1}` })), ...extra,
});

test('envelope da fila: versão, jogo, data, rascunho e dias sem lacuna', () => {
  assert.equal(validarEnvelopeFila(filaDe('coroas', 3), { jogo: 'coroas', modo: 'final' }).ok, true);
  assert.deepEqual(validarEnvelopeFila(filaDe('coroas', 3), { jogo: 'panelinhas', modo: 'parcial' }).erros, ["jogo deve ser 'panelinhas'"]);
  const lacuna = filaDe('coroas', 3);
  lacuna.dias[1].dia = 5;
  assert.match(validarEnvelopeFila(lacuna, { jogo: 'coroas', modo: 'parcial' }).erros[0], /dia 2: dia deve ser 2/);
  assert.match(validarEnvelopeFila(filaDe('coroas', 3, { rascunho: true }), { jogo: 'coroas', modo: 'final' }).erros[0], /rascunho deve ser false/);
  assert.equal(validarEnvelopeFila(filaDe('coroas', 3, { rascunho: true }), { jogo: 'coroas', modo: 'parcial' }).ok, true);
  assert.equal(validarEnvelopeFila(filaDe('coroas', 0), { jogo: 'coroas', modo: 'parcial' }).ok, false);
  assert.equal(validarEnvelopeFila(null, { jogo: 'coroas', modo: 'parcial' }).ok, false);
});

// ---- modo do dia (tabela 4.3) ----
const modo = (env, dia, estreia, extra = {}) => modoDoDia({ env, dia, estreia, slug: 'panelinhas', ...extra }).modo;

test('modo: slug em JOGOS_PAUSADOS é pausado em qualquer ambiente', () => {
  const pausa = { JOGOS_PAUSADOS: 'coroas, panelinhas' };
  for (const v of ['production', 'preview', 'development', undefined, 'staging']) {
    assert.equal(modo({ ...pausa, VERCEL_ENV: v }, DEPOIS, ESTREIA), 'pausado');
  }
  assert.equal(modo({ JOGOS_PAUSADOS: 'coroas', VERCEL_ENV: 'production' }, DEPOIS, ESTREIA), 'real');
});

test('modo: produção antes da estreia, ou sem estreia, é antes (com comecaEm)', () => {
  assert.equal(modo({ VERCEL_ENV: 'production' }, ANTES, ESTREIA), 'antes');
  assert.equal(modo({ VERCEL_ENV: 'production' }, DEPOIS, null), 'antes');
  assert.equal(modoDoDia({ env: { VERCEL_ENV: 'production' }, dia: ANTES, estreia: ESTREIA, slug: 'x' }).comecaEm, ESTREIA);
  assert.equal(modoDoDia({ env: { VERCEL_ENV: 'production' }, dia: ANTES, estreia: null, slug: 'x' }).comecaEm, null);
});

test('modo: produção na estreia e depois dela é real', () => {
  assert.equal(modo({ VERCEL_ENV: 'production' }, ESTREIA, ESTREIA), 'real');
  assert.equal(modo({ VERCEL_ENV: 'production' }, DEPOIS, ESTREIA), 'real');
});

test('modo: VERCEL_ENV ausente, vazio ou desconhecido nunca entra em ensaio (vale produção)', () => {
  for (const v of [undefined, '', 'staging', 'Production', 'PREVIEW', 'test', 'x']) {
    assert.equal(ambienteDoServidor({ VERCEL_ENV: v }), 'producao');
    assert.equal(modo({ VERCEL_ENV: v }, ANTES, ESTREIA), 'antes');
    assert.equal(modo({ VERCEL_ENV: v }, ANTES, null), 'antes');
    assert.equal(modo({ VERCEL_ENV: v, JOGOS_CHAVE_FILAS: CHAVE }, DEPOIS, ESTREIA), 'real');
  }
});

test('modo: prévia antes da estreia ou sem estreia é ensaio; depois dela é real', () => {
  assert.equal(modo({ VERCEL_ENV: 'preview' }, ANTES, ESTREIA), 'ensaio');
  assert.equal(modo({ VERCEL_ENV: 'preview' }, DEPOIS, null), 'ensaio');
  assert.equal(modo({ VERCEL_ENV: 'preview' }, ESTREIA, ESTREIA), 'real');
  assert.equal(modo({ VERCEL_ENV: 'preview' }, DEPOIS, ESTREIA), 'real');
});

test('modo: máquina do dev (só development) antes da estreia é ensaio', () => {
  for (const v of ['development']) {
    assert.equal(ambienteDoServidor({ VERCEL_ENV: v }), 'local');
    assert.equal(modo({ VERCEL_ENV: v }, ANTES, ESTREIA), 'ensaio');
    assert.equal(modo({ VERCEL_ENV: v, JOGOS_CHAVE_FILAS: CHAVE }, ANTES, ESTREIA), 'ensaio');
    assert.equal(modo({ VERCEL_ENV: v }, DEPOIS, null), 'ensaio');
  }
});

test('modo: máquina do dev depois da estreia é ensaio sem chave e real com chave', () => {
  for (const v of ['development']) {
    assert.equal(modo({ VERCEL_ENV: v }, DEPOIS, ESTREIA), 'ensaio');
    assert.equal(modo({ VERCEL_ENV: v, JOGOS_CHAVE_FILAS: CHAVE }, DEPOIS, ESTREIA), 'real');
  }
});

test('modo: o início do módulo vence a estreia, só para aquele jogo', () => {
  const env = { VERCEL_ENV: 'production' };
  assert.equal(modoDoDia({ env, dia: '2026-12-12', estreia: ESTREIA, inicioDoModulo: '2026-12-20', slug: 'x' }).modo, 'antes');
  assert.equal(modoDoDia({ env, dia: '2026-12-20', estreia: ESTREIA, inicioDoModulo: '2026-12-20', slug: 'x' }).modo, 'real');
  assert.equal(modoDoDia({ env, dia: '2026-12-12', estreia: null, inicioDoModulo: '2026-12-01', slug: 'x' }).modo, 'real');
});

test('número: real conta da estreia; ensaio de exemplo gira pelos dias', () => {
  assert.equal(numeroNoModo({ modo: 'real', inicio: ESTREIA, dia: ESTREIA }), 1);
  assert.equal(numeroNoModo({ modo: 'real', inicio: ESTREIA, dia: DEPOIS }), 3);
  assert.equal(numeroNoModo({ modo: 'ensaio', inicio: null, dia: '2026-01-01', diasExemplo: 3 }), 1);
  assert.equal(numeroNoModo({ modo: 'ensaio', inicio: null, dia: '2026-01-04', diasExemplo: 3 }), 1);
  assert.equal(numeroNoModo({ modo: 'ensaio', inicio: null, dia: '2026-01-03', diasExemplo: 3 }), 3);
  assert.equal(numeroNoModo({ modo: 'ensaio', inicio: null, dia: '2026-01-11' }), 11);
});

// ---- conteúdo do dia ----
const validarFilaFicticia = (fila) => {
  const erros = fila.dias.flatMap((d, i) => (typeof d.texto === 'string' ? [] : [`dia ${i + 1}: texto`]));
  return { ok: erros.length === 0, erros };
};
const moduloReal = (slug, n, { chave = CHAVE, rascunho = false, inicio = null } = {}) => ({
  versao: 1, formato: 'cifrado', jogo: slug, inicio, geradoEm: '2026-12-04T12:00:00.000Z', totalDias: n,
  cifra: cifrar(JSON.stringify(filaDe(slug, n, { rascunho })), chave, aadDaFila(slug)),
});
const exemploFila = (slug) => ({
  versao: 1, formato: 'aberto', jogo: slug, inicio: null, fila: filaDe(slug, 3, { rascunho: false }),
});
const defFila = (gerada, slug = 'panelinhas') => ({
  slug, conteudo: { tipo: 'fila', gerada, exemplo: exemploFila(slug), validarFila: validarFilaFicticia },
});
const defGerado = (slug = 'coroas', versoes, inicio) => ({
  slug, conteudo: { tipo: 'gerado', ...(inicio === undefined ? {} : { inicio }), versoes: versoes ?? [{ desde: null, gerar: (sem, info) => ({ n: info.numero, a: sem.toString('hex').slice(0, 8) }) }] },
});
const pega = (def, dia, env, estreia = ESTREIA) => conteudoDoDia({ def, dia, env, estreia, agora: Date.parse('2026-12-12T12:00:00Z') });

test('conteúdo: produção antes da estreia não entrega nada e não decifra para o ensaio', () => {
  const r = pega(defFila(moduloReal('panelinhas', 5)), ANTES, { VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: CHAVE });
  assert.deepEqual(r, { status: 'sem_desafio', modo: 'antes', motivo: 'antes_do_inicio', comecaEm: ESTREIA, ensaio: null });
  assert.equal(pega(defFila(moduloReal('panelinhas', 5)), ANTES, { VERCEL_ENV: 'production' }, null).comecaEm, null);
});

test('conteúdo: produção na estreia entrega o dia 1 e depois o número certo; fila acaba em fila_encerrada', () => {
  const env = { VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: CHAVE };
  const def = defFila(moduloReal('panelinhas', 3));
  const r1 = pega(def, ESTREIA, env);
  assert.equal(r1.status, 'ativo');
  assert.equal(r1.numero, 1);
  assert.equal(r1.modo, 'real');
  assert.equal(r1.ensaio, null);
  assert.equal(r1.desafio.texto, 'item 1');
  assert.equal(pega(def, DEPOIS, env).desafio.texto, 'item 3');
  const fim = pega(def, '2026-12-13', env);
  assert.equal(fim.motivo, 'fila_encerrada');
});

test('conteúdo: produção sem chave, chave errada, módulo inválido ou fila ausente é indisponivel', () => {
  const prod = { VERCEL_ENV: 'production' };
  const def = defFila(moduloReal('panelinhas', 5));
  assert.equal(pega(def, DEPOIS, prod).motivo, 'indisponivel');
  assert.equal(pega(def, DEPOIS, { ...prod, JOGOS_CHAVE_FILAS: gerarChave() }).motivo, 'indisponivel');
  assert.equal(pega(def, DEPOIS, { ...prod, JOGOS_CHAVE_FILAS: 'curta' }).motivo, 'indisponivel');
  assert.equal(pega(defFila({ versao: 9 }), DEPOIS, { ...prod, JOGOS_CHAVE_FILAS: CHAVE }).motivo, 'indisponivel');
  assert.equal(pega(defFila(null), DEPOIS, { ...prod, JOGOS_CHAVE_FILAS: CHAVE }).motivo, 'indisponivel');
});

test('conteúdo: fila de outro jogo (AAD) ou com jogo trocado não vale', () => {
  const env = { VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: CHAVE };
  const deOutro = moduloReal('coroas', 5);
  assert.equal(pega(defFila({ ...deOutro, jogo: 'panelinhas' }), DEPOIS, env).motivo, 'indisponivel');
  assert.equal(pega(defFila(deOutro), DEPOIS, env).motivo, 'indisponivel');
});

test('conteúdo: rascunho não vale em produção, mas vale na prévia depois da estreia', () => {
  const def = defFila(moduloReal('panelinhas', 5, { rascunho: true }));
  assert.equal(pega(def, DEPOIS, { VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: CHAVE }).motivo, 'indisponivel');
  _limparCacheConteudo();
  assert.equal(pega(def, DEPOIS, { VERCEL_ENV: 'preview', JOGOS_CHAVE_FILAS: CHAVE }).status, 'ativo');
});

test('conteúdo: o início do módulo (não nulo) vale só para o jogo', () => {
  const env = { VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: CHAVE };
  const def = defFila(moduloReal('panelinhas', 5, { inicio: '2026-12-11' }));
  assert.equal(pega(def, DEPOIS, env).numero, 2);
  assert.equal(pega(def, '2026-12-10', env).comecaEm, '2026-12-11');
});

test('conteúdo: pausado devolve sem_desafio com motivo pausado', () => {
  const r = pega(defFila(moduloReal('panelinhas', 5)), DEPOIS, { VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: CHAVE, JOGOS_PAUSADOS: 'panelinhas' });
  assert.equal(r.status, 'sem_desafio');
  assert.equal(r.motivo, 'pausado');
});

test('conteúdo: ensaio na prévia entrega o exemplo, com a situação da fila real e sem o conteúdo dela', () => {
  const real = moduloReal('panelinhas', 5);
  const r = pega(defFila(real), ANTES, { VERCEL_ENV: 'preview', JOGOS_CHAVE_FILAS: CHAVE });
  assert.equal(r.status, 'ativo');
  assert.equal(r.modo, 'ensaio');
  assert.deepEqual(r.ensaio, { conteudo: 'exemplo', filaReal: 'ok', dias: 5 });
  assert.match(r.desafio.texto, /^item [123]$/);
  assert.equal(r.numero, ((Math.round((Date.parse(`${ANTES}T00:00:00Z`) - Date.parse('2026-01-01T00:00:00Z')) / 864e5)) % 3) + 1);
  // A resposta inteira não leva nada da fila real (os textos do exemplo e da real são os mesmos "item n", então confere o tamanho).
  assert.deepEqual(Object.keys(r.ensaio).sort(), ['conteudo', 'dias', 'filaReal']);
  assert.equal(JSON.stringify(r).includes(real.cifra.dados), false);
});

test('conteúdo: o ensaio informa cada situação da fila real', () => {
  const prev = { VERCEL_ENV: 'preview' };
  const sit = (gerada, env) => { _limparCacheConteudo(); return pega(defFila(gerada), ANTES, { ...prev, ...env }).ensaio; };
  assert.deepEqual(sit(moduloReal('panelinhas', 5), { JOGOS_CHAVE_FILAS: CHAVE }), { conteudo: 'exemplo', filaReal: 'ok', dias: 5 });
  assert.deepEqual(sit(moduloReal('panelinhas', 5), {}), { conteudo: 'exemplo', filaReal: 'sem_chave', dias: null });
  assert.deepEqual(sit(moduloReal('panelinhas', 5), { JOGOS_CHAVE_FILAS: gerarChave() }), { conteudo: 'exemplo', filaReal: 'invalida', dias: null });
  assert.deepEqual(sit({ versao: 3 }, { JOGOS_CHAVE_FILAS: CHAVE }), { conteudo: 'exemplo', filaReal: 'invalida', dias: null });
  assert.deepEqual(sit(null, { JOGOS_CHAVE_FILAS: CHAVE }), { conteudo: 'exemplo', filaReal: 'ausente', dias: null });
  _limparCacheConteudo();
  assert.deepEqual(infoEnsaio(defGerado(), prev), { conteudo: 'gerado', filaReal: 'nao_se_aplica', dias: null });
  assert.deepEqual(infoEnsaio(defFila(moduloReal('panelinhas', 2)), { JOGOS_CHAVE_FILAS: CHAVE }), { conteudo: 'exemplo', filaReal: 'ok', dias: 2 });
});

test('conteúdo: ensaio na máquina do dev, antes da estreia e depois dela sem chave, usa o exemplo', () => {
  const real = defFila(moduloReal('panelinhas', 5));
  const a = pega(real, ANTES, { VERCEL_ENV: 'development' });
  assert.equal(a.modo, 'ensaio');
  assert.equal(a.ensaio.filaReal, 'sem_chave');
  const b = pega(real, DEPOIS, { VERCEL_ENV: 'development' });
  assert.equal(b.modo, 'ensaio');
  assert.equal(b.ensaio.conteudo, 'exemplo');
  assert.equal(pega(real, DEPOIS, { VERCEL_ENV: 'development' }, null).modo, 'ensaio');
});

test('conteúdo: máquina do dev depois da estreia com chave entrega a fila real', () => {
  const r = pega(defFila(moduloReal('panelinhas', 5)), DEPOIS, { VERCEL_ENV: 'development', JOGOS_CHAVE_FILAS: CHAVE });
  assert.equal(r.modo, 'real');
  assert.equal(r.numero, 3);
  assert.equal(r.ensaio, null);
});

test('conteúdo: exemplo inválido no ensaio é indisponivel, com a situação da fila real', () => {
  const def = defFila(null);
  def.conteudo.exemplo = { fila: { versao: 1 } };
  const r = pega(def, ANTES, { VERCEL_ENV: 'preview' });
  assert.equal(r.status, 'sem_desafio');
  assert.equal(r.motivo, 'indisponivel');
  assert.equal(r.ensaio.filaReal, 'ausente');
});

test('conteúdo gerado: ensaio usa a semente de ensaio, e a real muda por dia e por jogo', () => {
  const def = defGerado('coroas');
  const e1 = pega(def, ANTES, { VERCEL_ENV: 'preview', JOGOS_CHAVE_FILAS: CHAVE });
  const e2 = pega(def, ANTES, { VERCEL_ENV: 'preview', JOGOS_CHAVE_FILAS: gerarChave() });
  assert.equal(e1.modo, 'ensaio');
  assert.deepEqual(e1.ensaio, { conteudo: 'gerado', filaReal: 'nao_se_aplica', dias: null });
  assert.deepEqual(e1.desafio, e2.desafio); // semente de ensaio pública: não depende da chave
  const env = { VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: CHAVE };
  const r1 = pega(def, DEPOIS, env);
  assert.equal(r1.modo, 'real');
  assert.equal(r1.numero, 3);
  assert.deepEqual(pega(def, DEPOIS, env).desafio, r1.desafio);
  assert.notDeepEqual(pega(def, '2026-12-13', env).desafio.a, r1.desafio.a);
  assert.notDeepEqual(pega(defGerado('colmeia'), DEPOIS, env).desafio.a, r1.desafio.a);
  const ens = pega(def, DEPOIS, { VERCEL_ENV: 'preview', JOGOS_CHAVE_FILAS: CHAVE }, null);
  assert.equal(ens.modo, 'ensaio');
  assert.notEqual(ens.desafio.a, r1.desafio.a); // ensaio e real nunca coincidem
});

test('conteúdo gerado: produção sem chave é indisponivel; a semente de ensaio nunca serve à produção', () => {
  const def = defGerado('coroas');
  assert.equal(pega(def, DEPOIS, { VERCEL_ENV: 'production' }).motivo, 'indisponivel');
  assert.equal(pega(def, DEPOIS, { VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: 'curta' }).motivo, 'indisponivel');
  assert.equal(pega(def, ANTES, { VERCEL_ENV: 'production' }).motivo, 'antes_do_inicio');
  assert.equal(pega(def, DEPOIS, { VERCEL_ENV: 'staging' }).motivo, 'indisponivel');
});

test('conteúdo gerado: `conteudo.inicio` vence a estreia conjunta (modo, número e inicioDoModulo)', () => {
  const prod = { VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: CHAVE };
  const prev = { VERCEL_ENV: 'preview', JOGOS_CHAVE_FILAS: CHAVE };
  const def = defGerado('colmeia', undefined, '2026-12-20');
  assert.equal(inicioDoModulo(def), '2026-12-20');
  assert.equal(inicioDoModulo(defGerado('coroas')), null);
  assert.equal(inicioDoModulo(defGerado('coroas', undefined, null)), null);
  assert.equal(inicioDoModulo(defGerado('coroas', undefined, '2026-13-40')), null);
  // Antes do início próprio (mesmo depois da estreia conjunta): produção bloqueia, prévia ensaia.
  assert.deepEqual(pega(def, DEPOIS, prod), { status: 'sem_desafio', modo: 'antes', motivo: 'antes_do_inicio', comecaEm: '2026-12-20', ensaio: null });
  const realDia1 = pega(def, '2026-12-20', prod).desafio;
  for (const ambiente of [prev, { VERCEL_ENV: 'development', JOGOS_CHAVE_FILAS: CHAVE }]) {
    const ens = pega(def, DEPOIS, ambiente);
    assert.equal(ens.status, 'ativo', ambiente.VERCEL_ENV);
    assert.equal(ens.modo, 'ensaio', ambiente.VERCEL_ENV);
    assert.deepEqual(ens.ensaio, { conteudo: 'gerado', filaReal: 'nao_se_aplica', dias: null });
    // Semente de ensaio: igual com outra chave e diferente do desafio real do dia 1.
    assert.deepEqual(ens.desafio, pega(def, DEPOIS, { ...ambiente, JOGOS_CHAVE_FILAS: gerarChave() }).desafio);
    assert.notDeepEqual(ens.desafio, realDia1);
  }
  // No dia do início é o #1; depois, segue contando.
  const d1 = pega(def, '2026-12-20', prod);
  assert.equal(d1.modo, 'real');
  assert.equal(d1.numero, 1);
  assert.equal(pega(def, '2026-12-22', prod).numero, 3);
  assert.equal(pega(def, '2026-12-20', prev).numero, 1);
  // Sem estreia conjunta, o início próprio basta.
  assert.equal(pega(def, '2026-12-20', prod, null).numero, 1);
  // Sem `inicio`, nada muda: vale a estreia conjunta (Coroas).
  assert.equal(pega(defGerado('coroas'), ESTREIA, prod).numero, 1);
});

test('conteúdo gerado: a versão do gerador só vale a partir do `desde`', () => {
  const versoes = [
    { desde: '2026-12-12', gerar: () => ({ v: 2 }) },
    { desde: null, gerar: () => ({ v: 1 }) },
  ];
  const env = { VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: CHAVE };
  assert.equal(pega(defGerado('coroas', versoes), '2026-12-11', env).desafio.v, 1);
  assert.equal(pega(defGerado('coroas', versoes), '2026-12-12', env).desafio.v, 2);
  const erra = [{ desde: null, gerar: () => { throw new Error('x'); } }];
  assert.equal(pega(defGerado('coroas', erra), DEPOIS, env).motivo, 'indisponivel');
});

test('conteúdo: falha de fila fica guardada por 1 minuto e depois relê', () => {
  const def = defFila(moduloReal('panelinhas', 5));
  const t0 = Date.parse('2026-12-12T12:00:00Z');
  const chamar = (env, agora) => conteudoDoDia({ def, dia: DEPOIS, env, estreia: ESTREIA, agora });
  assert.equal(chamar({ VERCEL_ENV: 'production' }, t0).motivo, 'indisponivel');
  assert.equal(chamar({ VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: CHAVE }, t0 + 30_000).motivo, 'indisponivel');
  assert.equal(chamar({ VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: CHAVE }, t0 + 61_000).status, 'ativo');
});

test('conteúdo: os logs não trazem conteúdo nem chave', () => {
  const linhas = [];
  console.error = (...a) => linhas.push(a.join(' '));
  pega(defFila(moduloReal('panelinhas', 5)), DEPOIS, { VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: gerarChave() });
  assert.ok(linhas.length > 0);
  for (const l of linhas) {
    assert.match(l, /^\[jogos-diarios\] panelinhas: fila indisponível: /);
    assert.equal(l.includes(CHAVE), false);
  }
});

// ---- revisão: antes/pausado sem ler a fila, fila aberta em produção, log só com contagem ----
test('conteúdo: nos modos antes e pausado a fila não é lida nem decifrada (sem log de chave ausente)', () => {
  const linhas = [];
  console.error = (...a) => linhas.push(a.join(' '));
  const def = defFila(moduloReal('panelinhas', 5, { inicio: '2026-12-11' }));
  const antes = pega(def, '2026-12-10', { VERCEL_ENV: 'production' }); // sem chave
  assert.equal(antes.motivo, 'antes_do_inicio');
  assert.equal(antes.comecaEm, '2026-12-11'); // o início do módulo vem sem decifrar
  const pausado = pega(def, DEPOIS, { VERCEL_ENV: 'production', JOGOS_PAUSADOS: 'panelinhas' });
  assert.equal(pausado.motivo, 'pausado');
  assert.deepEqual(linhas, []);
  assert.equal(infoEnsaio(def, { VERCEL_ENV: 'production' }).filaReal, 'sem_chave'); // fora desses modos a leitura segue valendo
});

test('conteúdo: fila real em formato aberto não vale em produção, mas vale fora dela', () => {
  const aberto = { versao: 1, formato: 'aberto', jogo: 'panelinhas', inicio: null, fila: filaDe('panelinhas', 5, { rascunho: false }) };
  const def = defFila(aberto);
  assert.equal(pega(def, DEPOIS, { VERCEL_ENV: 'production' }).motivo, 'indisponivel');
  assert.equal(pega(def, DEPOIS, { VERCEL_ENV: 'staging' }).motivo, 'indisponivel');
  assert.equal(pega(def, DEPOIS, { VERCEL_ENV: 'production' }).motivo, 'indisponivel');
  _limparCacheConteudo();
  assert.equal(pega(def, DEPOIS, { VERCEL_ENV: 'preview' }).status, 'ativo');
});

test('conteúdo: fila inválida loga só a contagem de problemas, nunca as mensagens do validador', () => {
  const linhas = [];
  console.error = (...a) => linhas.push(a.join(' '));
  const def = defFila(moduloReal('panelinhas', 3));
  def.conteudo.validarFila = () => ({ ok: false, erros: ['dia 1: SEGREDO-DA-FILA', 'dia 2: outro'] });
  const r = pega(def, DEPOIS, { VERCEL_ENV: 'production', JOGOS_CHAVE_FILAS: CHAVE });
  assert.equal(r.motivo, 'indisponivel');
  assert.equal(linhas.length, 1);
  assert.match(linhas[0], /fila inválida \(2 problema\(s\)\)/);
  assert.equal(linhas[0].includes('SEGREDO'), false);
});
