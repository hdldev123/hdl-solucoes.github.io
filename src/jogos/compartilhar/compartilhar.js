// @ts-check
// Compartilhar a imagem 9:16 pelo menu do aparelho (Web Share com arquivo). Sem DOM: testável no Node.

/**
 * @typedef {{
 *   canShare?: (dados: { files?: File[], text?: string, title?: string }) => boolean,
 *   share?: (dados: { files?: File[], text?: string, title?: string }) => Promise<void>,
 *   clipboard?: { writeText: (t: string) => Promise<void> },
 * }} NavegadorCompartilhar
 */

/** @returns {NavegadorCompartilhar} */
function navegadorPadrao() {
  return typeof navigator !== 'undefined' ? /** @type {NavegadorCompartilhar} */ (/** @type {unknown} */ (navigator)) : {};
}

/** @param {Blob} blob @param {string} nome */
export function arquivoPng(blob, nome) {
  return new File([blob], nome, { type: 'image/png' });
}

/** O aparelho sabe compartilhar este arquivo? @param {File | null} arquivo @param {NavegadorCompartilhar} [nav] */
export function podeCompartilharArquivo(arquivo, nav = navegadorPadrao()) {
  if (!arquivo || typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false;
  try {
    return nav.canShare({ files: [arquivo] });
  } catch {
    return false;
  }
}

/** @param {unknown} erro */
function cancelado(erro) {
  return Boolean(erro && typeof erro === 'object' && /** @type {{ name?: string }} */ (erro).name === 'AbortError');
}

/**
 * Envia a imagem com a legenda (o WhatsApp e o Facebook usam o texto; o Instagram ignora).
 * Alguns destinos recusam arquivo + texto juntos: nesse caso tenta só o arquivo.
 * @param {{ arquivo: File, texto?: string, titulo?: string }} dados
 * @param {NavegadorCompartilhar} [nav]
 * @returns {Promise<'compartilhado' | 'cancelado' | 'falhou'>}
 */
export async function compartilharImagem({ arquivo, texto, titulo }, nav = navegadorPadrao()) {
  if (!podeCompartilharArquivo(arquivo, nav) || !nav.share) return 'falhou';
  /** @type {{ files: File[], text?: string, title?: string }[]} */
  const tentativas = [];
  if (texto) tentativas.push({ files: [arquivo], text: texto, ...(titulo ? { title: titulo } : {}) });
  tentativas.push({ files: [arquivo] });
  for (const dados of tentativas) {
    try {
      await nav.share(dados);
      return 'compartilhado';
    } catch (erro) {
      if (cancelado(erro)) return 'cancelado';
    }
  }
  return 'falhou';
}

/**
 * @param {string} texto @param {NavegadorCompartilhar} [nav]
 * @returns {Promise<'copiado' | 'falhou'>}
 */
export async function copiarTexto(texto, nav = navegadorPadrao()) {
  try {
    if (!nav.clipboard) return 'falhou';
    await nav.clipboard.writeText(texto);
    return 'copiado';
  } catch {
    return 'falhou';
  }
}
