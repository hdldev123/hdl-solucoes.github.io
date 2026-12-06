// @ts-check
// Forma da fila do Quanto Custava? (docs/jogos/quanto-custava/PLANO.md, seção 5). Confere só a forma do dia.
// As mensagens citam o número do dia e o campo, nunca o conteúdo. Roda no servidor e no script da fila.

export const DIAS_MINIMOS_FINAL = 30;
export const PRECO_MINIMO = 20;
export const PRECO_MAXIMO = 900000000;
export const CORRIGIDO_MAXIMO = 100000000000;

/** Texto para comparar: minúsculas, sem acento, só letras e números separados por 1 espaço. @param {string} texto */
export function normalizar(texto) {
  return String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** @param {unknown} v @param {number} min @param {number} max */
const texto = (v, min, max) => typeof v === 'string' && v.trim() === v && v.length >= min && v.length <= max;

/**
 * `https://`, até 300 caracteres, que o `new URL` aceita, sem usuário nem senha (QC-07).
 * @param {unknown} v
 */
export function urlValida(v) {
  if (typeof v !== 'string' || v.length > 300 || !v.startsWith('https://')) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && u.username === '' && u.password === '' && u.hostname !== '';
  } catch {
    return false;
  }
}

/** "AAAA-MM" válido. @param {unknown} v */
export const refCorrecaoValida = (v) => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

/**
 * @param {unknown} fila
 * @param {{ modo: 'final' | 'parcial' }} opcoes
 * @returns {{ ok: boolean, erros: string[] }}
 */
export function validarFila(fila, { modo }) {
  /** @type {string[]} */
  const erros = [];
  const dias = fila && typeof fila === 'object' ? /** @type {any} */ (fila).dias : null;
  if (!Array.isArray(dias)) return { ok: false, erros: ['fila sem lista de dias'] };
  if (modo === 'final' && dias.length < DIAS_MINIMOS_FINAL) erros.push(`modo final: a fila tem ${dias.length} dias e precisa de pelo menos ${DIAS_MINIMOS_FINAL}`);
  dias.forEach((/** @type {any} */ d, /** @type {number} */ i) => {
    const erro = (/** @type {string} */ m) => erros.push(`dia ${i + 1}: ${m}`);
    if (typeof d !== 'object' || d === null || Array.isArray(d)) return erro('deve ser um objeto');
    if (!texto(d.enunciado, 10, 200)) erro('enunciado deve ter de 10 a 200 caracteres, sem espaço nas pontas');
    if (!Number.isSafeInteger(d.preco) || d.preco < PRECO_MINIMO || d.preco > PRECO_MAXIMO) erro(`preco deve ser inteiro de ${PRECO_MINIMO} a ${PRECO_MAXIMO} centavos`);
    if (!texto(d.explicacao, 1, 500)) erro('explicacao deve ter de 1 a 500 caracteres');
    if (!texto(d.fonte, 1, 160)) erro('fonte deve ter de 1 a 160 caracteres');
    if (!urlValida(d.url)) erro('url deve começar com https://, ter até 300 caracteres, sem usuário nem senha');
    if (!Number.isSafeInteger(d.corrigidoCentavos) || d.corrigidoCentavos < 1 || d.corrigidoCentavos > CORRIGIDO_MAXIMO) erro(`corrigidoCentavos deve ser inteiro de 1 a ${CORRIGIDO_MAXIMO}`);
    if (!refCorrecaoValida(d.refCorrecao)) erro('refCorrecao deve ser AAAA-MM');
  });
  return { ok: erros.length === 0, erros };
}

/**
 * O que vai ao aparelho: só os campos permitidos (QC-01), sem nada além do dia.
 * @param {any} d
 */
export function paraOAparelho(d) {
  return {
    enunciado: d.enunciado, preco: d.preco, explicacao: d.explicacao, fonte: d.fonte, url: d.url,
    corrigidoCentavos: d.corrigidoCentavos, refCorrecao: d.refCorrecao,
  };
}
