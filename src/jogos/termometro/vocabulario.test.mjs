// Vocabulário gerado do Termômetro (docs/jogos/termometro/PLANO.md, seção 11.4). Dado público. As mensagens citam só posições
// e contagens, nunca a palavra. Este teste só lê os módulos prontos: não baixa nada e não regenera nada.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import PALAVRAS, { LICENCAS } from './vocabulario.v1.gerado.js';
import EXEMPLO, { LICENCAS as LICENCAS_EXEMPLO } from './vocabulario.exemplo.gerado.js';
import { VOCABULARIOS } from './vocabulario-info.gerado.js';
import { chaveSemAcento } from './busca.js';
import { estaBloqueada } from '../../../scripts/jogos/termometro/bloqueio.mjs';

const sha256 = (lista) => createHash('sha256').update(lista.join('\n'), 'utf8').digest('hex');
const FORMA = /^[a-záàâãéêíóôõúç]{2,}$/;

test('o total e o SHA-256 do v1 são os de vocabulario-info.gerado.js', () => {
  assert.ok(Array.isArray(PALAVRAS));
  assert.equal(PALAVRAS.length, VOCABULARIOS[1].total);
  assert.equal(sha256(PALAVRAS), VOCABULARIOS[1].sha256);
  assert.ok(PALAVRAS.length >= 10000 && PALAVRAS.length < 65535, `${PALAVRAS.length} palavras`);
});

test('o total e o SHA-256 do vocabulário de exemplo (versão 0) são os de vocabulario-info.gerado.js', () => {
  assert.equal(EXEMPLO.length, VOCABULARIOS[0].total);
  assert.equal(sha256(EXEMPLO), VOCABULARIOS[0].sha256);
  assert.equal(new Set(EXEMPLO).size, EXEMPLO.length);
  assert.ok(EXEMPLO.every((p) => FORMA.test(p)));
  assert.ok(!/MIT|CC BY/.test(LICENCAS_EXEMPLO), 'o exemplo é inventado e não leva crédito de modelo');
});

test('as versões do vocabulário são 0 (exemplo) e 1 em diante, com total e SHA-256 válidos', () => {
  for (const [versao, { total, sha256: hash }] of Object.entries(VOCABULARIOS)) {
    assert.ok(Number.isInteger(Number(versao)) && Number(versao) >= 0, versao);
    assert.ok(Number.isInteger(total) && total >= 2 && total <= 65535, `versão ${versao}`);
    assert.match(hash, /^[0-9a-f]{64}$/, `versão ${versao}`);
  }
  assert.ok(Object.isFrozen(VOCABULARIOS));
});

test('nenhuma palavra repetida', () => {
  const vistas = new Set();
  const repetidas = [];
  PALAVRAS.forEach((p, i) => { if (vistas.has(p)) repetidas.push(i); vistas.add(p); });
  assert.deepEqual(repetidas, [], 'posições repetidas');
});

test('todas as palavras têm a forma esperada: só letras minúsculas do português, sem hífen e sem grafia anterior ao Acordo', () => {
  const ruins = [];
  PALAVRAS.forEach((p, i) => { if (typeof p !== 'string' || !FORMA.test(p) || p.includes('ü')) ruins.push(i); });
  assert.deepEqual(ruins, [], 'posições com forma inesperada');
});

test('nenhuma palavra da versão mais nova é bloqueada pela moderação do site nem pela lista própria', async () => {
  // Só a mais nova: uma versão já publicada não pode depender de listas que mudam com o tempo.
  const maisNova = Math.max(...Object.keys(VOCABULARIOS).map(Number));
  assert.ok(maisNova >= 1);
  const palavras = (await import(`./vocabulario.v${maisNova}.gerado.js`)).default;
  const bloqueadas = [];
  palavras.forEach((p, i) => { if (estaBloqueada(p)) bloqueadas.push(i); });
  assert.deepEqual(bloqueadas, [], `posições bloqueadas na v${maisNova}`);
});

test('a ordem é a da chave sem acento (TM-03): a lista não volta atrás', () => {
  const fora = [];
  for (let i = 1; i < PALAVRAS.length; i++) if (chaveSemAcento(PALAVRAS[i - 1]) > chaveSemAcento(PALAVRAS[i])) fora.push(i);
  assert.deepEqual(fora, [], 'posições fora de ordem');
});

test('LICENCAS traz o aviso da licença MIT e o crédito CC BY 4.0, com os dois autores e as fontes', () => {
  assert.equal(typeof LICENCAS, 'string');
  assert.ok(LICENCAS.includes('MIT License'), 'aviso MIT');
  assert.ok(LICENCAS.includes('Permission is hereby granted, free of charge'), 'texto da MIT');
  assert.ok(LICENCAS.includes('The above copyright notice and this permission notice shall be included in all copies'), 'condição da MIT');
  assert.ok(LICENCAS.includes('CC BY 4.0'), 'crédito CC BY 4.0');
  assert.ok(LICENCAS.includes('https://creativecommons.org/licenses/by/4.0/'), 'endereço da licença');
  assert.ok(LICENCAS.includes('NILC'), 'autor do modelo');
  assert.ok(LICENCAS.includes('PortiLexicon-UD'), 'fonte da lista');
  assert.ok(/mudan[çc]a/i.test(LICENCAS), 'a CC BY pede que se diga o que foi mudado');
});
