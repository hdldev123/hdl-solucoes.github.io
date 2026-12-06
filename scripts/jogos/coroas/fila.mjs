// Script de Coroas (docs/jogos/coroas/PLANO.md, CR-17). Coroas não tem fila: o tabuleiro sai da semente do dia.
// Por isso este gancho não gera arquivo; ele mede e confere o gerador, sem nunca mostrar um tabuleiro.
// Uso (npm run jogos:fila -- coroas <opção>):
//   --medir       gera 365 dias com a semente de ensaio (pública) e mostra só tempos e contagens
//   --verificar   gera os próximos 30 dias com a semente REAL (JOGOS_CHAVE_FILAS) e mostra só "30 tabuleiros ok" e o
//                 maior tempo. Sai com código 1 se a chave faltar ou algum tabuleiro falhar na conferência
// A saída do terminal nunca traz tabuleiro, solução, semente nem chave (D-28).
import DEFINICAO from '../../../api/_lib/jogos/coroas/jogo.js';
import { conferirTabuleiro } from '../../../api/_lib/jogos/coroas/conferir.js';
import { chaveDasFilas } from '../../../api/_lib/jogos/diario/chaves.js';
import { chaveValida } from '../../../api/_lib/jogos/diario/cifra.js';
import { conteudoDoDia } from '../../../api/_lib/jogos/diario/conteudo.js';
import { diaDeBrasilia, somarDias } from '../../../src/jogos/diario/dia.js';

export const SLUG = 'coroas';
export const DIAS_DA_MEDICAO = 365;
export const DIAS_DA_VERIFICACAO = 30;
/** Meta de tempo da geração (PLANO, seção 5.4). */
export const META_P99_MS = 500;
export const META_MAXIMO_MS = 1500;

/** @param {number[]} xs @param {number} p */
const quantil = (xs, p) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];
/** @param {number} ms */
const ms1 = (ms) => (ms >= 100 ? ms.toFixed(0) : ms.toFixed(1));

/**
 * Gera o dia pelo mesmo caminho do servidor (versão do dia, semente, gerador) e confere o tabuleiro.
 * @param {{ dia: string, env: Record<string, string | undefined>, estreia: string | null, agora: number }} p
 * @returns {{ ok: boolean, ms: number, n: number, problemas: string[], umaCasa: number }}
 */
function gerarEConferir({ dia, env, estreia, agora }) {
  const t0 = performance.now();
  const r = conteudoDoDia({ def: DEFINICAO, dia, env, estreia, agora });
  const ms = performance.now() - t0;
  if (r.status !== 'ativo') return { ok: false, ms, n: 0, problemas: [`geração indisponível (${r.status === 'sem_desafio' ? r.motivo : r.status})`], umaCasa: 0 };
  const c = conferirTabuleiro(r.desafio);
  return { ok: c.ok, ms, n: r.desafio.n, problemas: c.problemas, umaCasa: c.regioesDeUmaCasa };
}

/** @param {(m: string) => void} log @param {number} agora */
function medir(log, agora) {
  const env = { VERCEL_ENV: 'development' };
  const inicio = diaDeBrasilia(agora);
  /** @type {Map<number, { tempos: number[], umaCasa: number[] }>} */
  const porTamanho = new Map();
  let falhas = 0;
  for (let k = 0; k < DIAS_DA_MEDICAO; k++) {
    const r = gerarEConferir({ dia: somarDias(inicio, k), env, estreia: null, agora });
    if (!r.ok) falhas++;
    const g = porTamanho.get(r.n) ?? { tempos: [], umaCasa: [] };
    g.tempos.push(r.ms);
    g.umaCasa.push(r.umaCasa);
    porTamanho.set(r.n, g);
  }
  log(`Coroas: medição de ${DIAS_DA_MEDICAO} dias com a semente de ensaio (nenhum tabuleiro é mostrado).`);
  let dentroDaMeta = true;
  for (const [n, { tempos, umaCasa }] of [...porTamanho].sort((a, b) => a[0] - b[0])) {
    const p99 = quantil(tempos, 0.99);
    const maximo = Math.max(...tempos);
    if (p99 > META_P99_MS || maximo > META_MAXIMO_MS) dentroDaMeta = false;
    log(
      `${n}×${n}  ${String(tempos.length).padStart(3)} dias  mediana ${ms1(quantil(tempos, 0.5))} ms · p95 ${ms1(quantil(tempos, 0.95))} · p99 ${ms1(p99)} · máx ${ms1(maximo)}`
      + `  ·  regiões de 1 casa: ${umaCasa.filter((x) => x === 0).length} dias com 0, ${umaCasa.filter((x) => x === 1).length} com 1`,
    );
  }
  log(`Conferência (busca, dedução, regiões ligadas): ${DIAS_DA_MEDICAO - falhas} de ${DIAS_DA_MEDICAO} ok.`);
  log(`Meta de tempo (p99 até ${META_P99_MS} ms e máximo até ${META_MAXIMO_MS} ms): ${dentroDaMeta ? 'dentro' : 'FORA'}.`);
  return falhas === 0 && dentroDaMeta ? 0 : 1;
}

/** @param {(m: string) => void} log @param {Record<string, string | undefined>} env @param {number} agora */
function verificar(log, env, agora) {
  const chave = chaveDasFilas(env);
  if (!chave || !chaveValida(chave)) {
    log('✖ JOGOS_CHAVE_FILAS ausente ou inválida. Gere uma com "npm run jogos:fila -- --gerar-chave" (ela vai para o .env.local, sem aparecer aqui).');
    return 1;
  }
  const inicio = diaDeBrasilia(agora);
  // `estreia` = hoje faz o servidor tratar os dias como reais; fora da Vercel o ambiente vale produção, que só gera com a chave.
  const ambiente = { ...env, VERCEL_ENV: 'production' };
  let maior = 0;
  /** @type {number[]} */
  const ruins = [];
  for (let k = 0; k < DIAS_DA_VERIFICACAO; k++) {
    const r = gerarEConferir({ dia: somarDias(inicio, k), env: ambiente, estreia: inicio, agora });
    maior = Math.max(maior, r.ms);
    if (!r.ok) ruins.push(k + 1);
  }
  if (ruins.length > 0) {
    log(`✖ ${ruins.length} de ${DIAS_DA_VERIFICACAO} tabuleiros reais com problema (dias ${ruins.join(', ')} a partir de hoje).`);
    return 1;
  }
  log(`${DIAS_DA_VERIFICACAO} tabuleiros ok (próximos ${DIAS_DA_VERIFICACAO} dias, semente real). Maior tempo de geração: ${ms1(maior)} ms.`);
  return 0;
}

/**
 * @param {string[]} argv
 * @param {{ log?: (m: string) => void, env?: Record<string, string | undefined>, agora?: Date | number }} [deps]
 * @returns {Promise<number>} código de saída
 */
export async function executar(argv, deps = {}) {
  const log = deps.log ?? ((m) => console.log(m));
  const env = deps.env ?? process.env;
  const agora = deps.agora instanceof Date ? deps.agora.getTime() : (deps.agora ?? Date.now());
  const opcoes = new Set(argv);
  const desconhecidas = argv.filter((a) => a !== '--medir' && a !== '--verificar');
  if (desconhecidas.length > 0 || opcoes.size === 0 || opcoes.size > 1 || argv.length !== opcoes.size) {
    log('Uso: npm run jogos:fila -- coroas --medir | --verificar');
    log('Coroas não tem fila nem CSV: o tabuleiro sai da semente do dia. --medir usa a semente de ensaio; --verificar usa a chave real.');
    return 1;
  }
  return opcoes.has('--medir') ? medir(log, agora) : verificar(log, env, agora);
}
