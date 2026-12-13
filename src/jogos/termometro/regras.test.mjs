// Regras puras do Termômetro (docs/jogos/termometro/PLANO.md, seção 11.1). Rankings inventados (permutações sorteadas):
// nenhuma palavra real e nenhuma fila real entram aqui. O vocabulário 1 só empresta o total (13.641) do arquivo de informações.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JOGADA_DESISTIR, JOGADA_DICA, LIMITES, MAX_DICAS, MAX_PALPITES, REGRAS, TEMPERATURAS, VALOR_NAO_ACERTOU,
  codificarRanking, decodificarRanking, idDaDica, indiceDoConteudo,
} from './regras.js';
import { VOCABULARIOS } from './vocabulario-info.gerado.js';
import { codigoDaFaixa } from '../diario/comunidade.js';
import { refazerPartida, reproduzirPartida } from '../diario/refazer.js';
import { mulberry32 } from '../disco-de-ouro/embaralhar.js';
import { conteudoSorteado } from './apoio-teste.mjs';
import { MAX_CORPO_RESULTADO } from '../diario/contrato.js';

const TOTAL = VOCABULARIOS[1].total;
const C = conteudoSorteado(20261206);
const SECRETA = C.ordem[0];
const idNaPosicao = (p) => C.ordem[p - 1];
/** Ids de palpites comuns: posições de 2 em diante, na ordem crescente de posição (nunca a secreta). */
const comuns = (n, de = 2) => Array.from({ length: n }, (_, i) => idNaPosicao(de + i));

/** Aplica as jogadas em ordem e devolve o último resultado e o estado. */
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

test('constantes: 1.000 palpites, 3 dicas, 15 faixas e valor 1.001 para quem não acertou', () => {
  assert.equal(REGRAS.versao, 1);
  assert.equal(REGRAS.maxJogadas, 1001);
  assert.equal(MAX_PALPITES, 1000);
  assert.equal(MAX_DICAS, 3);
  assert.equal(VALOR_NAO_ACERTOU, 1001);
  assert.equal(JOGADA_DICA, -1);
  assert.equal(JOGADA_DESISTIR, -2);
  assert.deepEqual([...LIMITES], [5, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 300, 500, 1000]);
  assert.equal(LIMITES.length + 1, 15);
  assert.deepEqual(REGRAS.estadoInicial(C), { ids: [], dicas: 0, daDica: [] });
});

test('o ranking vira posições e volta igual; recusa tamanho errado, repetida, zero e maior que o total', () => {
  const posicao = Uint16Array.from([3, 1, 2, 5, 4]);
  const texto = codificarRanking(posicao);
  assert.deepEqual([...decodificarRanking(texto, 5)], [3, 1, 2, 5, 4]);
  assert.deepEqual([...decodificarRanking(C.ranking, TOTAL)], [...C.posicao]);

  assert.equal(decodificarRanking(codificarRanking([3, 1, 2, 5]), 5), null, 'posições a menos');
  assert.equal(decodificarRanking(codificarRanking([3, 1, 2, 5, 4, 6]), 5), null, 'posições a mais');
  assert.equal(decodificarRanking(codificarRanking([3, 1, 2, 5, 5]), 5), null, 'posição repetida');
  assert.equal(decodificarRanking(codificarRanking([0, 1, 2, 3, 4]), 5), null, 'posição 0');
  assert.equal(decodificarRanking(codificarRanking([6, 1, 2, 3, 4]), 5), null, 'posição maior que o total');
  assert.equal(decodificarRanking(codificarRanking([1, 2, 3, 4, 65535]), 5), null, 'posição enorme');
  for (const ruim of [null, undefined, 5, '', 'AAAA', '!!!!'.repeat(4), `${texto}A`, texto.slice(0, -4), {}]) {
    assert.equal(decodificarRanking(ruim, 5), null, String(ruim));
  }
  for (const total of [0, 1, 1.5, -3, 70000, NaN]) assert.equal(decodificarRanking(texto, total), null, String(total));
});

test('indiceDoConteudo: posição, ordem e secreta; recusa versão desconhecida, total errado e ranking que não é permutação', () => {
  const indice = indiceDoConteudo(C);
  assert.equal(indice.total, TOTAL);
  assert.equal(indice.secreta, SECRETA);
  assert.equal(indice.posicao[SECRETA], 1);
  assert.equal(indice.ordem[0], SECRETA);
  assert.equal(indiceDoConteudo({ vocab: C.vocab, total: C.total, ranking: C.ranking }), indice, 'guardado pelo texto do ranking');

  const { vocab, total, ranking } = C;
  assert.equal(indiceDoConteudo({ vocab: 99, total, ranking }), null);
  assert.equal(indiceDoConteudo({ vocab: '1', total, ranking }), null);
  assert.equal(indiceDoConteudo({ vocab, total: total - 1, ranking }), null);
  assert.equal(indiceDoConteudo({ vocab, total, ranking: codificarRanking(new Uint16Array(total).fill(1)) }), null);
  assert.equal(indiceDoConteudo({ vocab, total, ranking: 5 }), null);
  assert.equal(indiceDoConteudo({ vocab: 'constructor', total, ranking }), null);
  for (const ruim of [null, undefined, 'x', 7, []]) assert.equal(indiceDoConteudo(ruim), null);
  assert.equal(indiceDoConteudo({ vocab: 0, total: TOTAL, ranking }), null, 'o total é o da versão, não o do dia');
});

test('conteúdo inválido faz lerJogada devolver null, e aplicar recusa', () => {
  const ruim = { vocab: 1, total: TOTAL, ranking: 'AAAA' };
  assert.equal(REGRAS.lerJogada(3, ruim), null);
  assert.equal(REGRAS.lerJogada(-1, ruim), null);
  assert.equal(REGRAS.lerJogada(-2, ruim), null);
  assert.deepEqual(REGRAS.aplicar(REGRAS.estadoInicial(ruim), { id: 1 }, ruim), { ok: false, codigo: 'conteudo_invalido' });
});

test('lerJogada: id de 0 a total - 1, -1 é dica, -2 é desistir; o resto é ilegível', () => {
  assert.deepEqual(REGRAS.lerJogada(0, C), { id: 0 });
  assert.deepEqual(REGRAS.lerJogada(TOTAL - 1, C), { id: TOTAL - 1 });
  assert.deepEqual(REGRAS.lerJogada(-1, C), { dica: true });
  assert.deepEqual(REGRAS.lerJogada(-2, C), { desistir: true });
  for (const ruim of [TOTAL, TOTAL + 1, -3, -100, 1.5, NaN, Infinity, '5', '', null, undefined, true, [], [5], {}, { id: 5 }, { desistir: true }, 1e20]) {
    assert.equal(REGRAS.lerJogada(ruim, C), null, JSON.stringify(ruim));
  }
});

test('palpite que não é a secreta continua a partida; repetido é recusado sem mudar o estado', () => {
  const { r, estado } = jogar([idNaPosicao(40)]);
  assert.equal(r.ok, true);
  assert.equal(r.fim, null);
  assert.equal(r.ultimaAcao, 'palpite');
  assert.deepEqual(estado, { ids: [idNaPosicao(40)], dicas: 0, daDica: [] });
  const repetido = REGRAS.aplicar(estado, { id: idNaPosicao(40) }, C);
  assert.deepEqual(repetido, { ok: false, codigo: 'repetido' });
  assert.deepEqual(estado.ids, [idNaPosicao(40)], 'o estado recebido não muda');
});

test('acerto no primeiro palpite vale 1 e cai na primeira faixa', () => {
  const { r } = jogar([SECRETA]);
  assert.equal(r.ultimaAcao, 'acertou');
  assert.deepEqual(r.fim, { codigo: '0', valor: 1 });
});

test('acerto no milésimo palpite vale 1.000 e cai na penúltima faixa, não em "Não acertou"', () => {
  const { estado } = jogar(comuns(999));
  assert.equal(estado.ids.length, 999);
  const r = REGRAS.aplicar(estado, { id: SECRETA }, C);
  assert.equal(r.ultimaAcao, 'acertou');
  assert.deepEqual(r.fim, { codigo: '13', valor: 1000 });
});

test('o milésimo palpite sem acerto encerra como "Não acertou" com valor 1.001 na última faixa', () => {
  const { estado } = jogar(comuns(999));
  const r = REGRAS.aplicar(estado, { id: idNaPosicao(1001) }, C);
  assert.equal(r.ok, true);
  assert.equal(r.ultimaAcao, 'limite');
  assert.deepEqual(r.fim, { codigo: '14', valor: 1001 });
  assert.equal(r.estado.ids.length, 1000);
});

test('desistir encerra como "Não acertou" sem acrescentar palpite, mesmo na primeira jogada', () => {
  const { r } = jogar([idNaPosicao(30), JOGADA_DESISTIR]);
  assert.equal(r.ultimaAcao, 'desistiu');
  assert.deepEqual(r.fim, { codigo: '14', valor: 1001 });
  assert.deepEqual(r.estado.ids, [idNaPosicao(30)]);
  assert.deepEqual(jogar([JOGADA_DESISTIR]).r.fim, { codigo: '14', valor: 1001 });
});

test('faixas nas bordas: 5, 6, 1.000 e 1.001', () => {
  assert.equal(codigoDaFaixa(LIMITES, 1), '0');
  assert.equal(codigoDaFaixa(LIMITES, 5), '0');
  assert.equal(codigoDaFaixa(LIMITES, 6), '1');
  assert.equal(codigoDaFaixa(LIMITES, 1000), '13');
  assert.equal(codigoDaFaixa(LIMITES, 1001), '14');
  assert.deepEqual(jogar([...comuns(4), SECRETA]).r.fim, { codigo: '0', valor: 5 });
  assert.deepEqual(jogar([...comuns(5), SECRETA]).r.fim, { codigo: '1', valor: 6 });
});

test('a posição conta as dicas como palpites: acertar depois de 2 palpites e 1 dica vale 4', () => {
  const { r } = jogar([idNaPosicao(300), idNaPosicao(700), JOGADA_DICA, SECRETA]);
  assert.deepEqual(r.fim, { codigo: '0', valor: 4 });
  assert.equal(r.estado.dicas, 1);
  assert.equal(r.estado.ids.length, 4);
});

test('dica sem palpite: dá a palavra da posição 500 (metade do teto de 1.000) e conta como palpite', () => {
  const { r, estado } = jogar([JOGADA_DICA]);
  assert.equal(r.ultimaAcao, 'dica');
  assert.equal(r.fim, null);
  assert.deepEqual(estado.ids, [idNaPosicao(500)]);
  assert.deepEqual(estado.daDica, [idNaPosicao(500)]);
  assert.equal(estado.dicas, 1);
});

test('dica parte da metade da melhor posição já vista, e é a mesma toda vez (determinística)', () => {
  const antes = jogar([idNaPosicao(300)]).estado;
  const dica = REGRAS.aplicar(antes, { dica: true }, C);
  assert.deepEqual(dica.estado.ids, [idNaPosicao(300), idNaPosicao(150)]);
  assert.deepEqual(REGRAS.aplicar(antes, { dica: true }, C), dica);
  // Uma posição pior que 1.000 não puxa a referência para cima: a referência é limitada a 1.000.
  const longe = jogar([idNaPosicao(4000)]).estado;
  assert.deepEqual(REGRAS.aplicar(longe, { dica: true }, C).estado.ids.at(-1), idNaPosicao(500));
  // A mesma partida em dois processos de refazer dá o mesmo registro.
  assert.deepEqual(reproduzirPartida(REGRAS, C, [idNaPosicao(300), -1, -2]).estado, reproduzirPartida(REGRAS, C, [idNaPosicao(300), -1, -2]).estado);
});

test('dica nunca dá palavra já tentada: cada dica cai antes da melhor posição vista, então as três descem 500, 250 e 125', () => {
  const indice = indiceDoConteudo(C);
  let estado = REGRAS.estadoInicial(C);
  const dadas = [];
  for (let i = 0; i < MAX_DICAS; i++) {
    const r = REGRAS.aplicar(estado, { dica: true }, C);
    assert.equal(r.ok, true);
    const id = r.estado.ids.at(-1);
    assert.ok(!estado.ids.includes(id), 'palavra nova');
    dadas.push(indice.posicao[id]);
    estado = r.estado;
  }
  assert.deepEqual(dadas, [500, 250, 125]);
  // A melhor posição vista (500) define a partida (250); as piores não mudam nada.
  assert.equal(idDaDica(indice, [idNaPosicao(500), idNaPosicao(501), idNaPosicao(4000)]), idNaPosicao(250));
  // A dica não repete um palpite digitado: com a 74 como melhor, o ponto de partida é a 37.
  assert.equal(idDaDica(indice, [idNaPosicao(74), idNaPosicao(75)]), idNaPosicao(37));
});

test('dica nunca é a secreta, em qualquer ponto de partida, e sempre cai antes da melhor posição já vista', () => {
  for (const melhor of [2, 3, 4, 5, 10, 50, 999, 1000, 2500]) {
    const indice = indiceDoConteudo(C);
    const id = idDaDica(indice, [idNaPosicao(melhor)]);
    if (melhor <= 2) { assert.equal(id, null, `melhor ${melhor}`); continue; }
    assert.notEqual(id, null, `melhor ${melhor}`);
    assert.notEqual(id, SECRETA, `melhor ${melhor}`);
    assert.ok(indice.posicao[id] >= 2 && indice.posicao[id] < Math.min(melhor, 1000), `melhor ${melhor}`);
  }
  // Mesmo com a posição 2 em diante quase toda tentada, a dica não chega à 1.
  const quase = comuns(40, 3);
  const id = idDaDica(indiceDoConteudo(C), [...quase, idNaPosicao(44)]);
  assert.equal(id, idNaPosicao(2));
});

test('sem_dica quando a melhor posição já vista é 2 (nada livre entre 2 e 1)', () => {
  const { estado } = jogar([idNaPosicao(2)]);
  assert.deepEqual(REGRAS.aplicar(estado, { dica: true }, C), { ok: false, codigo: 'sem_dica' });
  assert.equal(idDaDica(indiceDoConteudo(C), estado.ids), null);
});

test('a quarta dica é recusada, e a recusa não muda o estado', () => {
  let estado = REGRAS.estadoInicial(C);
  for (let i = 0; i < MAX_DICAS; i++) {
    const r = REGRAS.aplicar(estado, { dica: true }, C);
    assert.equal(r.ok, true, `dica ${i + 1}`);
    estado = r.estado;
  }
  assert.equal(estado.dicas, 3);
  assert.equal(new Set(estado.ids).size, 3, 'três dicas diferentes');
  assert.deepEqual(REGRAS.aplicar(estado, { dica: true }, C), { ok: false, codigo: 'sem_dica' });
  assert.equal(refazerPartida(REGRAS, C, [-1, -1, -1, -1, -2]), null);
  assert.deepEqual(refazerPartida(REGRAS, C, [-1, -1, -1, -2]), { codigo: '14', valor: 1001 });
});

test('a dica que completa o milésimo palpite também encerra a partida', () => {
  const { estado } = jogar(comuns(999, 600));
  const r = REGRAS.aplicar({ ...estado, dicas: 0 }, { dica: true }, C);
  assert.equal(r.ok, true);
  assert.deepEqual(r.fim, { codigo: '14', valor: 1001 });
  assert.equal(r.ultimaAcao, 'limite');
});

test('refazerPartida recusa jogada depois do fim, 1.002 jogadas, registro sem fim, id fora da faixa e repetido', () => {
  assert.equal(refazerPartida(REGRAS, C, [SECRETA, idNaPosicao(9)]), null, 'jogada depois do acerto');
  assert.equal(refazerPartida(REGRAS, C, [-2, idNaPosicao(9)]), null, 'jogada depois da desistência');
  assert.equal(refazerPartida(REGRAS, C, [-2, -2]), null, 'desistir duas vezes');
  assert.equal(refazerPartida(REGRAS, C, [idNaPosicao(9)]), null, 'registro sem fim');
  assert.equal(refazerPartida(REGRAS, C, []), null);
  assert.equal(refazerPartida(REGRAS, C, [idNaPosicao(9), idNaPosicao(9), -2]), null, 'repetido');
  assert.equal(refazerPartida(REGRAS, C, [TOTAL, -2]), null, 'id fora da faixa');
  assert.equal(refazerPartida(REGRAS, C, [-3, -2]), null);
  assert.equal(refazerPartida(REGRAS, C, ['5', -2]), null);
  assert.equal(refazerPartida(REGRAS, C, 7), null);
  const demais = Array.from({ length: 1002 }, (_, i) => idNaPosicao(2 + i));
  assert.equal(refazerPartida(REGRAS, C, demais), null, '1.002 jogadas');
  assert.equal(reproduzirPartida(REGRAS, C, demais), null);
  assert.equal(refazerPartida(REGRAS, C, [...comuns(1000), -2]), null, 'desistir depois do milésimo, que já encerrou');
  assert.deepEqual(refazerPartida(REGRAS, C, comuns(1000)), { codigo: '14', valor: 1001 });
  assert.deepEqual(refazerPartida(REGRAS, C, [...comuns(999), SECRETA]), { codigo: '13', valor: 1000 });
});

test('refazerPartida: 300 partidas legais sorteadas dão o mesmo fim que o jogo direto', () => {
  const sortear = mulberry32(20261206);
  for (let k = 0; k < 300; k++) {
    let estado = REGRAS.estadoInicial(C);
    const jogadas = [];
    let fim = null;
    const limite = 5 + Math.floor(sortear() * 60);
    while (!fim && jogadas.length < limite) {
      const s = sortear();
      const bruta = s < 0.03 ? JOGADA_DESISTIR : s < 0.1 ? JOGADA_DICA : s < 0.14 ? SECRETA : Math.floor(sortear() * TOTAL);
      const lida = REGRAS.lerJogada(bruta, C);
      const r = REGRAS.aplicar(estado, lida, C);
      if (!r.ok) continue;
      estado = r.estado;
      fim = r.fim;
      jogadas.push(bruta);
    }
    if (!fim) jogadas.push(JOGADA_DESISTIR);
    const esperado = fim ?? { codigo: '14', valor: 1001 };
    assert.deepEqual(refazerPartida(REGRAS, C, jogadas), esperado, `partida ${k}`);
  }
});

test('o registro de uma dica leva -1 e o id da dica vem das regras: a partida refeita bate com o aparelho', () => {
  // O registro guarda -1; o id que a dica deu é recalculado pelas regras ao refazer a partida.
  const viaDica = reproduzirPartida(REGRAS, C, [idNaPosicao(300), -1, -2]);
  assert.deepEqual(viaDica.estado.ids, [idNaPosicao(300), idNaPosicao(150)]);
  assert.equal(viaDica.estado.dicas, 1);
});

test('vocabulário com menos de 1.000 palavras (o do exemplo): a dica sempre dá uma posição que existe, nunca a secreta', () => {
  const E = conteudoSorteado(7, 0);
  const indice = indiceDoConteudo(E);
  assert.equal(indice.total, 72);
  let estado = REGRAS.estadoInicial(E);
  const posicoes = [];
  for (let i = 0; i < MAX_DICAS; i++) {
    const r = REGRAS.aplicar(estado, { dica: true }, E);
    assert.equal(r.ok, true);
    const id = r.estado.ids.at(-1);
    assert.ok(Number.isInteger(id) && id >= 0 && id < 72, `id ${id}`);
    assert.notEqual(id, indice.secreta);
    posicoes.push(indice.posicao[id]);
    estado = r.estado;
  }
  assert.deepEqual(posicoes, [36, 18, 9]);
  assert.deepEqual(refazerPartida(REGRAS, E, [-1, indice.secreta]), { codigo: '0', valor: 2 });
});

test('as faixas de temperatura cobrem todas as posições, em ordem crescente', () => {
  assert.deepEqual(TEMPERATURAS.map((t) => t.id), ['acertou', 'fervendo', 'muito-quente', 'quente', 'morno', 'frio', 'gelado']);
  assert.deepEqual(TEMPERATURAS.map((t) => t.ate), [1, 10, 100, 500, 2000, 5000, Infinity]);
});

test('corpo no pior caso: 1.000 palpites de 5 dígitos e um token de 2.048 caracteres ficam abaixo de 16 KB', () => {
  const pior = Array.from({ length: 1000 }, (_, i) => 10000 + i);
  const corpo = JSON.stringify({ dia: '2026-12-05', jogadas: pior, turnstile: 't'.repeat(2048) });
  const bytes = Buffer.byteLength(corpo);
  assert.equal(MAX_CORPO_RESULTADO, 16384);
  assert.ok(bytes < MAX_CORPO_RESULTADO, `${bytes} bytes`);
  assert.ok(bytes < 9 * 1024, `${bytes} bytes: sobra bem mais de 7 KB`);
});
