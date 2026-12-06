// Regras puras da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 10.1). Conteúdo inventado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { LIMITES, MAX_PALPITES, REGRAS, VALOR_NAO_REVELOU, indiceDoConteudo, ocorrencias, resumoDaPartida } from './regras.js';
import { dividir } from './texto.js';
import { codigoDaFaixa } from '../diario/comunidade.js';
import { refazerPartida, reproduzirPartida } from '../diario/refazer.js';
import { mulberry32 } from '../disco-de-ouro/embaralhar.js';
import { MAX_CORPO_RESULTADO } from '../diario/contrato.js';

const TEXTO = 'O Zorbo-Mar é um peixe fictício. O zorbo vive no mar quente, e o mar dele é calmo.\nA ação do peixe: nadar. Peixes nadam; o peixe zorbo não nada em rios.';
const C = { titulo: dividir('Zorbo do Mar'), partes: dividir(TEXTO), pagina: 'Exemplo inventado 9', revid: 9, dataRevisao: '2026-01-01' };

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
  assert.deepEqual(REGRAS.estadoInicial(C), { palpites: [] });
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
});

test('lerJogada recusa maiúscula, acento, espaço, 25 letras, número fora de texto e objeto com outra chave', () => {
  for (const ruim of [
    'Zorbo', 'ação', 'dois mundos', ' zorbo', 'x'.repeat(25), '', 5, 0, null, undefined, true, [], ['zorbo'], {}, { palavra: 'zorbo' },
    { desistir: false }, { desistir: 'true' }, { desistir: true, extra: 1 }, { desistir: 1 },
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
