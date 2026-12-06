// @ts-check
// Índice da tabela pública de municípios (docs/jogos/rumo-certo/PLANO.md, seção 6.1). Puro: o módulo gerado chega por parâmetro,
// para o servidor nunca importar a tabela. Só o cliente carrega `municipios.gerado.js` (import() em Jogo.tsx).
import { regiaoDoCodigo, ufDoCodigo } from './geo.js';
import { normalizarNome } from './busca.js';

/**
 * @typedef {{
 *   codigo: number, nome: string, uf: string, regiao: string, lat: number, lon: number, pop: number,
 *   litoral: boolean, estimada: boolean, normal: string
 * }} Municipio  `lat` e `lon` em graus
 * @typedef {{ porCodigo: Map<number, Municipio>, lista: Municipio[] }} Indice
 */

/** O rótulo do autocompletar: "Nome (UF)". @param {{ nome: string, uf: string }} m */
export const rotuloDoMunicipio = (m) => `${m.nome} (${m.uf})`;

/**
 * Monta o índice a partir das colunas da tabela. `lista` fica da maior população para a menor (empate pelo código).
 * @param {{ codigo: number[], nome: string[], lat: number[], lon: number[], pop: number[], litoral: number[], estimada?: number[] }} dados
 * @returns {Indice}
 */
export function montarIndice(dados) {
  const litoral = new Set(dados.litoral);
  const estimada = new Set(dados.estimada ?? []);
  /** @type {Map<number, Municipio>} */
  const porCodigo = new Map();
  let codigo = 0;
  for (let i = 0; i < dados.codigo.length; i++) {
    codigo += dados.codigo[i];
    porCodigo.set(codigo, {
      codigo,
      nome: dados.nome[i],
      uf: ufDoCodigo(codigo) ?? '',
      regiao: regiaoDoCodigo(codigo) ?? '',
      lat: dados.lat[i] / 1000,
      lon: dados.lon[i] / 1000,
      pop: dados.pop[i],
      litoral: litoral.has(codigo),
      estimada: estimada.has(codigo),
      normal: normalizarNome(dados.nome[i]),
    });
  }
  const lista = [...porCodigo.values()].sort((a, b) => b.pop - a.pop || a.codigo - b.codigo);
  return { porCodigo, lista };
}
