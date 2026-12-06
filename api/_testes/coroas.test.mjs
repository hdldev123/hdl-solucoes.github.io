// Servidor de Coroas (docs/jogos/coroas/PLANO.md, seção 9): resolvedores, gerador (determinismo, unicidade, valores
// congelados, tempo e versões), definição e partida refeita pelo handler real, em ensaio. A semente real nunca
// aparece aqui: os testes usam a semente de ensaio (pública), sementes fixas e uma chave temporária.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import DEFINICAO from '../_lib/jogos/coroas/jogo.js';
import { TAMANHO_V1_POR_DIA, gerarV1, tamanhoV1DoDia as tamanhoDoDia } from '../_lib/jogos/coroas/gerador.js';
import { contarSolucoes } from '../_lib/jogos/coroas/resolvedor.js';
import { deduzir } from '../_lib/jogos/coroas/deducao.js';
import { conferirTabuleiro } from '../_lib/jogos/coroas/conferir.js';
import { validarDefinicao } from '../_lib/jogos/diario/definicao.js';
import { sementeDoDia } from '../_lib/jogos/diario/chaves.js';
import { criarAleatorio } from '../_lib/jogos/diario/aleatorio.js';
import { gerarChave } from '../_lib/jogos/diario/cifra.js';
import { _limparCacheConteudo, conteudoDoDia } from '../_lib/jogos/diario/conteudo.js';
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { somarDias } from '../../src/jogos/diario/dia.js';
import { refazerPartida } from '../../src/jogos/diario/refazer.js';
import { codigoDaFaixa } from '../../src/jogos/diario/comunidade.js';
import { LIMITES_S, REGRAS, TEMPO_MINIMO_MS, lerRegioes } from '../../src/jogos/coroas/regras.js';
import { META } from '../../src/jogos/coroas/meta.js';
import { AGORA, ENV, ENV_PRODUCAO, HOJE, capturarErros, chamar, cookieDe, redisContador, turnstileFalso } from './apoio-diario.mjs';

const logs = capturarErros();
test.after(() => logs.restaurar());

const sha = (texto) => createHash('sha256').update(texto).digest('hex');
const semente = (k) => createHash('sha256').update(`hdl-jogos:coroas:teste:semente:${k}`).digest();
const ensaio = (dia) => sementeDoDia({ slug: 'coroas', dia, ensaio: true });
const quantil = (xs, p) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];

// ---------- Resolvedores ----------

/** Permutações de 0..n-1 (algoritmo de Heap). */
function* permutacoes(n) {
  const p = [...Array(n).keys()];
  const c = Array(n).fill(0);
  yield [...p];
  let i = 0;
  while (i < n) {
    if (c[i] < i) {
      const k = i % 2 ? c[i] : 0;
      [p[k], p[i]] = [p[i], p[k]];
      yield [...p];
      c[i]++;
      i = 0;
    } else { c[i] = 0; i++; }
  }
}

/** Oráculo independente: todas as permutações de colunas, conferidas casa a casa (uma por região, nenhuma das 8 vizinhas). */
function forcaBruta(n, regioes) {
  let total = 0;
  for (const p of permutacoes(n)) {
    const casas = p.map((c, r) => [r, c]);
    if (new Set(casas.map(([r, c]) => regioes[r * n + c])).size !== n) continue;
    let ok = true;
    for (let x = 0; x < n && ok; x++) {
      for (let y = x + 1; y < n && ok; y++) {
        if (Math.abs(casas[x][0] - casas[y][0]) <= 1 && Math.abs(casas[x][1] - casas[y][1]) <= 1) ok = false;
      }
    }
    if (ok) total++;
  }
  return total;
}

/** Regiões sorteadas: metade parte de uma posição válida (ao menos 1 solução), metade é puro acaso. */
function regioesSorteadas(n, a, comSolucao) {
  const regioes = Array.from({ length: n * n }, () => a.inteiro(n));
  if (!comSolucao) return regioes;
  let colunas;
  do colunas = a.embaralhar(Array.from({ length: n }, (_, c) => c));
  while (colunas.some((c, r) => r > 0 && Math.abs(c - colunas[r - 1]) <= 1));
  const ids = a.embaralhar(Array.from({ length: n }, (_, g) => g));
  colunas.forEach((c, r) => { regioes[r * n + c] = ids[r]; });
  return regioes;
}

test('contarSolucoes bate com a força bruta em 2.000 tabuleiros sorteados de 5×5 a 8×8', () => {
  const a = criarAleatorio(semente('resolvedores'));
  let comUma = 0;
  let comVarias = 0;
  for (let k = 0; k < 2000; k++) {
    const n = 5 + (k % 4);
    const regioes = regioesSorteadas(n, a, k % 2 === 0);
    const bruta = forcaBruta(n, regioes);
    const r = contarSolucoes(n, regioes, 1000);
    assert.equal(r.total, bruta, `n=${n} caso ${k}`);
    assert.equal(r.solucoes.length, r.total);
    assert.equal(contarSolucoes(n, regioes, 2).total, Math.min(2, bruta));
    if (bruta === 1) comUma++;
    if (bruta > 1) comVarias++;
    // Sempre que a dedução termina, a solução dela é a única da busca (e ela não resolve quem tem várias).
    const d = deduzir(n, regioes, { kMax: 3 });
    if (d.resolvido) {
      assert.equal(bruta, 1, `dedução resolveu um tabuleiro sem solução única (caso ${k})`);
      assert.deepEqual(d.coroas, r.solucoes[0]);
    }
  }
  assert.ok(comUma + comVarias > 100, 'o sorteio precisa cobrir tabuleiros com solução');
});

test('a dedução resolve os tabuleiros gerados e concorda com a busca', () => {
  for (let k = 0; k < 20; k++) {
    const dia = somarDias('2026-12-07', k);
    const t = gerarV1(ensaio(dia), { dia });
    const regioes = lerRegioes(t);
    const d = deduzir(t.n, regioes, { kMax: 3 });
    assert.equal(d.resolvido, true);
    assert.deepEqual(d.coroas, t.solucao);
    assert.equal(contarSolucoes(t.n, regioes, 2).total, 1);
    // Sem o confinamento, a dedução pode parar antes, mas nunca erra.
    const fraca = deduzir(t.n, regioes, { kMax: 1 });
    if (fraca.resolvido) assert.deepEqual(fraca.coroas, t.solucao);
  }
});

// ---------- Gerador ----------

const DIAS_CONGELADOS = { 7: '2026-12-07', 8: '2026-12-09', 9: '2026-12-11', 10: '2026-12-13' };
/** SHA-256 do texto `regioes` de duas sementes fixas por tamanho. Não pode mudar enquanto a v1 valer (CR-02). */
const CONGELADOS = {
  '7:1': 'dc3a318dba9f7cfff8901d3783f68c0fabbb0517609076fc3f07848a260f5869',
  '7:2': '6993dc8c6e892a29a94b5c0349198cd6746bf9f517d8f272a3e29e322f442d93',
  '8:1': 'd22fb7e30be1d3f6ddf47d54214c0db9a598d0ee2974909d43d776063a076c54',
  '8:2': 'f500080b335a61111f0390643032248591015f6e325c3dd76a90d85d4af51ab9',
  '9:1': 'b9aa24058884fc4ad56a5e3677dd6074f0768c92bbf420f3b46ee9fb23878cdb',
  '9:2': '9556b35aeb2e432cf6a82c29e7197c787a23f80a0a79dd08e22fe3d61ab18434',
  '10:1': '17dd170eebd4659f96e6c6c9361ae03f661c0dbeb5ccd355884976caab89321b',
  '10:2': '874c45ccebb3239d9ba1584c42fc8d9951f4d4d2e65c7ed702efcb29161c1a67',
};

test('valores congelados: o SHA-256 das regiões de 8 sementes fixas não muda (a v1 é imutável)', () => {
  for (const [chave, esperado] of Object.entries(CONGELADOS)) {
    const [n, k] = chave.split(':').map(Number);
    const t = gerarV1(semente(k), { dia: DIAS_CONGELADOS[n] });
    assert.equal(t.n, n);
    assert.equal(sha(t.regioes), esperado, `v1 mudou para ${chave}: crie uma versão nova com "desde" no futuro (docs/jogos/adr-008-coroas.md)`);
  }
});

test('determinismo: a mesma semente dá o mesmo tabuleiro, e em outro processo também', () => {
  for (const n of [7, 10]) {
    const dia = DIAS_CONGELADOS[n];
    assert.deepEqual(gerarV1(semente(1), { dia }), gerarV1(semente(1), { dia }));
  }
  const codigo = `
    import { createHash } from 'node:crypto';
    import { gerarV1 } from ${JSON.stringify(new URL('../_lib/jogos/coroas/gerador.js', import.meta.url).href)};
    const s = createHash('sha256').update('hdl-jogos:coroas:teste:semente:2').digest();
    console.log(createHash('sha256').update(gerarV1(s, { dia: '2026-12-11' }).regioes).digest('hex'));
  `;
  const outro = execFileSync(process.execPath, ['--input-type=module', '-e', codigo], { encoding: 'utf8' }).trim();
  assert.equal(outro, CONGELADOS['9:2']);
});

test('sementes e dias diferentes dão tabuleiros diferentes; real e ensaio também', () => {
  const dia = '2026-12-13';
  assert.notEqual(gerarV1(semente(1), { dia }).regioes, gerarV1(semente(2), { dia }).regioes);
  assert.notEqual(gerarV1(ensaio(dia), { dia }).regioes, gerarV1(ensaio(somarDias(dia, 7)), { dia: somarDias(dia, 7) }).regioes);
  const chave = gerarChave();
  const real = sementeDoDia({ chave, slug: 'coroas', dia, ensaio: false });
  assert.notDeepEqual(real, ensaio(dia));
  assert.notEqual(gerarV1(real, { dia }).regioes, gerarV1(ensaio(dia), { dia }).regioes);
});

test('o tamanho segue o dia da semana (CR-01)', () => {
  assert.deepEqual([...TAMANHO_V1_POR_DIA], [10, 7, 7, 8, 8, 9, 9]);
  const esperado = { '2026-12-07': 7, '2026-12-08': 7, '2026-12-09': 8, '2026-12-10': 8, '2026-12-11': 9, '2026-12-12': 9, '2026-12-13': 10 };
  for (const [dia, n] of Object.entries(esperado)) {
    assert.equal(tamanhoDoDia(dia), n, dia);
    assert.equal(gerarV1(semente(3), { dia }).n, n);
  }
});

test('365 dias de ensaio: solução única pelos dois resolvedores, regiões ligadas e tempo dentro da meta', () => {
  /** @type {Record<number, number[]>} */
  const tempos = { 7: [], 8: [], 9: [], 10: [] };
  const vistos = new Set();
  for (let k = 0; k < 365; k++) {
    const dia = somarDias('2026-12-05', k);
    const t0 = performance.now();
    const t = gerarV1(ensaio(dia), { dia });
    tempos[t.n].push(performance.now() - t0);
    assert.equal(t.n, tamanhoDoDia(dia));
    assert.equal(t.versao, 1);
    const c = conferirTabuleiro(t);
    assert.deepEqual(c.problemas, [], `dia ${dia}`);
    assert.ok(c.regioesDeUmaCasa <= 1);
    assert.equal(new Set(t.regioes).size, t.n);
    assert.equal(t.regioes.length, t.n * t.n);
    assert.match(t.regioes, /^[A-J]+$/);
    // As letras vêm na ordem em que aparecem na leitura.
    assert.equal([...new Set(t.regioes)].join(''), 'ABCDEFGHIJ'.slice(0, t.n));
    vistos.add(t.regioes);
  }
  assert.ok(vistos.size >= 360, 'os tabuleiros quase nunca se repetem');
  // Meta (seção 5.4): p99 de até 500 ms e máximo de até 1,5 s, em todos os tamanhos.
  for (const [n, xs] of Object.entries(tempos)) {
    assert.ok(quantil(xs, 0.99) <= 500, `${n}×${n}: p99 ${quantil(xs, 0.99).toFixed(0)} ms`);
    assert.ok(Math.max(...xs) <= 1500, `${n}×${n}: máximo ${Math.max(...xs).toFixed(0)} ms`);
  }
});

test('conferirTabuleiro acusa tabuleiro sem solução única, região solta e conteúdo inválido', () => {
  const dia = '2026-12-11';
  const t = gerarV1(semente(1), { dia });
  assert.equal(conferirTabuleiro(t).ok, true);
  // Duas regiões fundidas em uma (e a última letra some): conteúdo inválido.
  assert.equal(conferirTabuleiro({ ...t, regioes: t.regioes.replaceAll('B', 'A') }).ok, false);
  // Uma casa trocada de lugar vira outra região e quebra a unicidade ou a ligação, sem deixar de ser conteúdo válido.
  let achou = false;
  for (let i = 0; i < t.regioes.length && !achou; i++) {
    for (const letra of 'ABCDEFGHI') {
      if (letra === t.regioes[i]) continue;
      const mexido = t.regioes.slice(0, i) + letra + t.regioes.slice(i + 1);
      if (new Set(mexido).size !== t.n) continue;
      if (!conferirTabuleiro({ ...t, regioes: mexido }).ok) achou = true;
    }
  }
  assert.ok(achou);
  assert.equal(conferirTabuleiro({ ...t, solucao: t.solucao.map((c) => (c + 1) % t.n) }).ok, false);
});

test('versões: uma versão nova com "desde" no futuro não muda o tabuleiro de hoje', () => {
  _limparCacheConteudo();
  const dia = '2026-12-05';
  const amanha = '2026-12-06';
  const v2 = { desde: amanha, gerar: () => ({ versao: 2, n: 7, regioes: 'X'.repeat(49), solucao: [] }) };
  const def = { slug: 'coroas', conteudo: { tipo: 'gerado', versoes: [{ desde: null, gerar: gerarV1 }, v2] } };
  const base = { slug: 'coroas', conteudo: { tipo: 'gerado', versoes: [{ desde: null, gerar: gerarV1 }] } };
  const env = { VERCEL_ENV: 'development' };
  const hoje = conteudoDoDia({ def, dia, env, estreia: null, agora: AGORA });
  const semV2 = conteudoDoDia({ def: base, dia, env, estreia: null, agora: AGORA });
  assert.equal(hoje.status, 'ativo');
  assert.deepEqual(hoje.desafio, semV2.desafio);
  assert.equal(hoje.desafio.versao, 1);
  assert.equal(conteudoDoDia({ def, dia: amanha, env, estreia: null, agora: AGORA }).desafio.versao, 2);
});

// ---------- Definição ----------

test('a definição é válida, usa o mesmo objeto REGRAS do cliente e a meta está pronta', () => {
  assert.deepEqual(validarDefinicao(DEFINICAO), { ok: true, erros: [] });
  assert.equal(DEFINICAO.slug, 'coroas');
  assert.equal(DEFINICAO.regras, REGRAS);
  assert.equal(META.pronto, true);
  assert.equal(DEFINICAO.conteudo.tipo, 'gerado');
  assert.deepEqual(DEFINICAO.conteudo.versoes.map((v) => v.desde), [null]);
  assert.deepEqual(DEFINICAO.comunidade, { tipo: 'faixas', limites: [...LIMITES_S], melhorMenor: true });
});

test('todo fim possível está na comunidade: 17 faixas, da menor à última aberta', () => {
  assert.equal(LIMITES_S.length + 1, 17);
  for (const n of [7, 8, 9, 10]) {
    for (const s of [Math.ceil(TEMPO_MINIMO_MS[n] / 1000), 15, 16, 3600, 3601, 86400]) {
      const i = Number(codigoDaFaixa(DEFINICAO.comunidade.limites, s));
      assert.ok(i >= 0 && i <= DEFINICAO.comunidade.limites.length);
    }
  }
});

test('paraOAparelho traz só n e regiões (nunca a solução) e é pequeno', () => {
  const dia = '2026-12-13';
  const t = gerarV1(semente(1), { dia });
  const saida = DEFINICAO.paraOAparelho(t, { dia, numero: 1 });
  assert.deepEqual(Object.keys(saida), ['n', 'regioes']);
  assert.ok(!JSON.stringify(saida).includes('solucao'));
  assert.ok(JSON.stringify(saida).length < 150);
});

// ---------- Partida pelo handler real, em ensaio ----------

function montarHandler({ env = ENV, estreia = null, deps = {} } = {}) {
  const redis = redisContador();
  const handler = criarHandlerJogos({
    redis, env, agora: AGORA, fetchFn: turnstileFalso().fetchFn, diario: { jogos: { coroas: DEFINICAO }, estreia }, ...deps,
  });
  return { redis, handler };
}
const pedir = (handler, args) => chamar(handler, { jogo: 'coroas', ...args });

async function desafio(handler, dia = HOJE) {
  const res = await pedir(handler, { rota: 'desafio', query: { dia } });
  assert.equal(res.statusCode, 200);
  return { res, conteudo: res.corpo.conteudo };
}
/** A solução do tabuleiro entregue ao aparelho, achada pela busca (a única, por construção). */
const solucaoDe = (conteudo) => contarSolucoes(conteudo.n, lerRegioes(conteudo), 2).solucoes[0];

test('GET desafio em ensaio entrega só n e regiões, de um tabuleiro gerado do dia', async () => {
  _limparCacheConteudo();
  const { handler } = montarHandler();
  const { res, conteudo } = await desafio(handler);
  assert.equal(res.corpo.ensaio.conteudo, 'gerado');
  assert.equal(res.corpo.ensaio.filaReal, 'nao_se_aplica');
  assert.deepEqual(Object.keys(conteudo), ['n', 'regioes']);
  assert.equal(conteudo.n, 9, 'sábado é 9×9');
  assert.ok(!res.texto.includes('solucao'));
  assert.equal(conferirTabuleiro({ ...conteudo, solucao: solucaoDe(conteudo) }).ok, true);
});

test('registro legal dá 200 com a faixa do tempo; registro ilegal dá 400 resultado_invalido sem tocar o Redis', async () => {
  const { handler, redis } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const cookie = cookieDe(d);
  const coroas = solucaoDe(conteudo);
  const minimo = TEMPO_MINIMO_MS[conteudo.n];
  const errada = [...coroas];
  errada[0] = errada[1]; // coluna repetida

  const antes = redis.comandos;
  for (const jogadas of [
    [], [{ coroas, ms: 60000 }, { coroas, ms: 60000 }],
    [{ coroas: errada, ms: 60000 }],
    [{ coroas: coroas.slice(1), ms: 60000 }],
    [{ coroas: [...coroas, 0], ms: 60000 }],
    [{ coroas: coroas.map((c) => (c === 0 ? conteudo.n : c)), ms: 60000 }],
    [{ coroas, ms: minimo - 1 }],
    [{ coroas, ms: 0 }],
    [{ coroas, ms: -1 }],
    [{ coroas, ms: 1500.5 }],
    [{ coroas, ms: 86400001 }],
    [{ coroas, ms: '60000' }],
    [{ coroas }],
    [{ ms: 60000 }],
    [null], ['x'], [[]],
  ]) {
    const r = await pedir(handler, { method: 'POST', rota: 'resultado', cookie, body: { dia: HOJE, jogadas, turnstile: 't' } });
    assert.equal(r.statusCode, 400, JSON.stringify(jogadas).slice(0, 80));
    assert.equal(r.corpo.codigo, 'resultado_invalido');
  }
  assert.equal(redis.comandos, antes, '0 comandos nos registros ilegais');

  const jogadas = [{ coroas, ms: 134000 }];
  const ok = await pedir(handler, { method: 'POST', rota: 'resultado', cookie, body: { dia: HOJE, jogadas, turnstile: 't' } });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.corpo.codigo, codigoDaFaixa(LIMITES_S, 134));
  assert.equal(ok.corpo.valor, 134);
  assert.deepEqual(refazerPartida(REGRAS, conteudo, jogadas), { codigo: codigoDaFaixa(LIMITES_S, 134), valor: 134 });
});

test('o tempo no limite do mínimo vale, e abaixo dele não; as bordas das faixas ficam do lado certo', () => {
  const dia = '2026-12-11';
  const t = gerarV1(semente(1), { dia });
  const conteudo = { n: t.n, regioes: t.regioes };
  const minimo = TEMPO_MINIMO_MS[9];
  assert.equal(refazerPartida(REGRAS, conteudo, [{ coroas: t.solucao, ms: minimo }])?.valor, 5);
  assert.equal(refazerPartida(REGRAS, conteudo, [{ coroas: t.solucao, ms: minimo - 1 }]), null);
  assert.equal(refazerPartida(REGRAS, conteudo, [{ coroas: t.solucao, ms: 86400000 }])?.codigo, '16');
  assert.equal(refazerPartida(REGRAS, conteudo, [{ coroas: t.solucao, ms: 15999 }])?.codigo, '0');
  assert.equal(refazerPartida(REGRAS, conteudo, [{ coroas: t.solucao, ms: 16000 }])?.codigo, '1');
});

test('sem chave em produção, o desafio responde indisponível; com chave temporária, gera um tabuleiro real do dia', async () => {
  _limparCacheConteudo();
  const { handler: semChave } = montarHandler({ env: ENV_PRODUCAO, estreia: '2026-12-01' });
  const sem = await pedir(semChave, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(sem.corpo.status, 'sem_desafio');
  assert.equal(sem.corpo.motivo, 'indisponivel');

  _limparCacheConteudo();
  const chave = gerarChave();
  const env = { ...ENV_PRODUCAO, JOGOS_CHAVE_FILAS: chave };
  const { handler } = montarHandler({ env, estreia: '2026-12-01', deps: { env } });
  const { res, conteudo } = await desafio(handler);
  assert.equal(res.corpo.ensaio, null);
  assert.equal(res.corpo.numero, 5);
  assert.deepEqual(Object.keys(conteudo), ['n', 'regioes']);
  const { conteudo: doEnsaio } = await desafio(montarHandler().handler);
  assert.notEqual(conteudo.regioes, doEnsaio.regioes, 'o tabuleiro real não é o de ensaio');
  _limparCacheConteudo();
});

test('o log do servidor nunca traz tabuleiro nem solução', () => {
  const dia = '2026-12-13';
  const t = gerarV1(ensaio(dia), { dia });
  for (const linha of logs.linhas) {
    assert.ok(!linha.includes(t.regioes), 'log com tabuleiro');
    assert.ok(!/regioes|solucao/.test(linha));
  }
});
