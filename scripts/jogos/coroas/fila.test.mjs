// Script de Coroas (docs/jogos/coroas/PLANO.md, CR-17): a saída traz só contagens e tempos, nunca tabuleiro.
// A chave é gerada aqui; nunca se usa a real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gerarChave } from '../../../api/_lib/jogos/diario/cifra.js';
import { VARIAVEL_CHAVE_FILAS, sementeDoDia } from '../../../api/_lib/jogos/diario/chaves.js';
import { gerarV1 } from '../../../api/_lib/jogos/coroas/gerador.js';
import { somarDias } from '../../../src/jogos/diario/dia.js';
import { executar } from './fila.mjs';

const AGORA = new Date('2026-12-05T15:00:00Z');

async function rodar(argv, env = {}) {
  const linhas = [];
  const codigo = await executar(argv, { log: (m) => linhas.push(m), env, agora: AGORA });
  return { codigo, texto: linhas.join('\n'), linhas };
}

/** Todos os tabuleiros e soluções que a saída não pode mostrar. */
function segredos(chave, dias, ensaio) {
  return Array.from({ length: dias }, (_, k) => {
    const dia = somarDias('2026-12-05', k);
    const t = gerarV1(sementeDoDia({ chave, slug: 'coroas', dia, ensaio }), { dia });
    return [t.regioes, t.solucao.join(''), t.solucao.join(',')];
  }).flat();
}

test('--verificar com chave: 30 tabuleiros ok e o maior tempo, sem tabuleiro', async () => {
  const chave = gerarChave();
  const r = await rodar(['--verificar'], { [VARIAVEL_CHAVE_FILAS]: chave });
  assert.equal(r.codigo, 0);
  assert.equal(r.linhas.length, 1);
  assert.match(r.texto, /^30 tabuleiros ok .*Maior tempo de geração: [\d.]+ ms\.$/);
  for (const s of segredos(chave, 30, false)) assert.ok(!r.texto.includes(s));
  assert.ok(!r.texto.includes(chave));
});

test('--verificar sem chave ou com chave inválida: sai com 1 e explica, sem mostrar nada', async () => {
  for (const env of [{}, { [VARIAVEL_CHAVE_FILAS]: 'nao-e-chave' }, { [VARIAVEL_CHAVE_FILAS]: '' }]) {
    const r = await rodar(['--verificar'], env);
    assert.equal(r.codigo, 1);
    assert.match(r.texto, /JOGOS_CHAVE_FILAS/);
    assert.ok(!r.texto.includes('nao-e-chave'));
  }
});

test('--medir: tempos e contagens por tamanho, dentro da meta, sem tabuleiro', async () => {
  const r = await rodar(['--medir']);
  assert.equal(r.codigo, 0, r.texto);
  assert.match(r.texto, /365 dias com a semente de ensaio/);
  for (const n of [7, 8, 9, 10]) assert.match(r.texto, new RegExp(`${n}×${n}\\s+\\d+ dias\\s+mediana`));
  assert.match(r.texto, /365 de 365 ok/);
  assert.match(r.texto, /Meta de tempo .*: dentro/);
  for (const s of segredos(null, 365, true)) assert.ok(!r.texto.includes(s));
  assert.ok(r.linhas.every((l) => l.length < 200));
});

test('opção desconhecida, ausente ou repetida: mostra o uso e sai com 1', async () => {
  for (const argv of [[], ['--rascunho'], ['--medir', '--verificar'], ['--csv=x'], ['coroas'], ['--medir', '--medir']]) {
    const r = await rodar(argv);
    assert.equal(r.codigo, 1, argv.join(' '));
    assert.match(r.texto, /Uso: npm run jogos:fila -- coroas/);
  }
});
