// Fila de leitura da notícia. Módulo puro: usado no site (player) e na API de voz,
// que precisam concordar sobre o texto de cada trecho.

/**
 * Monta a fila de leitura. Cada item: { texto, id } em que id é o id do elemento
 * do DOM a destacar (ou null).
 */
export function montarFila(post) {
  const fila = [];
  fila.push({ texto: post.titulo, id: 'artigo-titulo' });
  if (post.subtitulo) fila.push({ texto: post.subtitulo, id: 'artigo-subtitulo' });
  if (post.pontosChave?.length) {
    fila.push({ texto: 'Pontos-chave.', id: 'artigo-pontos' });
    post.pontosChave.forEach((p, i) => fila.push({ texto: p, id: `ponto-${i}` }));
  }
  (post.secoes || []).forEach((secao, si) => {
    if (secao.titulo) fila.push({ texto: secao.titulo, id: `secao-${si}-titulo` });
    (secao.paragrafos || []).forEach((p, pi) => fila.push({ texto: p, id: `par-${si}-${pi}` }));
  });
  if (post.porQueImporta) {
    fila.push({ texto: 'Por que importa.', id: 'artigo-importa' });
    fila.push({ texto: post.porQueImporta, id: 'artigo-importa-texto' });
  }
  const nomes = [...new Set((post.fontes || []).map((f) => f.nome).filter(Boolean))];
  if (nomes.length) fila.push({ texto: `Fontes: ${nomes.join(', ')}.`, id: 'artigo-fontes' });
  return fila.filter((item) => item.texto && item.texto.trim());
}

/** FNV-1a de 32 bits em 8 dígitos hexadecimais (muda quando o texto muda). */
export function hashTexto(texto) {
  let h = 0x811c9dc5;
  const s = String(texto ?? '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** URL do áudio de um trecho; o hash torna a resposta imutável para cache. */
export function urlAudio(slug, indice, texto) {
  return `/api/caderno/voz?slug=${encodeURIComponent(slug)}&i=${indice}&h=${hashTexto(texto)}`;
}
