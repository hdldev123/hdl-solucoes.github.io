// @ts-check
// Carrega o catálogo publicado (C1) no navegador.
import { URL_CATALOGO, validarCatalogo } from './contrato.js';

/**
 * @param {typeof fetch} [fetchFn]
 * @returns {Promise<import('./contrato.js').Catalogo>}
 */
export async function carregarCatalogo(fetchFn = fetch) {
  const resposta = await fetchFn(URL_CATALOGO, { cache: 'no-cache' });
  if (!resposta.ok) throw new Error(`catálogo respondeu ${resposta.status}`);
  const catalogo = await resposta.json();
  const v = validarCatalogo(catalogo, { modo: 'parcial' });
  // Rascunho pode ter ano incompleto; o jogo mostra o que houver.
  if (!v.ok && !catalogo?.rascunho) throw new Error(`catálogo inválido: ${v.erros[0]}`);
  return catalogo;
}
