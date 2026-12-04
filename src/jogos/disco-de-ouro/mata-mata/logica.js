// @ts-check
// Mata-mata (C5): o estado é só { id, order, choices }; o chaveamento inteiro é refeito a partir dele.
// Desfazer = tirar o último item de choices. Rodada com número ímpar: o último da ordem passa direto (bye)
// e entra no início da rodada seguinte, para não receber outro bye logo depois.
import { JOGO, MIN_PARTICIPANTES, RE_UUID } from '../contrato.js';
import { embaralharCom } from '../embaralhar.js';

/**
 * @typedef {import('../contrato.js').Participante} Participante
 * @typedef {import('../contrato.js').EstadoMataMata} EstadoMataMata
 * @typedef {{ a: Participante, b: Participante, vencedor: Participante | null }} Confronto
 * @typedef {{ numero: number, confrontos: Confronto[], bye: Participante | null }} Rodada
 */

function uuid() {
  return globalThis.crypto.randomUUID();
}

/**
 * @param {Record<string, string>} escolhas { ano: id }
 * @param {{ aleatorio?: () => number, gerarId?: () => string }} [opcoes]
 * @returns {EstadoMataMata}
 */
export function criarMataMata(escolhas, { aleatorio = Math.random, gerarId = uuid } = {}) {
  const participantes = Object.entries(escolhas)
    .map(([ano, id]) => ({ key: `${ano}:${id}`, id, ano: Number(ano) }))
    .sort((x, y) => x.ano - y.ano);
  if (participantes.length < MIN_PARTICIPANTES) {
    throw new Error(`O mata-mata precisa de pelo menos ${MIN_PARTICIPANTES} escolhas.`);
  }
  return { versao: 1, id: gerarId(), jogo: JOGO, order: embaralharCom(participantes, aleatorio), choices: [] };
}

/**
 * Refaz o chaveamento até o confronto atual (o primeiro sem escolha).
 * @param {EstadoMataMata} estado
 */
export function montarChave(estado) {
  /** @type {Rodada[]} */
  const rodadas = [];
  let vivos = [...estado.order];
  let i = 0;
  /** @type {[Participante, Participante] | null} */
  let confrontoAtual = null;
  let rodadaAtual = 0;

  while (vivos.length > 1) {
    const bye = vivos.length % 2 === 1 ? vivos[vivos.length - 1] : null;
    const pares = bye ? vivos.slice(0, -1) : vivos;
    /** @type {Confronto[]} */
    const confrontos = [];
    /** @type {Participante[]} */
    const proximos = [];
    for (let k = 0; k < pares.length; k += 2) {
      const a = pares[k];
      const b = pares[k + 1];
      const escolha = estado.choices[i++];
      if (escolha === undefined) {
        if (!confrontoAtual) {
          confrontoAtual = [a, b];
          rodadaAtual = rodadas.length + 1;
        }
        confrontos.push({ a, b, vencedor: null });
        continue;
      }
      const vencedor = escolha === a.key ? a : escolha === b.key ? b : null;
      if (!vencedor) throw new Error(`Escolha "${escolha}" não pertence ao confronto ${a.key} × ${b.key}.`);
      confrontos.push({ a, b, vencedor });
      proximos.push(vencedor);
    }
    if (bye) proximos.unshift(bye);
    rodadas.push({ numero: rodadas.length + 1, confrontos, bye });
    if (confrontoAtual) break;
    vivos = proximos;
  }
  if (!confrontoAtual && estado.choices.length > estado.order.length - 1) {
    throw new Error('Há mais escolhas do que confrontos.');
  }

  return {
    rodadas,
    confrontoAtual,
    rodadaAtual: confrontoAtual ? rodadaAtual : rodadas.length,
    restantes: estado.order.length - estado.choices.length,
    feitos: estado.choices.length,
    totalConfrontos: estado.order.length - 1,
    totalRodadas: totalDeRodadas(estado.order.length),
    campea: confrontoAtual ? null : vivos.length === 1 ? vivos[0] : null,
  };
}

/** Rodadas de um mata-mata com n participantes (com byes). @param {number} n */
export function totalDeRodadas(n) {
  let r = 0;
  for (let vivos = n; vivos > 1; vivos = Math.ceil(vivos / 2)) r++;
  return r;
}

/** @param {EstadoMataMata} estado @param {string} key */
export function escolher(estado, key) {
  const { confrontoAtual } = montarChave(estado);
  if (!confrontoAtual) throw new Error('O mata-mata já terminou.');
  if (!confrontoAtual.some((p) => p.key === key)) throw new Error('Essa música não está no confronto atual.');
  return { ...estado, choices: [...estado.choices, key] };
}

/** @param {EstadoMataMata} estado */
export function desfazer(estado) {
  return estado.choices.length ? { ...estado, choices: estado.choices.slice(0, -1) } : estado;
}

/**
 * Confere um estado lido do aparelho; devolve null se estiver quebrado.
 * @param {unknown} bruto @returns {EstadoMataMata | null}
 */
export function validarEstado(bruto) {
  if (!bruto || typeof bruto !== 'object') return null;
  const e = /** @type {any} */ (bruto);
  if (e.versao !== 1 || e.jogo !== JOGO || typeof e.id !== 'string' || !RE_UUID.test(e.id)) return null;
  if (!Array.isArray(e.order) || !Array.isArray(e.choices) || e.order.length < MIN_PARTICIPANTES) return null;
  const keys = new Set();
  for (const p of e.order) {
    if (!p || typeof p.id !== 'string' || !Number.isInteger(p.ano) || p.key !== `${p.ano}:${p.id}` || keys.has(p.key)) return null;
    keys.add(p.key);
  }
  if (!e.choices.every((/** @type {unknown} */ c) => typeof c === 'string' && keys.has(c))) return null;
  try {
    montarChave(e);
  } catch {
    return null;
  }
  return { versao: 1, id: e.id, jogo: e.jogo, order: e.order, choices: e.choices };
}
