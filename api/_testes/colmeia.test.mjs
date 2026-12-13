// Servidor de Colmeia (docs/jogos/colmeia/PLANO.md, seção 11, itens 3 e 4): gerador (determinismo, valores congelados,
// 365 dias, tempo e versões), definição e partida refeita pelo handler real. A semente real nunca aparece aqui: os testes
// usam a semente de ensaio (pública), sementes fixas de teste e uma chave temporária gerada a cada execução.
// Nenhum teste escreve letra ou palavra de um dia real: só hashes e contagens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import DEFINICAO from '../_lib/jogos/colmeia/jogo.js';
import { MAX_PALAVRAS_DIA, MAX_TENTATIVAS, MIN_PALAVRAS_DIA, _limparDicionarioPreparado, gerarV1, prepararDicionario, sortearDia } from '../_lib/jogos/colmeia/gerador.js';
import { DICIONARIO_V1 } from '../_lib/jogos/colmeia/dicionario.gerado.js';
import { validarDefinicao } from '../_lib/jogos/diario/definicao.js';
import { sementeDoDia } from '../_lib/jogos/diario/chaves.js';
import { gerarChave } from '../_lib/jogos/diario/cifra.js';
import { _limparCacheConteudo, conteudoDoDia } from '../_lib/jogos/diario/conteudo.js';
import { _limparCacheMotor } from '../_lib/jogos/diario/motor.js';
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { contemPalavrao } from '../_lib/moderacao.js';
import { BLOQUEIO } from '../../scripts/jogos/colmeia/bloqueio.mjs';
import { somarDias } from '../../src/jogos/diario/dia.js';
import { refazerPartida } from '../../src/jogos/diario/refazer.js';
import { codigoDaFaixa } from '../../src/jogos/diario/comunidade.js';
import { LIMITES, MAX_PALAVRAS, REGRAS, conteudoValido, indiceDoConteudo, percentualDe } from '../../src/jogos/colmeia/regras.js';
import { chaveDe, mascaraDe } from '../../src/jogos/colmeia/letras.js';
import { META } from '../../src/jogos/colmeia/meta.js';
import { AGORA, ENV, ENV_PRODUCAO, HOJE, capturarErros, chamar, cookieDe, redisContador, turnstileFalso } from './apoio-diario.mjs';

/** O dia gerado fica em memória por jogo, modo e dia (motor.js): cada teste começa sem ele. */
const limparCaches = () => { _limparCacheConteudo(); _limparCacheMotor(); };

const logs = capturarErros();
test.after(() => logs.restaurar());

const sha = (texto) => createHash('sha256').update(texto).digest('hex');
const semente = (k) => createHash('sha256').update(`hdl-jogos:colmeia:teste:semente:${k}`).digest();
const ensaio = (dia) => sementeDoDia({ slug: 'colmeia', dia, ensaio: true });
const quantil = (xs, p) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];
/** Impressão digital do dia: só o hash aparece em teste e em mensagem. */
const hashDoDia = (d) => sha(JSON.stringify([d.letras, d.centro, d.palavras]));

// ---------- Valores congelados ----------

// Estes valores acompanham o dicionário e o algoritmo da v1 (CM-07). Foram atualizados uma vez, depois da curadoria
// (bloqueios e acréscimos) e da regeneração do dicionário, e ficam congelados a partir da estreia: depois dela, qualquer
// mudança no texto do dicionário ou no sorteio é uma v2 com "desde" num dia futuro (docs/jogos/adr-010-colmeia.md).
const SHA_DICIONARIO_V1 = 'c4e9df4b8783b8d9f9c448985cd8683160b68e59a11496bd870ef7d32a71d65a';
const TOTAL_DICIONARIO_V1 = 8800;
/** SHA-256 de [letras, centro, palavras] do dia gerado pelas sementes fixas `semente(1)` a `semente(8)`. */
const DIAS_CONGELADOS = {
  1: '4f9d0fc40fa752d67ccf8788acc3327f54e332e6a416fac2b70ed3a6ef311f2f',
  2: '5b912779e718645a86e7ce3fd22f9a51f19ece54e6e7d51c06415e48e9768f68',
  3: 'bf4846c232aa921ef24001f1a7806159619debfbf834f26eaea828bdcc42e799',
  4: '2ccff46f1e89a414c4afea1330ea289ccfd4ca089491a23a857cdb3988aadd4a',
  5: '9c1bd974bd0acd2570b3e44960091b532f5307b127b1f30553e8f994124a8050',
  6: '53cd50bf1852d37953f0d00878f56d939f96c91587538b8246e7d4103b64410b',
  7: 'd1102e0a400712cb25ff156f6b5e7204a507b47421210e21189b9822f2156868',
  8: '45f9a2f7cf7f4fe14c4faf8683506b53347f5ed4386d520d68962fb7abe8d301',
};

test('valores congelados: o SHA-256 do texto do dicionário v1 não muda (a v1 é imutável)', () => {
  assert.equal(sha(DICIONARIO_V1.texto), SHA_DICIONARIO_V1, 'o texto do dicionário mudou: crie a v2 com "desde" no futuro');
  assert.equal(DICIONARIO_V1.sha256, SHA_DICIONARIO_V1);
  assert.equal(DICIONARIO_V1.total, TOTAL_DICIONARIO_V1);
  assert.equal(DICIONARIO_V1.versao, 1);
  assert.equal(DICIONARIO_V1.texto.split('\n').length, TOTAL_DICIONARIO_V1);
});

test('valores congelados: o dia gerado para 8 sementes fixas não muda', () => {
  for (const [k, esperado] of Object.entries(DIAS_CONGELADOS)) {
    assert.equal(hashDoDia(gerarV1(semente(k))), esperado, `a v1 mudou para a semente ${k}: crie a v2 com "desde" no futuro`);
  }
});

test('o dicionário tem formato válido: um por linha, só letras do português, * só no pangrama escolhível, ordem da chave', () => {
  const linhas = DICIONARIO_V1.texto.split('\n');
  assert.match(DICIONARIO_V1.texto, /^[*a-záàâãéêíóôõúç\n]+$/);
  let anterior = '';
  let escolhiveis = 0;
  const chaves = new Set();
  for (const linha of linhas) {
    const forma = linha.replace(/^\*/, '');
    const chave = chaveDe(forma);
    assert.ok(chave.length >= 4, 'palavra de 4 letras ou mais');
    assert.ok(!/[kwy]/.test(chave), 'sem k, w e y');
    assert.ok(!chaves.has(chave), 'chave única');
    chaves.add(chave);
    assert.ok(chave > anterior, 'em ordem da chave');
    anterior = chave;
    const bits = mascaraDe(chave).toString(2).replaceAll('0', '').length;
    assert.ok(bits <= 7, 'no máximo 7 letras distintas');
    if (linha.startsWith('*')) { escolhiveis++; assert.equal(bits, 7, 'só pangrama é escolhível'); }
  }
  assert.ok(escolhiveis > 500, 'há pangramas escolhíveis de sobra');
});

test('o dicionário não traz palavra bloqueada nem de moderação', () => {
  for (const linha of DICIONARIO_V1.texto.split('\n')) {
    const forma = linha.replace(/^\*/, '');
    assert.ok(!BLOQUEIO.has(chaveDe(forma)), 'na lista de bloqueio');
    assert.ok(!contemPalavrao(forma).bloqueado, 'na moderação');
  }
});

test('o dicionário é conferido pelo SHA-256: texto mexido nunca gera dia', () => {
  const real = prepararDicionario();
  assert.equal(real.formas.length, TOTAL_DICIONARIO_V1);
  assert.equal(real.masks.length, TOTAL_DICIONARIO_V1);
  assert.ok(real.pangramas.length > 0);
  // O módulo é congelado: não dá para mexer no texto nem no total.
  assert.ok(Object.isFrozen(DICIONARIO_V1));
  assert.throws(() => { 'use strict'; DICIONARIO_V1.texto = 'x'; }, TypeError);
});

// ---------- Determinismo ----------

test('determinismo: a mesma semente dá o mesmo dia em duas chamadas, e em outro processo também', () => {
  assert.deepEqual(gerarV1(semente(1)), gerarV1(semente(1)));
  _limparDicionarioPreparado();
  assert.equal(hashDoDia(gerarV1(semente(3))), DIAS_CONGELADOS[3], 'depois de reler o dicionário');
  const codigo = `
    import { createHash } from 'node:crypto';
    import { gerarV1 } from ${JSON.stringify(new URL('../_lib/jogos/colmeia/gerador.js', import.meta.url).href)};
    const s = createHash('sha256').update('hdl-jogos:colmeia:teste:semente:2').digest();
    const d = gerarV1(s);
    console.log(createHash('sha256').update(JSON.stringify([d.letras, d.centro, d.palavras])).digest('hex'));
  `;
  const outro = execFileSync(process.execPath, ['--input-type=module', '-e', codigo], { encoding: 'utf8' }).trim();
  assert.equal(outro, DIAS_CONGELADOS[2]);
});

test('sementes diferentes, dias diferentes e real versus ensaio dão dias diferentes', () => {
  assert.notEqual(hashDoDia(gerarV1(semente(1))), hashDoDia(gerarV1(semente(2))));
  assert.notEqual(hashDoDia(gerarV1(ensaio('2026-12-13'))), hashDoDia(gerarV1(ensaio('2026-12-14'))));
  const chave = gerarChave();
  const real = sementeDoDia({ chave, slug: 'colmeia', dia: '2026-12-13', ensaio: false });
  assert.notDeepEqual(real, ensaio('2026-12-13'));
  assert.notEqual(hashDoDia(gerarV1(real)), hashDoDia(gerarV1(ensaio('2026-12-13'))));
  // Cada jogo tem a própria semente: o dia da Colmeia nunca vale para outro jogo.
  assert.notDeepEqual(ensaio('2026-12-13'), sementeDoDia({ slug: 'coroas', dia: '2026-12-13', ensaio: true }));
});

// ---------- 365 dias de ensaio ----------

function conferirDia(d, rotulo) {
  assert.equal(d.versao, 1);
  assert.deepEqual(Object.keys(d), ['versao', 'letras', 'centro', 'palavras']);
  assert.equal(conteudoValido(d), true, rotulo);
  assert.match(d.letras, /^[a-z]{7}$/);
  assert.ok(!/[kwy]/.test(d.letras));
  assert.equal([...d.letras].sort().join(''), d.letras, 'letras em ordem alfabética');
  assert.equal(new Set(d.letras).size, 7);
  assert.ok(d.letras.includes(d.centro));
  assert.ok(d.palavras.length >= MIN_PALAVRAS_DIA && d.palavras.length <= MAX_PALAVRAS_DIA, `${rotulo}: ${d.palavras.length} palavras`);
  assert.ok(d.palavras.length <= MAX_PALAVRAS);
  const letras = mascaraDe(d.letras);
  const central = mascaraDe(d.centro);
  const chaves = d.palavras.map(chaveDe);
  assert.equal(new Set(chaves).size, chaves.length, 'chaves distintas');
  assert.deepEqual([...chaves].sort(), chaves, 'lista na ordem da chave');
  let pangramas = 0;
  for (const [i, p] of d.palavras.entries()) {
    const m = mascaraDe(chaves[i]);
    assert.ok((m & ~letras) === 0, `${rotulo}: só as letras do dia`);
    assert.ok((m & central) !== 0, `${rotulo}: com a central`);
    assert.ok(chaves[i].length >= 4);
    assert.ok(!BLOQUEIO.has(chaves[i]) && !contemPalavrao(p).bloqueado, `${rotulo}: palavra bloqueada na lista`);
    if (m === letras) pangramas++;
  }
  assert.ok(pangramas >= 1, `${rotulo}: ao menos um pangrama`);
}

test('365 dias de ensaio: de 20 a 70 palavras, central em todas, só as letras do dia, pangrama e nada bloqueado', () => {
  const vistos = new Set();
  const tentativas = [];
  for (let k = 0; k < 365; k++) {
    const dia = somarDias('2026-12-05', k);
    const r = sortearDia(ensaio(dia));
    conferirDia(r.conteudo, `dia ${k + 1}`);
    tentativas.push(r.tentativas);
    assert.ok(r.tentativas >= 1 && r.tentativas <= MAX_TENTATIVAS);
    assert.equal(indiceDoConteudo(r.conteudo).maximo > 0, true);
    vistos.add(hashDoDia(r.conteudo));
  }
  assert.ok(vistos.size >= 330, `os dias raramente se repetem (${vistos.size} diferentes em 365)`);
  assert.ok(Math.max(...tentativas) < MAX_TENTATIVAS / 2, 'o sorteio acerta a faixa com folga');
});

test('tempo, contando a primeira carga do dicionário: p99 até 50 ms e máximo até 200 ms', () => {
  _limparDicionarioPreparado();
  const tempos = [];
  for (let k = 0; k < 365; k++) {
    const t0 = performance.now();
    gerarV1(ensaio(somarDias('2026-12-05', k)));
    tempos.push(performance.now() - t0);
  }
  assert.ok(quantil(tempos, 0.99) <= 50, `p99 ${quantil(tempos, 0.99).toFixed(1)} ms`);
  assert.ok(Math.max(...tempos) <= 200, `máximo ${Math.max(...tempos).toFixed(1)} ms`);
});

test('o gerador aceita de 20 a 70 palavras (o teto das regras) em até 300 tentativas', () => {
  assert.equal(MIN_PALAVRAS_DIA, 20);
  assert.equal(MAX_PALAVRAS_DIA, 70);
  assert.equal(MAX_PALAVRAS_DIA, MAX_PALAVRAS);
  assert.equal(MAX_TENTATIVAS, 300);
});

// ---------- Versões ----------

test('versões: uma v2 com "desde" amanhã não muda o dia de hoje, mas vale amanhã', () => {
  limparCaches();
  const dia = '2026-12-05';
  const amanha = '2026-12-06';
  const v2 = { desde: amanha, gerar: () => ({ versao: 2, letras: 'x', centro: 'x', palavras: [] }) };
  const def = { slug: 'colmeia', conteudo: { tipo: 'gerado', inicio: null, versoes: [{ desde: null, gerar: gerarV1 }, v2] } };
  const base = { slug: 'colmeia', conteudo: { tipo: 'gerado', inicio: null, versoes: [{ desde: null, gerar: gerarV1 }] } };
  const env = { VERCEL_ENV: 'development' };
  const hoje = conteudoDoDia({ def, dia, env, estreia: null, agora: AGORA });
  const semV2 = conteudoDoDia({ def: base, dia, env, estreia: null, agora: AGORA });
  assert.equal(hoje.status, 'ativo');
  assert.deepEqual(hoje.desafio, semV2.desafio);
  assert.equal(hoje.desafio.versao, 1);
  assert.equal(conteudoDoDia({ def, dia: amanha, env, estreia: null, agora: AGORA }).desafio.versao, 2);
  limparCaches();
});

// ---------- Definição ----------

test('a definição é válida, usa o mesmo REGRAS do cliente e a meta está pronta', () => {
  assert.deepEqual(validarDefinicao(DEFINICAO), { ok: true, erros: [] });
  assert.equal(DEFINICAO.slug, 'colmeia');
  assert.equal(DEFINICAO.regras, REGRAS);
  assert.equal(META.pronto, true);
  assert.equal(META.slug, 'colmeia');
  assert.equal(DEFINICAO.conteudo.tipo, 'gerado');
  assert.deepEqual(DEFINICAO.conteudo.versoes.map((v) => v.desde), [null]);
  assert.equal(DEFINICAO.conteudo.versoes[0].gerar, gerarV1);
  assert.deepEqual(DEFINICAO.comunidade, { tipo: 'faixas', limites: [...LIMITES], melhorMenor: false });
  assert.equal(META.inicio, DEFINICAO.conteudo.inicio, 'o início do cliente e o do servidor são o mesmo');
});

test('a definição aceita início null ou data válida e rejeita o resto', () => {
  const com = (inicio) => ({ ...DEFINICAO, conteudo: { ...DEFINICAO.conteudo, inicio } });
  assert.equal(validarDefinicao(com('2026-12-20')).ok, true);
  assert.equal(validarDefinicao(com(null)).ok, true);
  assert.equal(validarDefinicao(com('amanhã')).ok, false);
  assert.equal(validarDefinicao(com('2026-13-40')).ok, false);
});

test('todo fim possível está na comunidade: 10 faixas, uma por nível, de 1% a 100%', () => {
  assert.equal(DEFINICAO.comunidade.limites.length + 1, 10);
  const vistas = new Set();
  for (let v = 0; v <= 100; v++) {
    const i = Number(codigoDaFaixa(DEFINICAO.comunidade.limites, v));
    assert.ok(Number.isInteger(i) && i >= 0 && i <= DEFINICAO.comunidade.limites.length, `valor ${v}`);
    vistas.add(i);
  }
  assert.equal(vistas.size, 10);
  // Pontos e máximos reais de 30 dias: todo percentual possível cai numa faixa.
  for (let k = 0; k < 30; k++) {
    const c = gerarV1(ensaio(somarDias('2026-12-05', k)));
    const x = indiceDoConteudo(c);
    for (let p = 0; p <= x.maximo; p++) {
      const i = Number(codigoDaFaixa(DEFINICAO.comunidade.limites, percentualDe(p, x.maximo)));
      assert.ok(i >= 0 && i <= 9);
    }
  }
});

test('paraOAparelho traz só letras, centro e palavras, e é pequeno (menos de 1 KB)', () => {
  const d = gerarV1(semente(1));
  const saida = DEFINICAO.paraOAparelho(d, { dia: '2026-12-13', numero: 1 });
  assert.deepEqual(Object.keys(saida), ['letras', 'centro', 'palavras']);
  assert.equal(saida.letras, d.letras);
  assert.equal(saida.centro, d.centro);
  assert.deepEqual(saida.palavras, d.palavras);
  assert.ok(!('versao' in saida));
  assert.ok(JSON.stringify(saida).length < 1024, `${JSON.stringify(saida).length} bytes`);
  for (let k = 0; k < 30; k++) {
    const t = JSON.stringify(DEFINICAO.paraOAparelho(gerarV1(ensaio(somarDias('2026-12-05', k))), { dia: '2026-12-05', numero: 1 }));
    assert.ok(t.length < 1024, `dia ${k}: ${t.length} bytes`);
  }
});

// ---------- Partida pelo handler real ----------

function montarHandler({ env = ENV, estreia = null, def = DEFINICAO, deps = {} } = {}) {
  const redis = redisContador();
  const handler = criarHandlerJogos({
    redis, env, agora: AGORA, fetchFn: turnstileFalso().fetchFn, diario: { jogos: { colmeia: def }, estreia }, ...deps,
  });
  return { redis, handler };
}
const pedir = (handler, args) => chamar(handler, { jogo: 'colmeia', ...args });
/** A mesma definição, com outro início (o do deploy da `main`). */
const comInicio = (inicio) => ({ ...DEFINICAO, conteudo: { ...DEFINICAO.conteudo, inicio } });

async function desafio(handler, dia = HOJE) {
  const res = await pedir(handler, { rota: 'desafio', query: { dia } });
  assert.equal(res.statusCode, 200);
  return { res, conteudo: res.corpo.conteudo };
}

test('GET desafio em ensaio entrega só letras, centro e palavras, de um dia gerado com a semente de ensaio', async () => {
  limparCaches();
  const { handler } = montarHandler();
  const { res, conteudo } = await desafio(handler);
  assert.equal(res.corpo.ensaio.conteudo, 'gerado');
  assert.equal(res.corpo.ensaio.filaReal, 'nao_se_aplica');
  assert.deepEqual(Object.keys(conteudo), ['letras', 'centro', 'palavras']);
  conferirDia({ versao: 1, ...conteudo }, 'ensaio');
  assert.deepEqual(conteudo, DEFINICAO.paraOAparelho(gerarV1(ensaio(HOJE))));
});

test('partida pelo handler em ensaio: registro legal dá 200 com percentual e faixa', async () => {
  limparCaches();
  const { handler } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const cookie = cookieDe(d);
  const total = conteudo.palavras.length;
  const metade = [...Array(Math.ceil(total / 2)).keys()];
  const jogadas = [...metade, { encerrar: true }];
  const esperado = refazerPartida(REGRAS, conteudo, jogadas);
  assert.ok(esperado);
  const ok = await pedir(handler, { method: 'POST', rota: 'resultado', cookie, body: { dia: HOJE, jogadas, turnstile: 't' } });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.corpo.codigo, esperado.codigo);
  assert.equal(ok.corpo.valor, esperado.valor);
});

test('partida pelo handler em ensaio: achar todas as palavras dá a Rainha (100%, última faixa) sem "encerrar"', async () => {
  limparCaches();
  const { handler } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const jogadas = [...conteudo.palavras.keys()].reverse();
  const r = await pedir(handler, { method: 'POST', rota: 'resultado', cookie: cookieDe(d), body: { dia: HOJE, jogadas, turnstile: 't' } });
  assert.equal(r.statusCode, 200);
  assert.equal(r.corpo.codigo, '9');
  assert.equal(r.corpo.valor, 100);
});

test('registro ilegal dá 400 resultado_invalido sem tocar o Redis: índice repetido, fora da lista, sem fim, depois do fim, 72 jogadas', async () => {
  limparCaches();
  const { handler, redis } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const cookie = cookieDe(d);
  const total = conteudo.palavras.length;
  const todas = [...Array(total).keys()];
  const antes = redis.comandos;
  for (const jogadas of [
    [], [0], [0, 1], // sem fim
    [0, 0, { encerrar: true }], // repetida
    [total, { encerrar: true }], [-1, { encerrar: true }], [0.5, { encerrar: true }], ['0', { encerrar: true }], // índice ruim
    [{ encerrar: true }], // encerrar sem palavra
    [0, { encerrar: true }, 1], [0, { encerrar: true }, { encerrar: true }], // depois do fim
    [...todas, { encerrar: true }], // depois da Rainha
    Array(72).fill(0), Array(72).fill({ encerrar: true }),
    [0, { encerrar: true, i: 1 }], [0, { encerrar: false }], [null], ['x'], [[]], [{}],
    [{ i: 0 }, { encerrar: true }],
  ]) {
    const r = await pedir(handler, { method: 'POST', rota: 'resultado', cookie, body: { dia: HOJE, jogadas, turnstile: 't' } });
    assert.equal(r.statusCode, 400, JSON.stringify(jogadas).slice(0, 80));
    assert.equal(r.corpo.codigo, 'resultado_invalido');
  }
  assert.equal(redis.comandos, antes, '0 comandos nos registros ilegais');
});

// ---------- Início próprio (CM-15): a Colmeia estreia no dia em que chega à `main` ----------

test('início no futuro: produção responde "sem desafio" (antes do início), com ou sem chave', async () => {
  const chave = gerarChave();
  for (const env of [ENV_PRODUCAO, { ...ENV_PRODUCAO, JOGOS_CHAVE_FILAS: chave }]) {
    limparCaches();
    const { handler } = montarHandler({ env, estreia: '2026-12-01', deps: { env } });
    const res = await pedir(handler, { rota: 'desafio', query: { dia: HOJE } });
    assert.equal(res.corpo.status, 'sem_desafio');
    assert.equal(res.corpo.motivo, 'antes_do_inicio');
    assert.equal(res.corpo.comecaEm, DEFINICAO.conteudo.inicio);
    assert.ok(!res.texto.includes('palavras'), 'sem lista do dia');
    assert.ok(!('conteudo' in res.corpo) || res.corpo.conteudo == null);
  }
  limparCaches();
});

test('início no futuro: prévia e máquina do dev ficam em ensaio (semente pública), mesmo com a chave', async () => {
  const chave = gerarChave();
  const esperado = DEFINICAO.paraOAparelho(gerarV1(ensaio(HOJE)));
  for (const vercel of ['preview', 'development']) {
    for (const extra of [{}, { JOGOS_CHAVE_FILAS: chave }]) {
      limparCaches();
      const env = { ...ENV, VERCEL_ENV: vercel, ...extra };
      const { handler } = montarHandler({ env, estreia: '2026-12-01', deps: { env } });
      const { res, conteudo } = await desafio(handler);
      assert.ok(res.corpo.ensaio, `${vercel}: com selo de ensaio`);
      assert.equal(res.corpo.ensaio.conteudo, 'gerado');
      assert.deepEqual(conteudo, esperado, `${vercel}: o dia de ensaio, nunca o real`);
    }
  }
  limparCaches();
});

test('no dia do início, produção com chave gera o dia real e ele é o #1; no dia seguinte, o #2', async () => {
  const chave = gerarChave();
  const env = { ...ENV_PRODUCAO, JOGOS_CHAVE_FILAS: chave };
  limparCaches();
  const { handler } = montarHandler({ env, estreia: '2026-12-01', def: comInicio(HOJE), deps: { env } });
  const { res, conteudo } = await desafio(handler);
  assert.equal(res.corpo.ensaio, null);
  assert.equal(res.corpo.numero, 1);
  assert.deepEqual(Object.keys(conteudo), ['letras', 'centro', 'palavras']);
  const real = sementeDoDia({ chave, slug: 'colmeia', dia: HOJE, ensaio: false });
  assert.deepEqual(conteudo, DEFINICAO.paraOAparelho(gerarV1(real)));
  assert.notDeepEqual(conteudo, DEFINICAO.paraOAparelho(gerarV1(ensaio(HOJE))), 'o dia real não é o de ensaio');
  // O servidor só entrega o dia de hoje: no dia seguinte (relógio adiantado), o mesmo jogo é o #2.
  const { handler: handlerAmanha } = montarHandler({ env, estreia: '2026-12-01', def: comInicio(HOJE), deps: { env, agora: AGORA + 24 * 3600 * 1000 } });
  const amanha = await pedir(handlerAmanha, { rota: 'desafio', query: { dia: '2026-12-06' } });
  assert.equal(amanha.corpo.status, 'ativo');
  assert.equal(amanha.corpo.numero, 2);
  assert.notDeepEqual(amanha.corpo.conteudo, conteudo);
  // Pedir o dia de ontem ao relógio de hoje é 409: o servidor não entrega outro dia.
  assert.equal((await pedir(handler, { rota: 'desafio', query: { dia: '2026-12-06' } })).statusCode, 409);
  // Um dia antes do início continua fechado.
  limparCaches();
  const { handler: handlerOntem } = montarHandler({ env, estreia: '2026-12-01', def: comInicio('2026-12-06'), deps: { env } });
  const ontem = await pedir(handlerOntem, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(ontem.corpo.status, 'sem_desafio');
  assert.equal(ontem.corpo.motivo, 'antes_do_inicio');
  limparCaches();
});

test('no dia do início, produção sem chave responde "indisponível", sem cair para o ensaio', async () => {
  limparCaches();
  const { handler } = montarHandler({ env: ENV_PRODUCAO, estreia: '2026-12-01', def: comInicio(HOJE) });
  const sem = await pedir(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(sem.corpo.status, 'sem_desafio');
  assert.equal(sem.corpo.motivo, 'indisponivel');
  assert.equal(sem.corpo.ensaio ?? null, null);
  assert.ok(!sem.texto.includes('letras'));
  limparCaches();
});

test('o resultado da produção real é refeito pelo servidor com o dia real do dia do início', async () => {
  const chave = gerarChave();
  const env = { ...ENV_PRODUCAO, JOGOS_CHAVE_FILAS: chave };
  limparCaches();
  const { handler, redis } = montarHandler({ env, estreia: '2026-12-01', def: comInicio(HOJE), deps: { env } });
  const { res: d, conteudo } = await desafio(handler);
  const cookie = cookieDe(d);
  const jogadas = [0, 1, 2, { encerrar: true }];
  const esperado = refazerPartida(REGRAS, conteudo, jogadas);
  const ok = await pedir(handler, { method: 'POST', rota: 'resultado', cookie, body: { dia: HOJE, jogadas, turnstile: 't' } });
  assert.equal(ok.statusCode, 200, ok.texto);
  assert.equal(ok.corpo.codigo, esperado.codigo);
  // Índice fora da lista de palavras do dia: a jogada é recusada e nada é gravado.
  const antes = redis.comandos;
  const ruim = await pedir(handler, { method: 'POST', rota: 'resultado', cookie, body: { dia: HOJE, jogadas: [conteudo.palavras.length, { encerrar: true }], turnstile: 't' } });
  assert.equal(ruim.statusCode, 400);
  assert.equal(redis.comandos, antes);
  limparCaches();
});

test('o log do servidor nunca traz letras nem palavras do dia', () => {
  const d = gerarV1(ensaio(HOJE));
  for (const linha of logs.linhas) {
    assert.ok(!linha.includes(d.letras), 'log com as letras');
    assert.ok(!linha.includes(JSON.stringify(d.palavras)) && !linha.includes(d.palavras.slice(0, 3).join(',')), 'log com a lista');
  }
});
