// Máquina de estados do Primeiro Acorde (docs/jogos/primeiro-acorde/PLANO.md, seção 7, item 2): lógica pura.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aplicarAcao, etapaAtual, lerPartida, montarComunidade, montarEstado, montarRevelacao, partidaPublica,
} from '../_lib/jogos/primeiro-acorde/partida.js';
import { ETAPAS, IDS_OPCOES, ULTIMA_ETAPA } from '../../src/jogos/primeiro-acorde/contrato.js';

const VAZIA = lerPartida(null);

/** Todas as jogadas possíveis numa partida: acertar, errar com cada opção errada ainda disponível e pular. */
function jogadasPossiveis(p, correta) {
  const jogadas = [{ acao: 'palpite', opcao: correta }, { acao: 'pular' }];
  for (const id of IDS_OPCOES) {
    if (id !== correta && !p.elim.includes(id)) jogadas.push({ acao: 'palpite', opcao: id });
  }
  return jogadas;
}

/** Enumera por completo todas as sequências de ações, de cada opção certa possível. */
function enumerar(correta) {
  const folhas = [];
  const andar = (p, caminho) => {
    for (const jogada of jogadasPossiveis(p, correta)) {
      const r = aplicarAcao(p, jogada, correta);
      assert.equal(r.ok, true, `jogada ${JSON.stringify(jogada)} depois de ${caminho.join(',')}`);
      const proximo = [...caminho, jogada];
      assert.ok(proximo.length <= 4, 'uma partida termina em até 4 ações');
      assert.equal(r.partida.elim.includes(correta), false, 'a opção certa nunca é descartada');
      if (r.partida.res === null) {
        assert.ok(proximo.length < 4, 'depois da 4ª ação a partida precisa ter terminado');
        andar(r.partida, proximo);
      } else {
        folhas.push({ caminho: proximo, partida: r.partida, ultimaAcao: r.ultimaAcao });
      }
    }
  };
  andar(VAZIA, []);
  return folhas;
}

test('enumeração completa: toda sequência termina em até 4 ações, com o resultado certo', () => {
  let total = 0;
  for (const correta of IDS_OPCOES) {
    for (const f of enumerar(correta)) {
      total += 1;
      const { partida, caminho } = f;
      const ultima = caminho.at(-1);
      const acertou = ultima.acao === 'palpite' && ultima.opcao === correta;
      if (acertou) assert.equal(partida.res, String(ETAPAS[caminho.length - 1]), 'acertar na etapa k dá ETAPAS[k]');
      else assert.equal(partida.res, 'x', 'sem acerto dá x');
      assert.equal(partida.hist.length, caminho.length);
      assert.equal(partida.hist.at(-1), acertou ? 'a' : ultima.acao === 'pular' ? 'p' : 'e');
      assert.equal(f.ultimaAcao, acertou ? 'acertou' : ultima.acao === 'pular' ? 'desistiu' : 'errou');
      // Só termina sem acerto em dois casos: pulou na etapa de 8 s ou não sobrou opção para tentar.
      if (!acertou) {
        if (ultima.acao === 'pular') assert.equal(caminho.length, ULTIMA_ETAPA + 1);
        else assert.ok(caminho.length === ULTIMA_ETAPA + 1 || partida.elim.length === 3);
      }
    }
  }
  assert.ok(total > 100, `enumerou ${total} sequências`);
});

test('os resultados possíveis são exatamente 1, 2, 4, 8 e x', () => {
  const vistos = new Set();
  for (const f of enumerar('2')) vistos.add(f.partida.res);
  assert.deepEqual([...vistos].sort(), ['1', '2', '4', '8', 'x']);
});

test('exemplos do plano: p,p,a dá 4; e,p,e,a dá 8; e,e,e dá x; p,p,p,p dá x', () => {
  const rodar = (acoes, correta = '2') => {
    let p = VAZIA;
    let ultima = null;
    for (const a of acoes) {
      const r = aplicarAcao(p, a, correta);
      assert.equal(r.ok, true);
      p = r.partida;
      ultima = r.ultimaAcao;
    }
    return { p, ultima };
  };
  const certa = { acao: 'palpite', opcao: '2' };
  const errada = (id) => ({ acao: 'palpite', opcao: id });
  const pular = { acao: 'pular' };
  assert.equal(rodar([certa]).p.res, '1');
  assert.equal(rodar([pular, pular, certa]).p.res, '4');
  const oito = rodar([errada('1'), pular, errada('3'), certa]);
  assert.equal(oito.p.res, '8');
  assert.equal(oito.p.hist, 'epea');
  assert.equal(oito.p.elim, '13');
  const tresErros = rodar([errada('1'), errada('3'), errada('4')]);
  assert.equal(tresErros.p.res, 'x');
  assert.equal(tresErros.p.hist, 'eee', 'sobrou 1 opção: fim, sem 4ª etapa');
  assert.equal(tresErros.ultima, 'errou');
  const desistiu = rodar([pular, pular, pular, pular]);
  assert.equal(desistiu.p.res, 'x');
  assert.equal(desistiu.ultima, 'desistiu');
});

test('opção já descartada é recusada; depois do fim, tudo é recusado', () => {
  const r1 = aplicarAcao(VAZIA, { acao: 'palpite', opcao: '1' }, '2');
  assert.equal(r1.ok, true);
  assert.deepEqual(aplicarAcao(r1.partida, { acao: 'palpite', opcao: '1' }, '2'), { ok: false, codigo: 'opcao_invalida' });
  const fim = aplicarAcao(VAZIA, { acao: 'palpite', opcao: '2' }, '2').partida;
  for (const jogada of [{ acao: 'pular' }, { acao: 'palpite', opcao: '3' }, { acao: 'palpite', opcao: '2' }]) {
    assert.deepEqual(aplicarAcao(fim, jogada, '2'), { ok: false, codigo: 'partida_encerrada' });
  }
});

test('opção fora de 1 a 4 ou palpite sem opção são recusados', () => {
  for (const opcao of ['0', '5', 'a', undefined, 3]) {
    assert.deepEqual(aplicarAcao(VAZIA, { acao: 'palpite', opcao }, '2'), { ok: false, codigo: 'opcao_invalida' });
  }
});

test('aplicarAcao não muda a partida recebida', () => {
  const p = Object.freeze({ hist: '', elim: '', res: null });
  const r = aplicarAcao(p, { acao: 'palpite', opcao: '1' }, '2');
  assert.equal(r.ok, true);
  assert.deepEqual(p, { hist: '', elim: '', res: null });
});

test('lerPartida: hash vazio, valores numéricos do Upstash e lixo', () => {
  assert.deepEqual(lerPartida(null), { hist: '', elim: '', res: null });
  assert.deepEqual(lerPartida({}), { hist: '', elim: '', res: null });
  // O Upstash converte "31" em 31 e "4" em 4.
  assert.deepEqual(lerPartida({ hist: 'ee', elim: 31, res: 4, criadaEm: 'x' }), { hist: 'ee', elim: '31', res: '4' });
  assert.deepEqual(lerPartida({ hist: 'zz9', elim: '09', res: 'abc' }), { hist: '', elim: '', res: null });
});

test('etapaAtual e partidaPublica', () => {
  assert.equal(etapaAtual(VAZIA), 0);
  assert.deepEqual(partidaPublica(VAZIA), { etapa: 0, historico: [], eliminadas: [], resultado: null });
  assert.deepEqual(partidaPublica({ hist: 'ep', elim: '3', res: null }), { etapa: 2, historico: ['e', 'p'], eliminadas: ['3'], resultado: null });
  // No fim, etapa é a etapa em que a partida acabou (historico.length - 1).
  assert.deepEqual(partidaPublica({ hist: 'epa', elim: '3', res: '4' }), { etapa: 2, historico: ['e', 'p', 'a'], eliminadas: ['3'], resultado: '4' });
  assert.deepEqual(partidaPublica({ hist: 'a', elim: '', res: '1' }).etapa, 0);
});

const DESAFIO = {
  dia: 1,
  opcoes: [{ titulo: 'A', artista: 'a' }, { titulo: 'B', artista: 'b' }, { titulo: 'C', artista: 'c' }, { titulo: 'D', artista: 'd' }],
  correta: 1,
  resposta: { titulo: 'B', artista: 'b', ano: 2019, deezerId: 123, capa: null, inicio: 0 },
};

test('montarRevelacao e montarComunidade', () => {
  assert.deepEqual(montarRevelacao(DESAFIO), {
    opcaoCorreta: '2', titulo: 'B', artista: 'b', ano: 2019, capa: null, linkDeezer: 'https://www.deezer.com/track/123',
  });
  assert.deepEqual(montarComunidade([20, 50, 60, 30, 40]), {
    total: 200,
    resultados: {
      1: { pessoas: 20, percentual: 10 }, 2: { pessoas: 50, percentual: 25 }, 4: { pessoas: 60, percentual: 30 },
      8: { pessoas: 30, percentual: 15 }, x: { pessoas: 40, percentual: 20 },
    },
  });
  const vazia = montarComunidade([null, undefined, 'x', -3, 0]);
  assert.equal(vazia.total, 0);
  assert.equal(vazia.resultados.x.percentual, 0);
});

test('montarEstado: sem revelação nem comunidade antes do fim', () => {
  const jogando = montarEstado({ dia: '2026-12-15', numero: 1, partida: { hist: 'e', elim: '3', res: null }, desafio: DESAFIO });
  assert.equal(jogando.status, 'jogando');
  assert.equal(jogando.revelacao, null);
  assert.equal(jogando.comunidade, null);
  const texto = JSON.stringify(jogando);
  assert.doesNotMatch(texto, /123|2019|deezer\.com|correta/i);
  const fim = montarEstado({
    dia: '2026-12-15', numero: 1, partida: { hist: 'a', elim: '', res: '1' }, desafio: DESAFIO, contagens: [1, 0, 0, 0, 0],
  });
  assert.equal(fim.status, 'fim');
  assert.equal(fim.revelacao.opcaoCorreta, '2');
  assert.equal(fim.comunidade.total, 1);
  assert.equal(fim.comunidade.resultados['1'].percentual, 100);
});
