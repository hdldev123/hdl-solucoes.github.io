// Testes das pistas, dos textos e do compartilhar (docs/jogos/rumo-certo/PLANO.md, seções 9 e 11). Municípios sintéticos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pistasDoPalpite } from './pistas.js';
import { TEXTOS, anuncioDoPalpite, direcaoComPreposicao, formatarKm, formatarPopulacao } from './textos.js';
import { linhasDoCompartilhar } from './compartilhar.js';

const m = (codigo, uf, lat, lon, pop, litoral) => ({ codigo, nome: `Cidade ${codigo}`, uf, regiao: 'x', lat, lon, pop, litoral, estimada: false, normal: '' });
// Dois no Sul (RS 43, SC 42), um no Nordeste (CE 23).
const ALVO = m(4300001, 'RS', -30, -51, 100000, false);
const VIZINHO_SC = m(4200001, 'SC', -27, -49, 200000, true);
const MESMO_ESTADO = m(4300002, 'RS', -30, -52, 50000, false);
const NORDESTE = m(2300001, 'CE', -4, -38, 100000, true);

test('pistas: acerto, estado, região, população e litoral', () => {
  const acerto = pistasDoPalpite(ALVO, ALVO);
  assert.equal(acerto.acertou, true);
  assert.equal(acerto.distancia, 0);
  const sc = pistasDoPalpite(VIZINHO_SC, ALVO);
  assert.deepEqual([sc.acertou, sc.mesmoEstado, sc.mesmaRegiao, sc.populacao, sc.litoral, sc.mesmoLitoral], [false, false, true, 'menos', true, false]);
  assert.ok(sc.distancia > 300 && sc.distancia < 400);
  assert.equal(sc.setor, 5, 'o alvo fica ao sudoeste de SC'); // lat menor e lon menor
  const rs = pistasDoPalpite(MESMO_ESTADO, ALVO);
  assert.deepEqual([rs.mesmoEstado, rs.mesmaRegiao, rs.populacao, rs.mesmoLitoral], [true, true, 'mais', true]);
  assert.equal(rs.setor, 2, 'o alvo fica a leste');
  const ce = pistasDoPalpite(NORDESTE, ALVO);
  assert.deepEqual([ce.mesmaRegiao, ce.populacao], [false, 'igual']);
});

test('textos: população e distância no formato brasileiro', () => {
  assert.equal(formatarKm(1234), '1.234 km');
  assert.equal(formatarKm(7), '7 km');
  assert.equal(formatarPopulacao(8123), '8.123');
  assert.equal(formatarPopulacao(345000), '345 mil');
  assert.equal(formatarPopulacao(345400), '345 mil');
  assert.equal(formatarPopulacao(1200000), '1,2 milhão');
  assert.equal(formatarPopulacao(1000000), '1 milhão');
  assert.equal(formatarPopulacao(12300000), '12,3 milhões');
  assert.equal(direcaoComPreposicao(0), 'ao norte');
  assert.equal(direcaoComPreposicao(1), 'a nordeste');
  assert.equal(direcaoComPreposicao(4), 'ao sul');
  assert.equal(direcaoComPreposicao(6), 'a oeste');
});

test('textos: o "Como jogar" fala em 6 palpites e os créditos citam o IBGE', () => {
  assert.equal(TEXTOS.comoJogar.length, 4);
  assert.match(TEXTOS.comoJogar[3], /6 palpites/);
  assert.match(TEXTOS.creditos, /IBGE/);
  assert.match(TEXTOS.creditos, /Localidades do Brasil 2022/);
  assert.match(TEXTOS.creditos, /Censo Demográfico 2022/);
  assert.match(TEXTOS.creditos, /Defrontantes com o Mar 2024/);
  assert.equal(TEXTOS.fatia('x'), 'Não acertou');
  assert.equal(TEXTOS.fatia('1'), '1 palpite');
  assert.equal(TEXTOS.fatia('4'), '4 palpites');
  assert.equal(TEXTOS.fim.acertou(1), 'Acertou em 1 palpite!');
  assert.equal(TEXTOS.fim.acertou(3), 'Acertou em 3 palpites!');
});

test('anúncio do palpite diz distância, direção, estado, região, população e litoral do dia', () => {
  const a = anuncioDoPalpite(VIZINHO_SC, pistasDoPalpite(VIZINHO_SC, ALVO));
  assert.match(a, /^Cidade 4200001 \(SC\): \d+ km a sudoeste\. Outro estado, mesma região\. A cidade do dia tem menos habitantes e não fica no litoral\.$/);
  const b = anuncioDoPalpite(MESMO_ESTADO, pistasDoPalpite(MESMO_ESTADO, ALVO));
  assert.match(b, /a leste\. Mesmo estado\. A cidade do dia tem mais habitantes e não fica no litoral\.$/);
  const c = anuncioDoPalpite(NORDESTE, pistasDoPalpite(NORDESTE, ALVO));
  assert.match(c, /Outra região\. A cidade do dia tem a mesma população e não fica no litoral\.$/);
  assert.equal(anuncioDoPalpite(ALVO, pistasDoPalpite(ALVO, ALVO)), 'Cidade 4300001 (RS): Na mosca!');
  // Litoral do dia: sim, quando o palpite tem litoral e a marca é "igual".
  const praia = m(4300009, 'RS', -30, -51, 100000, true);
  assert.match(anuncioDoPalpite(MESMO_ESTADO, pistasDoPalpite(MESMO_ESTADO, praia)), /e fica no litoral\.$/);
});

test('compartilhar: N/6 ou X/6, seta e distância, 🎯 no acerto, sem nome de município', () => {
  const errou = pistasDoPalpite(VIZINHO_SC, ALVO);
  const leste = pistasDoPalpite(MESMO_ESTADO, ALVO);
  const acerto = pistasDoPalpite(ALVO, ALVO);
  const ganhou = linhasDoCompartilhar({ palpites: [errou, leste, acerto], fim: { codigo: '3' } });
  assert.equal(ganhou[0], '3/6');
  assert.match(ganhou[1], /^↙️ \d+ km$/);
  assert.match(ganhou[2], /^➡️ \d+ km$/);
  assert.equal(ganhou[3], '🎯');
  const perdeu = linhasDoCompartilhar({ palpites: Array(6).fill(errou), fim: { codigo: 'x' } });
  assert.equal(perdeu[0], 'X/6');
  assert.equal(perdeu.length, 7);
  assert.ok(!ganhou.join('\n').includes('Cidade'));
  assert.deepEqual(linhasDoCompartilhar({ palpites: [], fim: null }), ['X/6']);
  assert.deepEqual(linhasDoCompartilhar({ palpites: [], fim: { codigo: '3' } }), ['3/6'], 'o placar vem do código de fim');
});
