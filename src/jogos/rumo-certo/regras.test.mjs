// Testes das regras puras do Rumo Certo (docs/jogos/rumo-certo/PLANO.md, seção 11.1). Só códigos da tabela pública.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REGRAS, MAX_PALPITES } from './regras.js';
import { refazerPartida } from '../diario/refazer.js';
import tabela from './municipios.gerado.js';
import { montarIndice } from './tabela.js';

const codigos = montarIndice(tabela).lista.map((m) => m.codigo);
const RESPOSTA = codigos[10];
const conteudo = { resposta: RESPOSTA };
const outros = codigos.filter((c) => c !== RESPOSTA);
const jogar = (lista) => refazerPartida(REGRAS, conteudo, lista.map((codigo) => ({ codigo })));

test('constantes e estado inicial', () => {
  assert.equal(MAX_PALPITES, 6);
  assert.equal(REGRAS.maxJogadas, 6);
  assert.equal(REGRAS.versao, 1);
  assert.deepEqual(REGRAS.estadoInicial(), { palpites: [] });
});

test('lerJogada aceita só { codigo } plausível', () => {
  assert.deepEqual(REGRAS.lerJogada({ codigo: RESPOSTA }), { codigo: RESPOSTA });
  assert.deepEqual(REGRAS.lerJogada({ codigo: RESPOSTA, extra: 1 }), { codigo: RESPOSTA });
  for (const ruim of [null, undefined, 3, 'x', [], {}, { codigo: String(RESPOSTA) }, { codigo: RESPOSTA + 1 }, { codigo: 1.5 }, { codigo: 99 }, { codigo: null }, [RESPOSTA]]) {
    assert.equal(REGRAS.lerJogada(ruim), null, JSON.stringify(ruim));
  }
});

test('palpite repetido é recusado e não gasta tentativa', () => {
  const e1 = REGRAS.aplicar(REGRAS.estadoInicial(), { codigo: outros[0] }, conteudo);
  assert.ok(e1.ok);
  assert.deepEqual(REGRAS.aplicar(e1.estado, { codigo: outros[0] }, conteudo), { ok: false, codigo: 'repetido' });
});

test('acerto no 1º palpite, no 6º e derrota no 6º', () => {
  assert.deepEqual(jogar([RESPOSTA]), { codigo: '1' });
  assert.deepEqual(jogar([...outros.slice(0, 5), RESPOSTA]), { codigo: '6' });
  assert.deepEqual(jogar([...outros.slice(0, 2), RESPOSTA]), { codigo: '3' });
  assert.deepEqual(jogar(outros.slice(0, 6)), { codigo: 'x' });
  const r = REGRAS.aplicar({ palpites: outros.slice(0, 5) }, { codigo: outros[5] }, conteudo);
  assert.equal(r.ok && r.fim?.codigo, 'x');
  assert.equal(r.ok && r.ultimaAcao, 'errou');
  const meio = REGRAS.aplicar({ palpites: [] }, { codigo: outros[0] }, conteudo);
  assert.equal(meio.ok && meio.fim, null);
  assert.equal(REGRAS.aplicar({ palpites: [] }, { codigo: RESPOSTA }, conteudo).ultimaAcao, 'acertou');
});

test('recusa jogada depois do fim, 7 jogadas e registro sem fim', () => {
  assert.equal(jogar([RESPOSTA, outros[0]]), null, 'jogada depois do acerto');
  assert.equal(jogar([...outros.slice(0, 6), outros[6]]), null, '7 jogadas');
  assert.equal(jogar(outros.slice(0, 3)), null, 'sem fim');
  assert.equal(jogar([]), null);
  assert.equal(jogar([outros[0], outros[0], RESPOSTA]), null, 'repetido');
  assert.equal(refazerPartida(REGRAS, conteudo, [{ codigo: 1234567 }]), null, 'código implausível');
});

test('300 partidas legais sorteadas, com semente fixa, são aceitas com o mesmo fim', () => {
  let s = 20261205;
  const sorteio = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < 300; i++) {
    const alvo = codigos[Math.floor(sorteio() * codigos.length)];
    const c = { resposta: alvo };
    let estado = REGRAS.estadoInicial();
    const jogadas = [];
    let fim = null;
    while (!fim) {
      // 1 em 4 chances de acertar a cada palpite, para variar o tamanho das partidas.
      let codigo = sorteio() < 0.25 ? alvo : codigos[Math.floor(sorteio() * codigos.length)];
      while (estado.palpites.includes(codigo)) codigo = codigos[Math.floor(sorteio() * codigos.length)];
      const r = REGRAS.aplicar(estado, { codigo }, c);
      assert.ok(r.ok);
      jogadas.push({ codigo });
      estado = r.estado;
      fim = r.fim;
    }
    assert.deepEqual(refazerPartida(REGRAS, c, jogadas), fim, `partida ${i}`);
  }
});
