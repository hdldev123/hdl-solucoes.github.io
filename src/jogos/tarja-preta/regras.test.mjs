// Regras puras da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 10.1). Conteúdo inventado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import {
  CUSTO_DICA, LIMITES, MAX_CONTAGEM_PARA_DICA, MAX_DICAS, MAX_PALPITES, REGRAS, VALOR_NAO_REVELOU,
  contagem, dicasDoConteudo, indiceDoConteudo, motivoSemDica, ocorrencias, resumoDaPartida,
} from './regras.js';
import { COMUNS } from './comuns.js';
import { RE_NORMALIZADA, dividir } from './texto.js';
import { gravarPartida, lerPartida, partidaNova } from '../diario/partida-local.js';
import { armazenamentoFalso } from '../diario/armazenamento-falso.mjs';
import { codigoDaFaixa } from '../diario/comunidade.js';
import { refazerPartida, reproduzirPartida } from '../diario/refazer.js';
import { mulberry32 } from '../disco-de-ouro/embaralhar.js';
import { MAX_CORPO_RESULTADO } from '../diario/contrato.js';

const TEXTO = 'O Zorbo-Mar é um peixe fictício. O zorbo vive no mar quente, e o mar dele é calmo.\nA ação do peixe: nadar. Peixes nadam; o peixe zorbo não nada em rios.';
const DICAS = ['Tem a ver com a água.', 'Vive longe da costa.', 'É bem colorido.', 'Aparece em contos antigos.', 'Quase ninguém o viu.'];
const C = { titulo: dividir('Zorbo do Mar'), partes: dividir(TEXTO), pagina: 'Exemplo inventado 9', revid: 9, dataRevisao: '2026-01-01' };

const CD = { ...C, dicas: DICAS };
const DICA = { dica: true };

/** Aplica os palpites em ordem; devolve o último resultado e o estado. */
function jogar(jogadas, conteudo = C) {
  let estado = REGRAS.estadoInicial(conteudo);
  let r = null;
  for (const bruta of jogadas) {
    const lida = REGRAS.lerJogada(bruta, conteudo);
    assert.ok(lida, `jogada legível: ${JSON.stringify(bruta)}`);
    r = REGRAS.aplicar(estado, lida, conteudo);
    if (r.ok) estado = r.estado;
  }
  return { r, estado };
}

test('constantes: 400 palpites, 15 faixas e valor 401 para quem não revelou', () => {
  assert.equal(REGRAS.versao, 1);
  assert.equal(REGRAS.maxJogadas, 400);
  assert.equal(MAX_PALPITES, 400);
  assert.equal(VALOR_NAO_REVELOU, 401);
  assert.deepEqual([...LIMITES], [10, 20, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400]);
  assert.equal(codigoDaFaixa(LIMITES, VALOR_NAO_REVELOU), '14');
  assert.equal(MAX_DICAS, 5);
  assert.equal(CUSTO_DICA, 5);
  assert.equal(MAX_CONTAGEM_PARA_DICA, 394);
  assert.deepEqual(REGRAS.estadoInicial(C), { palpites: [], dicas: 0 });
});

test('o índice conta as formas normalizadas no título e no texto, e guarda as palavras do título fora da lista comum', () => {
  const indice = indiceDoConteudo(C);
  assert.equal(indice.texto.get('zorbo'), 3);
  assert.equal(indice.titulo.get('zorbo'), 1);
  assert.equal(ocorrencias(indice, 'zorbo'), 4);
  assert.equal(ocorrencias(indice, 'acao'), 1);
  assert.equal(ocorrencias(indice, 'nada'), 1);
  assert.equal(ocorrencias(indice, 'inexistente'), 0);
  assert.deepEqual([...indice.doTitulo].sort(), ['mar', 'zorbo']);
  assert.equal(indiceDoConteudo(C), indice, 'índice guardado por objeto');
});

test('lerJogada aceita o palpite normalizado e a desistência', () => {
  assert.deepEqual(REGRAS.lerJogada('zorbo', C), { palavra: 'zorbo' });
  assert.deepEqual(REGRAS.lerJogada('x'.repeat(24), C), { palavra: 'x'.repeat(24) });
  assert.deepEqual(REGRAS.lerJogada('2024', C), { palavra: '2024' });
  assert.deepEqual(REGRAS.lerJogada({ desistir: true }, C), { desistir: true });
  assert.deepEqual(REGRAS.lerJogada({ dica: true }, C), { dica: true });
});

test('lerJogada recusa maiúscula, acento, espaço, 25 letras, número fora de texto e objeto com outra chave', () => {
  for (const ruim of [
    'Zorbo', 'ação', 'dois mundos', ' zorbo', 'x'.repeat(25), '', 5, 0, null, undefined, true, [], ['zorbo'], {}, { palavra: 'zorbo' },
    { desistir: false }, { desistir: 'true' }, { desistir: true, extra: 1 }, { desistir: 1 },
    { dica: false }, { dica: 1 }, { dica: 'true' }, { dica: true, x: 1 }, { dica: true, desistir: true }, { dica: null },
  ]) assert.equal(REGRAS.lerJogada(ruim, C), null, JSON.stringify(ruim));
});

test('palpite revela todas as ocorrências: acha ou não acha, sem juntar plural', () => {
  assert.equal(jogar(['peixe']).r.ultimaAcao, 'achou');
  assert.equal(jogar(['xyz']).r.ultimaAcao, 'nao_achou');
  // "peixe" não revela "peixes".
  assert.equal(ocorrencias(indiceDoConteudo(C), 'peixes'), 1);
  assert.equal(ocorrencias(indiceDoConteudo(C), 'peixe'), 3);
  const { r, estado } = jogar(['peixe', 'nadam']);
  assert.equal(r.fim, null);
  assert.deepEqual(estado.palpites, ['peixe', 'nadam']);
});

test('palavra comum e repetida são recusadas sem contar', () => {
  assert.deepEqual(REGRAS.aplicar({ palpites: [] }, { palavra: 'de' }, C), { ok: false, codigo: 'comum' });
  assert.deepEqual(REGRAS.aplicar({ palpites: [] }, { palavra: 'nao' }, C), { ok: false, codigo: 'comum' });
  const { estado } = jogar(['peixe']);
  assert.deepEqual(REGRAS.aplicar(estado, { palavra: 'peixe' }, C), { ok: false, codigo: 'repetido' });
  assert.deepEqual(estado.palpites, ['peixe'], 'o estado recebido não muda');
});

test('vitória no palpite que revela a última palavra do título, mesmo com palavra comum no título', () => {
  const um = jogar(['zorbo']);
  assert.equal(um.r.fim, null);
  const { r } = jogar(['zorbo', 'peixe', 'mar']);
  assert.equal(r.ultimaAcao, 'titulo');
  assert.deepEqual(r.fim, { codigo: '0', valor: 3 });
  // "do" é comum: não precisa nem pode ser palpite, e o título "Zorbo do Mar" fecha com 2 palavras.
  const rapido = jogar(['mar', 'zorbo']);
  assert.deepEqual(rapido.r.fim, { codigo: '0', valor: 2 });
});

test('o valor é o número de palpites aceitos e cai na faixa certa', () => {
  const palpites = Array.from({ length: 11 }, (_, i) => `qx${i}`);
  const { estado } = jogar(palpites);
  const r = REGRAS.aplicar(estado, { palavra: 'zorbo' }, C);
  assert.equal(r.fim, null);
  const f = REGRAS.aplicar(r.estado, { palavra: 'mar' }, C);
  assert.deepEqual(f.fim, { codigo: '1', valor: 13 }); // 11 + zorbo + mar = 13: faixa 11 a 20
});

test('desistência encerra como "Não revelou" na última faixa', () => {
  const { r } = jogar(['peixe', { desistir: true }]);
  assert.equal(r.ultimaAcao, 'desistiu');
  assert.deepEqual(r.fim, { codigo: '14', valor: 401 });
  assert.deepEqual(r.estado.palpites, ['peixe']);
  assert.deepEqual(jogar([{ desistir: true }]).r.fim, { codigo: '14', valor: 401 });
});

test('o 400º palpite sem vitória encerra como "Não revelou"; a vitória no 400º vale 400', () => {
  const palpites = Array.from({ length: 399 }, (_, i) => `qx${i}`);
  const { estado } = jogar(palpites);
  assert.equal(REGRAS.aplicar(estado, { palavra: 'peixe' }, C).fim?.valor, VALOR_NAO_REVELOU);
  assert.equal(REGRAS.aplicar(estado, { palavra: 'peixe' }, C).ultimaAcao, 'limite');
  // Com "zorbo" já entre os 399, o 400º ("mar") ganha.
  const quase = jogar([...palpites.slice(0, 398), 'zorbo']).estado;
  const ganhou = REGRAS.aplicar(quase, { palavra: 'mar' }, C);
  assert.equal(ganhou.ultimaAcao, 'titulo');
  assert.deepEqual(ganhou.fim, { codigo: '13', valor: 400 });
  assert.equal(quase.palpites.length, 399);
});

test('resumoDaPartida: placar do título e porcentagem do texto sem contar as palavras comuns', () => {
  const zero = resumoDaPartida(C, []);
  assert.deepEqual(zero, { palpites: 0, tituloReveladas: 0, tituloTotal: 2, textoPorcento: 0 });
  const meio = resumoDaPartida(C, ['zorbo', 'peixe']);
  assert.equal(meio.tituloReveladas, 1);
  assert.ok(meio.textoPorcento > 0 && meio.textoPorcento < 100);
  const tudo = resumoDaPartida(C, [...indiceDoConteudo(C).texto.keys()].filter((f) => !['o', 'e', 'um', 'no', 'dele', 'em', 'nao', 'a', 'do', 'de', 'um', 'e'].includes(f)));
  assert.equal(tudo.textoPorcento, 100);
});

test('refazerPartida: 300 partidas legais sorteadas dão o mesmo fim; recusa o impossível', () => {
  const vocabulario = [...indiceDoConteudo(C).texto.keys(), 'xis', 'ypsilon', 'zeta', 'omega', 'ola', '2024', 'de', 'o'];
  const sortear = mulberry32(20261205);
  for (let k = 0; k < 300; k++) {
    let estado = REGRAS.estadoInicial(C);
    const jogadas = [];
    let fim = null;
    while (!fim && jogadas.length < 40) {
      const sorteio = sortear();
      const bruta = sorteio < 0.04 ? { desistir: true } : vocabulario[Math.floor(sortear() * vocabulario.length)];
      const lida = REGRAS.lerJogada(bruta, C);
      const r = REGRAS.aplicar(estado, lida, C);
      if (!r.ok) continue;
      estado = r.estado;
      fim = r.fim;
      jogadas.push(bruta);
    }
    if (!fim) jogadas.push({ desistir: true }); // partida longa demais para o teste: encerra por desistência
    const esperado = fim ?? { codigo: '14', valor: 401 };
    assert.deepEqual(refazerPartida(REGRAS, C, jogadas), esperado, `partida ${k}`);
  }
});

test('refazerPartida recusa jogada depois do fim, 401 jogadas, registro sem fim, comum, repetido e jogada ilegível', () => {
  assert.equal(refazerPartida(REGRAS, C, ['zorbo', 'mar', 'peixe']), null, 'jogada depois da vitória');
  assert.equal(refazerPartida(REGRAS, C, [{ desistir: true }, 'peixe']), null, 'jogada depois da desistência');
  assert.equal(refazerPartida(REGRAS, C, ['peixe']), null, 'registro sem fim');
  assert.equal(refazerPartida(REGRAS, C, ['de', { desistir: true }]), null, 'palavra comum');
  assert.equal(refazerPartida(REGRAS, C, ['peixe', 'peixe', { desistir: true }]), null, 'repetido');
  assert.equal(refazerPartida(REGRAS, C, ['Peixe', { desistir: true }]), null, 'maiúscula');
  assert.equal(refazerPartida(REGRAS, C, [{ desistir: true, x: 1 }]), null, 'desistência com chave a mais');
  const demais = Array.from({ length: 401 }, (_, i) => `qx${i}`);
  assert.equal(refazerPartida(REGRAS, C, demais), null, '401 jogadas');
  assert.equal(reproduzirPartida(REGRAS, C, demais), null);
  assert.equal(refazerPartida(REGRAS, C, []), null);
  assert.equal(refazerPartida(REGRAS, C, 'zorbo'), null);
  // 400 palpites sem vitória: o 400º encerra.
  const quatrocentos = Array.from({ length: 400 }, (_, i) => `qx${i}`);
  assert.deepEqual(refazerPartida(REGRAS, C, quatrocentos), { codigo: '14', valor: 401 });
});

test('corpo no pior caso: 400 palpites de 24 letras e um token de 2.048 caracteres ficam abaixo de 16 KB', () => {
  const palpites = Array.from({ length: 400 }, (_, i) => `x${String(i).padStart(23, 'q')}`);
  assert.ok(palpites.every((p) => p.length === 24));
  assert.deepEqual(refazerPartida(REGRAS, C, palpites), { codigo: '14', valor: 401 });
  const corpo = JSON.stringify({ dia: '2026-12-05', jogadas: palpites, turnstile: 't'.repeat(2048) });
  const bytes = Buffer.byteLength(corpo);
  assert.ok(bytes < 16384, `${bytes} bytes`);
  assert.equal(MAX_CORPO_RESULTADO, 16384);
  assert.ok(bytes < 13 * 1024, `${bytes} bytes: sobra pelo menos 3 KB`);
});

test('o estado de 400 palpites guardado no aparelho cabe em 12 KB', () => {
  const palpites = Array.from({ length: 400 }, (_, i) => `x${String(i).padStart(23, 'q')}`);
  assert.ok(Buffer.byteLength(JSON.stringify({ jogadas: palpites })) < 12 * 1024);
  assert.ok(gzipSync(JSON.stringify(C)).length < 3 * 1024);
});

// ---------- Dicas (docs/jogos/tarja-preta/PLANO-dicas.md, seção 4 e testes 9.1) ----------

/** Estado com `p` palpites sem relação com o texto e `d` dicas. */
const estadoCom = (p, d) => ({ palpites: Array.from({ length: p }, (_, i) => `qx${i}`), dicas: d });

test('dicasDoConteudo: só uma lista de exatamente 5 textos vale', () => {
  assert.deepEqual(dicasDoConteudo(CD), DICAS);
  assert.deepEqual(dicasDoConteudo(C), []);
  assert.deepEqual(dicasDoConteudo(null), []);
  assert.deepEqual(dicasDoConteudo({ ...C, dicas: DICAS.slice(0, 4) }), []);
  assert.deepEqual(dicasDoConteudo({ ...C, dicas: [...DICAS, 'Sexta dica inventada.'] }), []);
  assert.deepEqual(dicasDoConteudo({ ...C, dicas: [...DICAS.slice(0, 4), 7] }), []);
  assert.deepEqual(dicasDoConteudo({ ...C, dicas: 'texto' }), []);
});

test('contagem soma 5 por dica e aceita estado antigo sem o campo dicas', () => {
  assert.equal(contagem({ palpites: ['a', 'b'], dicas: 0 }), 2);
  assert.equal(contagem({ palpites: ['a', 'b'], dicas: 2 }), 12);
  assert.equal(contagem({ palpites: ['a', 'b'] }), 2);
});

test('dica soma 5 na contagem, não mexe nos palpites e abre sempre a próxima', () => {
  const um = REGRAS.aplicar(REGRAS.estadoInicial(CD), { dica: true }, CD);
  assert.deepEqual(um, { ok: true, estado: { palpites: [], dicas: 1 }, fim: null, ultimaAcao: 'dica' });
  const { r, estado } = jogar(['peixe', DICA, 'nadam', DICA], CD);
  assert.deepEqual(estado, { palpites: ['peixe', 'nadam'], dicas: 2 });
  assert.equal(contagem(estado), 12);
  assert.equal(r.ultimaAcao, 'dica');
  assert.equal(r.fim, null);
  const antes = { palpites: ['peixe'], dicas: 0 };
  REGRAS.aplicar(antes, { dica: true }, CD);
  assert.deepEqual(antes, { palpites: ['peixe'], dicas: 0 }, 'o estado recebido não muda');
});

test('motivoSemDica: sem_dicas, dicas_acabaram e dica_sem_saldo', () => {
  assert.equal(motivoSemDica(estadoCom(0, 0), CD), null);
  assert.equal(motivoSemDica(estadoCom(0, 0), C), 'sem_dicas');
  for (const dicas of [DICAS.slice(0, 4), [...DICAS, 'Sexta dica inventada.'], [...DICAS.slice(0, 4), 3]]) {
    assert.equal(motivoSemDica(estadoCom(0, 0), { ...C, dicas }), 'sem_dicas');
  }
  assert.equal(motivoSemDica(estadoCom(0, 5), CD), 'dicas_acabaram');
  assert.equal(motivoSemDica(estadoCom(376, 4), CD), 'dica_sem_saldo'); // 376 + 20 = 396
  assert.equal(motivoSemDica(estadoCom(374, 4), CD), null); // 374 + 20 = 394
  assert.equal(motivoSemDica(estadoCom(395, 0), CD), 'dica_sem_saldo');
  assert.equal(motivoSemDica(estadoCom(394, 0), CD), null);
});

test('aplicar recusa a dica pelo motivo, sem mudar o estado', () => {
  assert.deepEqual(REGRAS.aplicar(estadoCom(0, 0), DICA, C), { ok: false, codigo: 'sem_dicas' });
  assert.deepEqual(REGRAS.aplicar(estadoCom(0, 5), DICA, CD), { ok: false, codigo: 'dicas_acabaram' });
  assert.deepEqual(REGRAS.aplicar(estadoCom(395, 0), DICA, CD), { ok: false, codigo: 'dica_sem_saldo' });
  const seis = jogar([DICA, DICA, DICA, DICA, DICA, DICA], CD);
  assert.equal(seis.estado.dicas, 5);
  assert.deepEqual(seis.r, { ok: false, codigo: 'dicas_acabaram' });
});

test('contagem 394 aceita a dica (399) e o palpite seguinte encerra: vitória com 400 ou teto com 401', () => {
  const base = { palpites: [...estadoCom(389, 0).palpites, 'zorbo'], dicas: 0 }; // 390 palpites, só falta "mar"
  assert.equal(contagem(base), 390);
  const base394 = { palpites: [...estadoCom(393, 0).palpites, 'zorbo'], dicas: 0 };
  assert.equal(contagem(base394), 394);
  const comDica = REGRAS.aplicar(base394, DICA, CD);
  assert.equal(comDica.ok, true);
  assert.equal(contagem(comDica.estado), 399);
  assert.equal(REGRAS.aplicar(comDica.estado, DICA, CD).codigo, 'dica_sem_saldo');
  const venceu = REGRAS.aplicar(comDica.estado, { palavra: 'mar' }, CD);
  assert.equal(venceu.ultimaAcao, 'titulo');
  assert.deepEqual(venceu.fim, { codigo: '13', valor: 400 });
  const teto = REGRAS.aplicar(comDica.estado, { palavra: 'xyz' }, CD);
  assert.equal(teto.ultimaAcao, 'limite');
  assert.deepEqual(teto.fim, { codigo: '14', valor: 401 });
});

test('vitória com dicas vale palpites + 5 × dicas e cai na faixa certa', () => {
  const { r } = jogar(['zorbo', DICA, DICA, 'mar'], CD);
  assert.equal(r.ultimaAcao, 'titulo');
  assert.deepEqual(r.fim, { codigo: '1', valor: 12 }); // 2 palpites + 10
  const mais = jogar([...Array.from({ length: 5 }, (_, i) => `qx${i}`), DICA, DICA, DICA, 'zorbo', 'mar'], CD);
  assert.deepEqual(mais.r.fim, { codigo: '2', valor: 22 }); // 7 + 15
  const desistiu = jogar([DICA, { desistir: true }], CD);
  assert.deepEqual(desistiu.r.fim, { codigo: '14', valor: 401 });
  assert.deepEqual(desistiu.r.estado, { palpites: [], dicas: 1 });
});

test('propriedade: 2.000 partidas sorteadas com dicas nunca dão vencedor acima de 400 nem na faixa "Não revelou"', () => {
  const sortear = mulberry32(20261213);
  const vocabulario = ['peixe', 'nadam', 'nada', 'rios', 'quente', 'calmo', 'acao', 'vive', '2024', 'xis'];
  let vitorias = 0;
  let tetos = 0;
  let vitoriasComDica = 0;
  for (let k = 0; k < 2000; k++) {
    const chanceDica = [0, 0.01, 0.05][k % 3];
    let estado = REGRAS.estadoInicial(CD);
    const jogadas = [];
    let fim = null;
    let n = 0;
    while (!fim && jogadas.length < 500) {
      const s = sortear();
      let bruta;
      if (s < 0.0015) bruta = { desistir: true };
      else if (s < 0.0015 + chanceDica) bruta = DICA;
      else if (s < 0.0015 + chanceDica + 0.004) bruta = sortear() < 0.5 ? 'zorbo' : 'mar';
      else bruta = sortear() < 0.1 ? vocabulario[Math.floor(sortear() * vocabulario.length)] : `qx${n++}`;
      const r = REGRAS.aplicar(estado, REGRAS.lerJogada(bruta, CD), CD);
      if (!r.ok) continue;
      estado = r.estado;
      fim = r.fim;
      jogadas.push(bruta);
      assert.ok(fim || contagem(estado) <= 399, 'sem fim, a contagem fica em até 399');
    }
    if (!fim) {
      jogadas.push({ desistir: true });
      fim = { codigo: '14', valor: 401 };
    }
    assert.ok(jogadas.length <= 400, `partida ${k}: ${jogadas.length} jogadas`);
    const ganhou = estado.palpites.includes('zorbo') && estado.palpites.includes('mar');
    if (ganhou) {
      vitorias++;
      if (estado.dicas > 0) vitoriasComDica++;
      assert.ok(fim.valor <= 400 && fim.codigo !== '14', `partida ${k}: vitória com ${fim.valor}`);
      assert.equal(fim.valor, contagem(estado));
    } else if (fim.valor === 401) tetos++;
    assert.deepEqual(refazerPartida(REGRAS, CD, jogadas), fim, `partida ${k}`);
  }
  assert.ok(vitorias > 100 && vitoriasComDica > 50 && tetos > 100, `${vitorias} vitórias, ${vitoriasComDica} com dica, ${tetos} sem revelar`);
});

test('refazerPartida: dica em dia sem dicas, 6ª dica e dica com contagem 395 são recusadas', () => {
  assert.equal(refazerPartida(REGRAS, C, [DICA, { desistir: true }]), null);
  assert.equal(refazerPartida(REGRAS, CD, [DICA, DICA, DICA, DICA, DICA, DICA, { desistir: true }]), null);
  const palpites = estadoCom(395, 0).palpites;
  assert.equal(refazerPartida(REGRAS, CD, [...palpites, DICA, { desistir: true }]), null);
  assert.deepEqual(refazerPartida(REGRAS, CD, [DICA, DICA, DICA, DICA, DICA, { desistir: true }]), { codigo: '14', valor: 401 });
  assert.equal(refazerPartida(REGRAS, CD, [{ dica: false }, { desistir: true }]), null);
});

// ---------- Compatibilidade com as regras da 1.19.0 (cópia congelada) ----------

/** Cópia da `lerJogada` da 1.19.0, sem a dica. @param {unknown} bruta */
function lerJogadaAntiga(bruta) {
  if (typeof bruta === 'string') return RE_NORMALIZADA.test(bruta) ? { palavra: bruta } : null;
  if (typeof bruta !== 'object' || bruta === null || Array.isArray(bruta)) return null;
  const chaves = Object.keys(bruta);
  if (chaves.length === 1 && chaves[0] === 'desistir' && bruta.desistir === true) return { desistir: true };
  return null;
}

/** Cópia da `aplicar` da 1.19.0 (estado só com palpites). */
function aplicarAntiga(estado, jogadaLida, conteudo) {
  const fimNaoRevelou = { codigo: codigoDaFaixa(LIMITES, 401), valor: 401 };
  if ('desistir' in jogadaLida) return { ok: true, estado: { palpites: [...estado.palpites] }, fim: { ...fimNaoRevelou }, ultimaAcao: 'desistiu' };
  const { palavra } = jogadaLida;
  if (COMUNS.has(palavra)) return { ok: false, codigo: 'comum' };
  if (estado.palpites.includes(palavra)) return { ok: false, codigo: 'repetido' };
  const indice = indiceDoConteudo(conteudo);
  const palpites = [...estado.palpites, palavra];
  const n = palpites.length;
  const revelouTitulo = indice.doTitulo.size > 0 && [...indice.doTitulo].every((forma) => palpites.includes(forma));
  if (revelouTitulo) return { ok: true, estado: { palpites }, fim: { codigo: codigoDaFaixa(LIMITES, n), valor: n }, ultimaAcao: 'titulo' };
  if (n >= 400) return { ok: true, estado: { palpites }, fim: { ...fimNaoRevelou }, ultimaAcao: 'limite' };
  return { ok: true, estado: { palpites }, fim: null, ultimaAcao: ocorrencias(indice, palavra) > 0 ? 'achou' : 'nao_achou' };
}

/** Reproduz o registro com a regra antiga (mesma lógica de `reproduzirPartida`). */
function reproduzirAntiga(conteudo, jogadas) {
  if (jogadas.length > 400) return null;
  let estado = { palpites: [] };
  let fim = null;
  for (const bruta of jogadas) {
    if (fim) return null;
    const lida = lerJogadaAntiga(bruta);
    if (!lida) return null;
    const r = aplicarAntiga(estado, lida, conteudo);
    if (!r.ok) return null;
    estado = r.estado;
    fim = r.fim;
  }
  return { estado, fim };
}

test('compatibilidade: 1.000 registros sem dica dão o mesmo fim e os mesmos palpites na regra da 1.19.0 e na nova', () => {
  const sortear = mulberry32(119);
  const vocabulario = ['zorbo', 'mar', 'peixe', 'nadam', 'nada', 'rios', 'quente', 'de', 'o', 'Zorbo', 'xis', '2024'];
  for (let k = 0; k < 1000; k++) {
    const tamanho = k % 10 === 0 ? 400 : 1 + Math.floor(sortear() * 30);
    const jogadas = [];
    for (let i = 0; i < tamanho; i++) {
      const s = sortear();
      if (s < 0.01) jogadas.push({ desistir: true });
      else if (s < 0.03) jogadas.push({ desistir: false });
      else if (k % 10 === 0 || s < 0.5) jogadas.push(`qx${i}`);
      else jogadas.push(vocabulario[Math.floor(sortear() * vocabulario.length)]);
    }
    const antiga = reproduzirAntiga(C, jogadas);
    const nova = reproduzirPartida(REGRAS, C, jogadas);
    assert.equal(nova === null, antiga === null, `registro ${k}`);
    if (!antiga) continue;
    assert.deepEqual(nova.fim, antiga.fim, `registro ${k}`);
    assert.deepEqual(nova.estado.palpites, antiga.estado.palpites, `registro ${k}`);
    assert.equal(nova.estado.dicas, 0);
    // Com dicas no conteúdo, o registro sem dica também não muda.
    assert.deepEqual(reproduzirPartida(REGRAS, CD, jogadas)?.fim, antiga.fim, `registro ${k} com dicas no dia`);
  }
  // 400 palpites sem vitória, na regra antiga e na nova.
  const quatrocentos = Array.from({ length: 400 }, (_, i) => `qx${i}`);
  assert.deepEqual(reproduzirAntiga(C, quatrocentos).fim, { codigo: '14', valor: 401 });
  assert.deepEqual(refazerPartida(REGRAS, C, quatrocentos), { codigo: '14', valor: 401 });
});

test('partida salva antes do deploy (versão 1, sem dica) é lida e refeita sobre um conteúdo com dicas com o mesmo fim', () => {
  const arm = armazenamentoFalso();
  const jogadas = ['peixe', 'zorbo', 'qx1', 'mar'];
  const salva = { ...partidaNova('2026-12-12', 1), jogadas, fim: { codigo: '0', valor: 4 } };
  gravarPartida('tp', salva, arm);
  const lida = lerPartida('tp', '2026-12-12', REGRAS.versao, arm);
  assert.ok(lida, 'a partida da versão 1 continua válida');
  assert.deepEqual(reproduzirPartida(REGRAS, CD, lida.jogadas)?.fim, lida.fim);
  assert.deepEqual(reproduzirPartida(REGRAS, CD, lida.jogadas)?.estado, { palpites: jogadas, dicas: 0 });
});

test('corpo no pior caso com 5 dicas: 375 palpites de 24 letras, 5 dicas e token de 2.048 caracteres', () => {
  const palpites = Array.from({ length: 375 }, (_, i) => `x${String(i).padStart(23, 'q')}`);
  const jogadas = [...palpites.slice(0, 100), DICA, DICA, DICA, DICA, DICA, ...palpites.slice(100)];
  // 375 palpites + 5 dicas = 400: o 375º palpite encerra pelo teto.
  assert.deepEqual(refazerPartida(REGRAS, CD, jogadas), { codigo: '14', valor: 401 });
  const bytes = Buffer.byteLength(JSON.stringify({ dia: '2026-12-05', jogadas, turnstile: 't'.repeat(2048) }));
  assert.ok(bytes < 12.9 * 1000 && bytes < 13 * 1024, `${bytes} bytes`);
  assert.ok(bytes < 16384);
});
