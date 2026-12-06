// @ts-check
// Contas e constantes do Rumo Certo (docs/jogos/rumo-certo/PLANO.md, RC-03, RC-06 e RC-08). Funções puras, sem a tabela de
// municípios: o servidor importa este arquivo (via regras.js) e não pode carregar os 200 KB da tabela.
// Vai para o navegador: nunca importe aqui nada de api/, fila, semente ou chave. Usa só ES2020.

/** Os 2 primeiros dígitos do código do município: UF. */
export const UFS = Object.freeze({
  11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO',
  21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA',
  31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP',
  41: 'PR', 42: 'SC', 43: 'RS',
  50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF',
});

/** O 1º dígito do código: 1 a 5. */
export const REGIOES = Object.freeze({ 1: 'Norte', 2: 'Nordeste', 3: 'Sudeste', 4: 'Sul', 5: 'Centro-Oeste' });

/** As 27 capitais (código IBGE de 7 dígitos), em ordem de código. */
export const CAPITAIS = Object.freeze([
  1100205, 1200401, 1302603, 1400100, 1501402, 1600303, 1721000,
  2111300, 2211001, 2304400, 2408102, 2507507, 2611606, 2704302, 2800308, 2927408,
  3106200, 3205309, 3304557, 3550308,
  4106902, 4205407, 4314902,
  5002704, 5103403, 5208707, 5300108,
]);

/**
 * Códigos que fogem da regra do dígito verificador do IBGE (conferidos contra a API de Localidades em 2026-12-05).
 * O teste `geo.test.mjs` confere que são exatamente os da tabela gerada.
 */
export const EXCECOES_DV = Object.freeze([2201919, 2201988, 2202251, 2611533, 3117836, 3152131, 4305871, 5203939, 5203962]);

/** Menor e maior código de município. */
const CODIGO_MINIMO = 1100015;
const CODIGO_MAXIMO = 5300108;

/** Dígito verificador do IBGE para os 6 primeiros dígitos. @param {number} base6 */
export function digitoVerificador(base6) {
  const d = String(base6).padStart(6, '0');
  let soma = 0;
  for (let i = 0; i < 6; i++) {
    let p = Number(d[i]) * (i % 2 === 0 ? 1 : 2);
    if (p > 9) p -= 9;
    soma += p;
  }
  return (10 - (soma % 10)) % 10;
}

/**
 * O código tem cara de município? Inteiro dentro do intervalo dos códigos, UF existente e 7º dígito conferindo pela regra do IBGE
 * (ou entre as exceções conhecidas). Não diz que o município existe: isso é a tabela.
 * @param {unknown} codigo
 */
export function codigoPlausivel(codigo) {
  if (typeof codigo !== 'number' || !Number.isSafeInteger(codigo)) return false;
  if (codigo < CODIGO_MINIMO || codigo > CODIGO_MAXIMO) return false;
  if (!Object.prototype.hasOwnProperty.call(UFS, Math.floor(codigo / 100000))) return false;
  return EXCECOES_DV.includes(codigo) || digitoVerificador(Math.floor(codigo / 10)) === codigo % 10;
}

/** Sigla da UF do município, ou null. @param {number} codigo */
export function ufDoCodigo(codigo) {
  return /** @type {Record<number, string>} */ (UFS)[Math.floor(codigo / 100000)] ?? null;
}

/** Região do município (1 a 5). @param {number} codigo */
export const numeroDaRegiao = (codigo) => Math.floor(codigo / 1000000);

/** Nome da região do município, ou null. @param {number} codigo */
export function regiaoDoCodigo(codigo) {
  return /** @type {Record<number, string>} */ (REGIOES)[numeroDaRegiao(codigo)] ?? null;
}

const RAIO_TERRA_KM = 6371;
const RAD = Math.PI / 180;

/**
 * Distância em linha reta (haversine, raio 6.371 km), arredondada ao km. Coordenadas em graus.
 * @param {number} lat1 @param {number} lon1 @param {number} lat2 @param {number} lon2
 */
export function distanciaKm(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * RAD;
  const dLon = (lon2 - lon1) * RAD;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * RAIO_TERRA_KM * Math.asin(Math.min(1, Math.sqrt(a))));
}

/**
 * Rumo inicial do ponto 1 para o ponto 2, em graus de 0 (norte) a menos de 360, no sentido horário. Coordenadas em graus.
 * @param {number} lat1 @param {number} lon1 @param {number} lat2 @param {number} lon2
 */
export function rumo(lat1, lon1, lat2, lon2) {
  const dLon = (lon2 - lon1) * RAD;
  const y = Math.sin(dLon) * Math.cos(lat2 * RAD);
  const x = Math.cos(lat1 * RAD) * Math.sin(lat2 * RAD) - Math.sin(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.cos(dLon);
  const graus = Math.atan2(y, x) / RAD;
  return (graus + 360) % 360;
}

/** Os 8 setores de 45°, a partir do norte. */
export const SETORES = Object.freeze(['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO']);
export const SETORES_POR_EXTENSO = Object.freeze(['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste']);

/**
 * Índice do setor (0 = N, 1 = NE, … 7 = NO) de um rumo em graus. Cada setor vai de -22,5° a +22,5° em torno do seu centro;
 * o limite inferior pertence ao setor (22,5° já é NE).
 * @param {number} graus
 */
export function setorDoRumo(graus) {
  return Math.floor((((graus % 360) + 360) % 360 + 22.5) / 45) % 8;
}
