// Regras de Colmeia (docs/jogos/colmeia/PLANO.md, seção 11, item 1). Só conteúdos inventados (letras e "palavras" sem
// sentido): nenhum dia real aparece aqui.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIMITES, MAX_PALAVRAS, NIVEIS, REGRAS, avaliarTentativa, conteudoValido, indiceDoConteudo, nivelDe, percentualDe,
  pontosDaPalavra, pontosParaPercentual, resumoDaPartida,
} from './regras.js';
import { chaveDe, mascaraDe, pontosDe } from './letras.js';
import { reproduzirPartida, refazerPartida } from '../diario/refazer.js';
import { codigoDaFaixa } from '../diario/comunidade.js';

const LETRAS = 'acdefgo';
const CENTRO = 'a';

/** Conteúdo pequeno e escrito à mão: pangrama, acento, cedilha e palavras de 4, 5 e 6 letras. Máximo 22 pontos. */
const PEQUENO = {
  versao: 1,
  letras: LETRAS,
  centro: CENTRO,
  palavras: ['cadefgo', 'café', 'fogaça', 'gado'],
};

/** Conteúdo de máximo 100: o percentual de cada subconjunto é a soma dos pontos. 14 + 10 + 70 + 6 = 100. */
function conteudoDeCem() {
  const palavras = [
    'cadefgo', // pangrama: 7 + 7 = 14
    'aaaa', 'aaac', 'aaad', 'aaae', 'aaaf', 'aaag', 'aaao', 'aaca', 'aada', 'aaea', // dez de 4 letras: 1 ponto cada
    'aaaaaaaaac', 'aaaaaaaaad', 'aaaaaaaaae', 'aaaaaaaaaf', 'aaaaaaaaag', 'aaaaaaaaao', 'aaaaaaaacc', // sete de 10 letras
    'aaaaac', // 6 letras: 6 pontos
  ];
  return { versao: 1, letras: LETRAS, centro: CENTRO, palavras: palavras.sort() };
}
const CEM = conteudoDeCem();

/** Conteúdo com 70 palavras (o teto), todas válidas. */
function conteudoDeSetenta() {
  const palavras = ['cadefgo'];
  for (const x of LETRAS) for (const y of LETRAS) for (const z of LETRAS) palavras.push(`${x}${y}${z}a`);
  const unicas = [...new Set(palavras)];
  return { versao: 1, letras: LETRAS, centro: CENTRO, palavras: unicas.slice(0, MAX_PALAVRAS) };
}
const SETENTA = conteudoDeSetenta();

/** Gerador pseudoaleatório pequeno, com semente fixa (mulberry32). */
function aleatorio(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pontosDe_ = (conteudo, indices) => indices.reduce((s, i) => s + pontosDaPalavra(conteudo, i), 0);
const estadoCom = (...achadas) => ({ achadas });

/** Subconjunto de índices cuja soma de pontos é exatamente `alvo` (programação dinâmica). */
function subconjunto(conteudo, alvo) {
  const pts = conteudo.palavras.map((_, i) => pontosDaPalavra(conteudo, i));
  const alcance = new Map([[0, []]]);
  pts.forEach((p, i) => {
    for (const [soma, lista] of [...alcance]) if (!alcance.has(soma + p)) alcance.set(soma + p, [...lista, i]);
  });
  return alcance.get(alvo) ?? null;
}

// ---------- Conteúdo ----------

test('os conteúdos de teste são válidos e têm os pontos esperados', () => {
  assert.equal(conteudoValido(PEQUENO), true);
  assert.equal(conteudoValido(CEM), true);
  assert.equal(conteudoValido(SETENTA), true);
  assert.equal(SETENTA.palavras.length, MAX_PALAVRAS);
  assert.equal(indiceDoConteudo(PEQUENO).maximo, 14 + 1 + 6 + 1);
  assert.equal(indiceDoConteudo(CEM).maximo, 100);
  assert.equal(indiceDoConteudo(PEQUENO).totalPangramas, 1);
  assert.deepEqual(indiceDoConteudo(PEQUENO).chaves, ['cadefgo', 'cafe', 'fogaca', 'gado']);
});

test('conteúdo inválido: letras, centro e palavras fora das regras', () => {
  const base = PEQUENO;
  const ruins = [
    null, undefined, 'x', 5, [], {},
    { ...base, letras: 'acdefg' }, // 6 letras
    { ...base, letras: 'acdefgoh' }, // 8 letras
    { ...base, letras: 'acdefgg' }, // repetida
    { ...base, letras: 'ogfedca' }, // fora de ordem
    { ...base, letras: 'acdefgk', palavras: ['cadefgk'] }, // k proibido
    { ...base, letras: 'acdefgw', palavras: ['cadefgw'] },
    { ...base, letras: 'acdefgy', palavras: ['cadefgy'] },
    { ...base, letras: 'ACDEFGO' },
    { ...base, letras: 'áceford' },
    { ...base, letras: 7 },
    { ...base, centro: 'b' }, // fora das letras
    { ...base, centro: 'ac' },
    { ...base, centro: '' },
    { ...base, centro: 1 },
    { ...base, palavras: [] },
    { ...base, palavras: 'cadefgo' },
    { ...base, palavras: ['café'] }, // sem pangrama
    { ...base, palavras: ['cadefgo', 'cae'] }, // curta
    { ...base, palavras: ['cadefgo', 'cafeb'] }, // letra fora
    { ...base, palavras: ['cadefgo', 'ogod'] }, // sem a central
    { ...base, palavras: ['cadefgo', 'café', 'cafe'] }, // mesma chave
    { ...base, palavras: ['cadefgo', 'CAFÉ', 'café'] },
    { ...base, palavras: ['cadefgo', 5] },
    { ...base, palavras: ['cadefgo', 'ca-fe'] },
    { ...base, palavras: ['cadefgo', `${'a'.repeat(50)}`] }, // longa demais
    { ...base, palavras: [...SETENTA.palavras, 'aaaaa'] }, // 71
  ];
  for (const ruim of ruins) assert.equal(conteudoValido(ruim), false, JSON.stringify(ruim));
  assert.equal(indiceDoConteudo({ ...base, centro: 'b' }), null);
  assert.equal(indiceDoConteudo(null), null);
});

test('conteúdo inválido faz lerJogada devolver null, mesmo com jogada boa', () => {
  const invalido = { ...PEQUENO, centro: 'b' };
  assert.equal(REGRAS.lerJogada(0, invalido), null);
  assert.equal(REGRAS.lerJogada({ encerrar: true }, invalido), null);
  assert.equal(REGRAS.lerJogada(0, null), null);
  assert.deepEqual(REGRAS.aplicar(REGRAS.estadoInicial(), { i: 0 }, invalido), { ok: false, codigo: 'conteudo_invalido' });
});

// ---------- lerJogada ----------

test('lerJogada: aceita índice inteiro da lista ou exatamente { encerrar: true }, e nada mais', () => {
  assert.deepEqual(REGRAS.lerJogada(0, PEQUENO), { i: 0 });
  assert.deepEqual(REGRAS.lerJogada(3, PEQUENO), { i: 3 });
  assert.deepEqual(REGRAS.lerJogada({ encerrar: true }, PEQUENO), { encerrar: true });
  for (const ruim of [
    -1, 4, 100, 1.5, NaN, Infinity, '0', '', null, undefined, true, false, [], [0], {}, { i: 0 }, { encerrar: false },
    { encerrar: 1 }, { encerrar: 'true' }, { encerrar: true, i: 0 }, { encerrar: true, extra: 1 }, () => 0,
  ]) assert.equal(REGRAS.lerJogada(ruim, PEQUENO), null, String(JSON.stringify(ruim)));
});

// ---------- aplicar ----------

test('aplicar: palavra nova, pangrama, repetida e encerrar sem palavra', () => {
  const inicial = REGRAS.estadoInicial();
  assert.deepEqual(inicial, { achadas: [] });
  const achou = REGRAS.aplicar(inicial, { i: 1 }, PEQUENO);
  assert.deepEqual(achou, { ok: true, estado: { achadas: [1] }, fim: null, ultimaAcao: 'achou' });
  const pangrama = REGRAS.aplicar(achou.estado, { i: 0 }, PEQUENO);
  assert.equal(pangrama.ultimaAcao, 'pangrama');
  assert.deepEqual(pangrama.estado, { achadas: [1, 0] });
  assert.equal(pangrama.fim, null);
  assert.deepEqual(REGRAS.aplicar(achou.estado, { i: 1 }, PEQUENO), { ok: false, codigo: 'repetida' });
  assert.deepEqual(REGRAS.aplicar(inicial, { encerrar: true }, PEQUENO), { ok: false, codigo: 'vazia' });
});

test('encerrar com palavra dá o percentual e a faixa; a última palavra dá Rainha automática', () => {
  const r = REGRAS.aplicar(estadoCom(1), { encerrar: true }, PEQUENO); // 1 de 22 pontos = 4%
  assert.deepEqual(r.fim, { codigo: codigoDaFaixa(LIMITES, 4), valor: 4 });
  assert.equal(r.ultimaAcao, 'encerrou');
  const rainha = REGRAS.aplicar(estadoCom(0, 1, 2), { i: 3 }, PEQUENO);
  assert.deepEqual(rainha.fim, { codigo: codigoDaFaixa(LIMITES, 100), valor: 100 });
  assert.equal(rainha.fim.codigo, '9');
  assert.equal(rainha.ultimaAcao, 'rainha');
  // A palavra que não é a última não fecha a partida.
  assert.equal(REGRAS.aplicar(estadoCom(0, 1), { i: 2 }, PEQUENO).fim, null);
});

test('encerrar não muda o estado e a Rainha não depende da ordem das palavras', () => {
  const estado = estadoCom(2, 0);
  const copia = JSON.stringify(estado);
  const r = REGRAS.aplicar(estado, { encerrar: true }, PEQUENO);
  assert.equal(JSON.stringify(estado), copia);
  assert.deepEqual(r.estado, estado);
  const ordem = [3, 1, 0, 2];
  assert.equal(refazerPartida(REGRAS, PEQUENO, ordem)?.valor, 100);
});

// ---------- Percentual, faixas e níveis ----------

test('percentual é o piso de 100 × pontos ÷ máximo, e 0 sem máximo', () => {
  assert.equal(percentualDe(0, 100), 0);
  assert.equal(percentualDe(1, 22), 4);
  assert.equal(percentualDe(21, 22), 95);
  assert.equal(percentualDe(22, 22), 100);
  assert.equal(percentualDe(99, 100), 99);
  assert.equal(percentualDe(5, 0), 0);
});

test('as 10 faixas da comunidade e os 10 níveis batem, nas bordas (1/4/7/14/24/39/49/69/99/100)', () => {
  assert.deepEqual([...LIMITES], [1, 4, 7, 14, 24, 39, 49, 69, 99]);
  assert.equal(LIMITES.length + 1, NIVEIS.length);
  assert.deepEqual(NIVEIS.map((n) => n.minimo), [0, 2, 5, 8, 15, 25, 40, 50, 70, 100]);
  for (let v = 0; v <= 100; v++) {
    const faixa = Number(codigoDaFaixa(LIMITES, v));
    assert.ok(faixa >= 0 && faixa <= LIMITES.length, `valor ${v}`);
    assert.equal(nivelDe(v).indice, faixa === 0 ? 0 : faixa, `nível e faixa do valor ${v}`);
  }
  const bordas = { 0: '0', 1: '0', 2: '1', 4: '1', 5: '2', 7: '2', 8: '3', 14: '3', 15: '4', 24: '4', 25: '5', 39: '5', 40: '6', 49: '6', 50: '7', 69: '7', 70: '8', 99: '8', 100: '9' };
  for (const [v, codigo] of Object.entries(bordas)) {
    assert.equal(nivelDe(Number(v)).indice, Number(codigo), `nível do valor ${v}`);
  }
});

test('nivelDe: nome, mínimo e próximo nível; só a Rainha não tem próximo', () => {
  assert.equal(nivelDe(0).nome, 'Começando');
  assert.equal(nivelDe(0).proximo.nome, 'Bom começo');
  assert.equal(nivelDe(69).nome, 'Incrível');
  assert.equal(nivelDe(70).nome, 'Genial');
  assert.equal(nivelDe(99).nome, 'Genial');
  assert.equal(nivelDe(100).nome, 'Rainha');
  assert.equal(nivelDe(100).proximo, null);
  assert.equal(nivelDe(50).minimo, 50);
});

test('pontos que faltam para um percentual: o menor número de pontos que dá o percentual', () => {
  assert.equal(pontosParaPercentual(25, 0, 200), 50);
  assert.equal(pontosParaPercentual(25, 49, 200), 1);
  assert.equal(pontosParaPercentual(25, 50, 200), 0);
  assert.equal(pontosParaPercentual(25, 80, 200), 0);
  assert.equal(pontosParaPercentual(5, 0, 22), 2, 'arredonda para cima: 1 ponto de 22 dá só 4%');
  assert.equal(percentualDe(2, 22), 9);
});

test('encerrar em cada percentual de 1 a 99 dá o valor, a faixa e o nível certos; 100 só pela Rainha', () => {
  for (let v = 1; v <= 99; v++) {
    const indices = subconjunto(CEM, v);
    assert.ok(indices, `subconjunto de ${v} pontos`);
    const r = refazerPartida(REGRAS, CEM, [...indices, { encerrar: true }]);
    assert.deepEqual(r, { codigo: codigoDaFaixa(LIMITES, v), valor: v }, `valor ${v}`);
    assert.equal(Number(r.codigo), nivelDe(v).indice);
  }
  const todas = CEM.palavras.map((_, i) => i);
  assert.deepEqual(refazerPartida(REGRAS, CEM, todas), { codigo: '9', valor: 100 });
  // Com todas as palavras achadas, encerrar depois da Rainha é jogada depois do fim.
  assert.equal(refazerPartida(REGRAS, CEM, [...todas, { encerrar: true }]), null);
});

test('resumo da partida: pontos, percentual, nível e contagens', () => {
  const r = resumoDaPartida(PEQUENO, estadoCom(0, 3));
  assert.equal(r.pontos, 15);
  assert.equal(r.maximo, 22);
  assert.equal(r.percentual, 68);
  assert.equal(r.nivel.nome, 'Incrível');
  assert.equal(r.achadas, 2);
  assert.equal(r.total, 4);
  assert.equal(r.pangramasAchados, 1);
  assert.equal(r.totalPangramas, 1);
  assert.throws(() => resumoDaPartida({ ...PEQUENO, centro: 'b' }, estadoCom()), /inválido/);
});

// ---------- avaliarTentativa ----------

test('avaliarTentativa: aceita com acento, cedilha, maiúscula e espaços; devolve o índice', () => {
  assert.deepEqual(avaliarTentativa('café', PEQUENO, estadoCom()), { ok: true, i: 1 });
  assert.deepEqual(avaliarTentativa('CAFE', PEQUENO, estadoCom()), { ok: true, i: 1 });
  assert.deepEqual(avaliarTentativa('  Fogaça ', PEQUENO, estadoCom()), { ok: true, i: 2 });
  assert.deepEqual(avaliarTentativa('fogaca', PEQUENO, estadoCom()), { ok: true, i: 2 });
  assert.deepEqual(avaliarTentativa('cadefgo', PEQUENO, estadoCom()), { ok: true, i: 0 });
});

test('avaliarTentativa: cada código, na ordem curta, letra_fora, sem_centro, nao_esta e repetida', () => {
  const a = (t, estado = estadoCom()) => avaliarTentativa(t, PEQUENO, estado);
  assert.deepEqual(a(''), { ok: false, codigo: 'curta' });
  assert.deepEqual(a('caf'), { ok: false, codigo: 'curta' });
  assert.deepEqual(a('zzz'), { ok: false, codigo: 'curta' }, 'curta vence letra fora');
  assert.deepEqual(a('cafz'), { ok: false, codigo: 'letra_fora' });
  assert.deepEqual(a('zzzz'), { ok: false, codigo: 'letra_fora' }, 'letra fora vence a central');
  assert.deepEqual(a('café1'), { ok: false, codigo: 'letra_fora' });
  assert.deepEqual(a('ca-fe'), { ok: false, codigo: 'letra_fora' });
  assert.deepEqual(a('cego'), { ok: false, codigo: 'sem_centro' });
  assert.deepEqual(a('ofde'), { ok: false, codigo: 'sem_centro' }, 'sem a central vence "não está"');
  assert.deepEqual(a('aaaa'), { ok: false, codigo: 'nao_esta' });
  assert.deepEqual(a('cada'), { ok: false, codigo: 'nao_esta' });
  assert.deepEqual(a('café', estadoCom(1)), { ok: false, codigo: 'repetida' });
  assert.deepEqual(a('CAFÉ', estadoCom(1)), { ok: false, codigo: 'repetida' });
  assert.deepEqual(avaliarTentativa('café', { ...PEQUENO, centro: 'b' }, estadoCom()), { ok: false, codigo: 'conteudo_invalido' });
});

test('avaliarTentativa não altera o estado nem o conteúdo, e as regras congelam', () => {
  const estado = estadoCom(1);
  const copia = JSON.stringify([estado, PEQUENO]);
  avaliarTentativa('gado', PEQUENO, estado);
  REGRAS.aplicar(estado, { i: 3 }, PEQUENO);
  assert.equal(JSON.stringify([estado, PEQUENO]), copia);
  assert.ok(Object.isFrozen(REGRAS));
  assert.equal(REGRAS.versao, 1);
  assert.equal(REGRAS.maxJogadas, 71);
  assert.equal(REGRAS.maxJogadas, MAX_PALAVRAS + 1);
});

// ---------- Partida refeita (o que o servidor faz) ----------

test('300 partidas legais sorteadas (semente fixa) são aceitas com o mesmo fim que o aparelho calcula', () => {
  const conteudos = [PEQUENO, CEM, SETENTA];
  const sorteio = aleatorio(20261206);
  let comEncerrar = 0;
  let comRainha = 0;
  for (let k = 0; k < 300; k++) {
    const conteudo = conteudos[k % conteudos.length];
    const total = conteudo.palavras.length;
    const ordem = [...Array(total).keys()];
    for (let i = total - 1; i > 0; i--) {
      const j = Math.floor(sorteio() * (i + 1));
      [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
    }
    const quantas = sorteio() < 0.3 ? total : 1 + Math.floor(sorteio() * total); // todas (Rainha) ou de 1 a todas
    const achadas = ordem.slice(0, quantas);
    const jogadas = quantas === total ? achadas : [...achadas, { encerrar: true }];
    const pontos = pontosDe_(conteudo, achadas);
    const esperado = percentualDe(pontos, indiceDoConteudo(conteudo).maximo);
    const fim = refazerPartida(REGRAS, conteudo, jogadas);
    assert.deepEqual(fim, { codigo: codigoDaFaixa(LIMITES, esperado), valor: esperado }, `partida ${k}`);
    if (quantas === total) { comRainha++; assert.equal(fim.valor, 100); } else comEncerrar++;
    // A tela, que avalia o texto antes de jogar, concorda: cada palavra achada vira o mesmo índice.
    let estado = REGRAS.estadoInicial();
    for (const i of achadas) {
      assert.deepEqual(avaliarTentativa(conteudo.palavras[i], conteudo, estado), { ok: true, i });
      estado = { achadas: [...estado.achadas, i] };
    }
  }
  assert.ok(comEncerrar > 50 && comRainha > 50, `cobertura: ${comEncerrar} encerradas, ${comRainha} rainhas`);
});

test('o servidor recusa índice fora ou repetido, jogada depois do fim, 72 jogadas e registro sem fim', () => {
  const ok = refazerPartida(REGRAS, PEQUENO, [1, { encerrar: true }]);
  assert.deepEqual(ok, { codigo: '1', valor: 4 });
  const recusados = {
    'índice fora': [4, { encerrar: true }],
    'índice negativo': [-1, { encerrar: true }],
    'índice fracionário': [0.5, { encerrar: true }],
    'índice em texto': ['1', { encerrar: true }],
    repetido: [1, 1, { encerrar: true }],
    'encerrar sem palavra': [{ encerrar: true }],
    'jogada depois do encerramento': [1, { encerrar: true }, 2],
    'duas vezes encerrar': [1, { encerrar: true }, { encerrar: true }],
    'jogada depois da Rainha': [0, 1, 2, 3, { encerrar: true }],
    'sem fim': [0, 1],
    vazio: [],
    'jogada nula': [null],
    'encerrar com extra': [1, { encerrar: true, i: 2 }],
  };
  for (const [nome, jogadas] of Object.entries(recusados)) assert.equal(refazerPartida(REGRAS, PEQUENO, jogadas), null, nome);
  // 71 jogadas ainda cabem (70 palavras, a última fecha); 72 não.
  const todas = SETENTA.palavras.map((_, i) => i);
  assert.equal(refazerPartida(REGRAS, SETENTA, todas)?.valor, 100);
  assert.equal(reproduzirPartida(REGRAS, SETENTA, [...todas, { encerrar: true }]), null);
  assert.equal(reproduzirPartida(REGRAS, SETENTA, Array(72).fill(0)), null);
  assert.equal(reproduzirPartida(REGRAS, SETENTA, Array(71).fill(0)), null, 'repetida, mesmo dentro do teto');
  assert.equal(reproduzirPartida(REGRAS, PEQUENO, 'x'), null);
  assert.equal(reproduzirPartida(REGRAS, PEQUENO, { length: 1 }), null);
});

test('as regras de pontos concordam com letras.js em todas as palavras dos conteúdos de teste', () => {
  for (const c of [PEQUENO, CEM, SETENTA]) {
    const dia = mascaraDe(c.letras);
    c.palavras.forEach((p, i) => assert.equal(pontosDaPalavra(c, i), pontosDe(chaveDe(p), dia)));
  }
  assert.equal(pontosDaPalavra({ ...PEQUENO, centro: 'b' }, 0), 0);
});
