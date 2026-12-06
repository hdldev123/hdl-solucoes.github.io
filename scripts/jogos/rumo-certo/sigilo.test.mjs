// Conferência local de sigilo (docs/jogos/rumo-certo/PLANO.md, seção 15): os arquivos versionados do jogo não podem trazer
// código nem nome de município de `fila.csv` ou `turisticas.csv`, fora as listas completas. Só roda onde `dados/` existe
// (a curadoria fica fora do git). Falha mostrando só contagens, nunca o município.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import tabela from '../../../src/jogos/rumo-certo/municipios.gerado.js';
import { montarIndice } from '../../../src/jogos/rumo-certo/tabela.js';
import { normalizarNome } from '../../../src/jogos/rumo-certo/busca.js';
import { lerCsv } from '../disco-de-ouro/csv.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const FILA = resolve(RAIZ, 'scripts/jogos/rumo-certo/dados/fila.csv');
const TURISTICAS = resolve(RAIZ, 'scripts/jogos/rumo-certo/dados/turisticas.csv');
const PASTAS = ['src/jogos/rumo-certo', 'api/_lib/jogos/rumo-certo', 'scripts/jogos/rumo-certo', 'docs/jogos/rumo-certo', 'api/_testes'];
const ARQUIVOS_EXTRAS = ['docs/jogos/adr-007-rumo-certo.md'];
/** Listas completas (todas as capitais, polos, a tabela inteira) e este próprio teste podem citar qualquer município. */
const LISTAS_COMPLETAS = ['src/jogos/rumo-certo/geo.js', 'src/jogos/rumo-certo/tabela.test.mjs', 'src/jogos/rumo-certo/municipios.gerado.js', 'scripts/jogos/rumo-certo/polos.json'];
const IGNORAR = new Set(['dados', 'fontes', 'node_modules']);

/** @param {string} pasta @returns {string[]} */
function arquivos(pasta) {
  const abs = resolve(RAIZ, pasta);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).flatMap((n) => {
    if (IGNORAR.has(n)) return [];
    const caminho = resolve(abs, n);
    if (statSync(caminho).isDirectory()) return arquivos(relative(RAIZ, caminho));
    const rel = relative(RAIZ, caminho).split(sep).join('/');
    return pastaDoJogo(rel) ? [rel] : [];
  });
}
/** Em `api/_testes` só os arquivos do jogo. @param {string} caminho */
const pastaDoJogo = (rel) => !rel.startsWith('api/_testes/') || rel.startsWith('api/_testes/rumo-certo');

test('os arquivos versionados do jogo não citam município da fila nem das turísticas', { skip: !existsSync(FILA) || !existsSync(TURISTICAS) }, () => {
  const indice = montarIndice(tabela);
  const codigosDe = (/** @type {string} */ arq, /** @type {string} */ coluna) => lerCsv(readFileSync(arq, 'utf8')).linhas.map((l) => Number(l.valores[coluna]));
  const sigilosos = new Set([...codigosDe(FILA, 'codigo'), ...codigosDe(TURISTICAS, 'codigo')].filter((c) => indice.porCodigo.has(c)));
  const nomes = [...sigilosos].map((c) => /** @type {{ normal: string }} */ (indice.porCodigo.get(c)).normal).filter((n) => n.length >= 4);
  let comCodigo = 0;
  let comNome = 0;
  const lista = [...PASTAS.flatMap(arquivos), ...ARQUIVOS_EXTRAS].filter((a) => !LISTAS_COMPLETAS.includes(a) && !a.endsWith('sigilo.test.mjs'));
  for (const a of lista) {
    const texto = readFileSync(resolve(RAIZ, a), 'utf8');
    if ((texto.match(/\b\d{7}\b/g) ?? []).some((n) => sigilosos.has(Number(n)))) comCodigo++;
    const normal = ` ${normalizarNome(texto)} `;
    if (nomes.some((n) => normal.includes(` ${n} `))) comNome++;
  }
  assert.equal(comCodigo + comNome, 0, `${comCodigo} arquivo(s) com código e ${comNome} com nome de município sigiloso, entre ${lista.length} conferidos`);
});
