import test from 'node:test';
import assert from 'node:assert/strict';
import { ErroApiJogo, carregarDesafioDoDia, classificarErroEnvio, criarClienteDiario } from './api.js';

// Relógio de Brasília: 2026-12-10 23:30 (02:30 UTC de 11/12). O servidor entrega só o dia dele.
const SERVIDOR = Date.parse('2026-12-11T02:30:00Z');
const HOJE = '2026-12-10';

function servidorFalso(agoraServidor = SERVIDOR) {
  const pedidos = [];
  return {
    pedidos,
    cliente: {
      desafio: async (dia) => {
        pedidos.push(dia);
        if (dia !== HOJE) {
          throw new ErroApiJogo(409, 'dia_diferente', 'dia', { erro: 'dia', codigo: 'dia_diferente', dia: HOJE, agora: new Date(agoraServidor).toISOString() });
        }
        return { status: 'ativo', dia, numero: 3 };
      },
    },
  };
}

test('relógio certo: um pedido só', async () => {
  const { cliente, pedidos } = servidorFalso();
  const r = await carregarDesafioDoDia(cliente, { agora: () => SERVIDOR });
  assert.deepEqual(pedidos, [HOJE]);
  assert.equal(r.resposta.dia, HOJE);
  assert.equal(r.deslocamento, 0);
});

test('relógio do aparelho adiantado: corrige pelo 409 e guarda a diferença', async () => {
  const { cliente, pedidos } = servidorFalso();
  const aparelho = SERVIDOR + 60 * 60 * 1000; // 1 h adiantado: já é 11/12 no aparelho
  const r = await carregarDesafioDoDia(cliente, { agora: () => aparelho });
  assert.deepEqual(pedidos, ['2026-12-11', HOJE]);
  assert.equal(r.resposta.dia, HOJE);
  assert.equal(r.deslocamento, -60 * 60 * 1000);
});

test('relógio do aparelho atrasado: corrige pelo 409 e guarda a diferença', async () => {
  // Servidor já em 11/12 (00:10 em Brasília); o aparelho, 1 h atrasado, ainda está em 10/12.
  const servidor = Date.parse('2026-12-11T03:10:00Z');
  const pedidos = [];
  const cliente = {
    desafio: async (dia) => {
      pedidos.push(dia);
      if (dia !== '2026-12-11') throw new ErroApiJogo(409, 'dia_diferente', 'dia', { erro: 'dia', dia: '2026-12-11', agora: new Date(servidor).toISOString() });
      return { status: 'ativo', dia, numero: 4 };
    },
  };
  const aparelho = servidor - 60 * 60 * 1000;
  const r = await carregarDesafioDoDia(cliente, { agora: () => aparelho });
  assert.deepEqual(pedidos, ['2026-12-10', '2026-12-11']);
  assert.equal(r.resposta.dia, '2026-12-11');
  assert.equal(r.deslocamento, 60 * 60 * 1000);
});

test('usa o deslocamento já conhecido para pedir o dia certo de primeira', async () => {
  const { cliente, pedidos } = servidorFalso();
  const aparelho = SERVIDOR + 60 * 60 * 1000;
  await carregarDesafioDoDia(cliente, { agora: () => aparelho, deslocamento: -60 * 60 * 1000 });
  assert.deepEqual(pedidos, [HOJE]);
});

test('não fica em laço: 409 repetido e outros erros sobem', async () => {
  let n = 0;
  const teimoso = { desafio: async () => { n++; throw new ErroApiJogo(409, 'dia_diferente', 'x', { erro: 'x', dia: `2026-12-${10 + n}` }); } };
  await assert.rejects(carregarDesafioDoDia(teimoso, { agora: () => SERVIDOR }), ErroApiJogo);
  assert.ok(n <= 3);
  const mudo = { desafio: async () => { throw new ErroApiJogo(409, 'dia_diferente', 'x', { erro: 'x', dia: HOJE }); } };
  await assert.rejects(carregarDesafioDoDia(mudo, { agora: () => SERVIDOR }), /x/);
  const falha = { desafio: async () => { throw new ErroApiJogo(429, 'limite', 'x'); } };
  await assert.rejects(carregarDesafioDoDia(falha, { agora: () => SERVIDOR }), (e) => e.status === 429);
});

test('o cliente: caminhos, credenciais e erros', async () => {
  const chamadas = [];
  const resposta = (status, corpo) => ({ ok: status < 400, status, json: async () => corpo });
  const fetchFn = async (url, init) => { chamadas.push([url, init]); return resposta(200, { ok: 1 }); };
  const c = criarClienteDiario('quanto-custava', fetchFn);
  await c.desafio(HOJE);
  await c.comunidade(HOJE);
  await c.enviarResultado({ dia: HOJE, jogadas: [1] });
  assert.equal(chamadas[0][0], '/api/jogos/desafio?jogo=quanto-custava&dia=2026-12-10');
  assert.equal(chamadas[0][1].credentials, 'omit');
  assert.equal(chamadas[1][0], '/api/jogos/comunidade?jogo=quanto-custava&dia=2026-12-10');
  assert.equal(chamadas[1][1].credentials, 'omit');
  assert.equal(chamadas[2][0], '/api/jogos/resultado?jogo=quanto-custava');
  assert.equal(chamadas[2][1].credentials, 'same-origin');
  assert.equal(chamadas[2][1].method, 'POST');
  assert.deepEqual(JSON.parse(chamadas[2][1].body), { dia: HOJE, jogadas: [1] });

  const falhaRede = criarClienteDiario('x', async () => { throw new TypeError('rede'); });
  await assert.rejects(falhaRede.desafio(HOJE), (e) => e.status === 0 && e.codigo === 'rede');
  const e403 = criarClienteDiario('x', async () => resposta(403, { erro: 'v', codigo: 'verificacao_necessaria' }));
  await assert.rejects(e403.enviarResultado({ dia: HOJE, jogadas: [] }), (e) => e.status === 403 && e.codigo === 'verificacao_necessaria');
  const html = criarClienteDiario('x', async () => ({ ok: true, status: 200, json: async () => { throw new Error('html'); } }));
  await assert.rejects(html.desafio(HOJE), (e) => e.status === 0);
});

test('classificarErroEnvio', () => {
  const e = (status, codigo) => new ErroApiJogo(status, codigo, 'x');
  assert.equal(classificarErroEnvio(new Error('?')), 'rede');
  assert.equal(classificarErroEnvio(e(0, 'rede')), 'rede');
  assert.equal(classificarErroEnvio(e(403, 'verificacao_necessaria')), 'verificacao_necessaria');
  assert.equal(classificarErroEnvio(e(403, 'verificacao_falhou')), 'verificacao_falhou');
  assert.equal(classificarErroEnvio(e(409, 'dia_diferente')), 'dia');
  assert.equal(classificarErroEnvio(e(404, 'sem_desafio')), 'dia');
  assert.equal(classificarErroEnvio(e(400, 'resultado_invalido')), 'invalido');
  assert.equal(classificarErroEnvio(e(413, undefined)), 'invalido');
  assert.equal(classificarErroEnvio(e(429, 'limite')), 'limite');
  assert.equal(classificarErroEnvio(e(503, 'indisponivel')), 'indisponivel');
  assert.equal(classificarErroEnvio(e(418, undefined)), 'generico');
});
