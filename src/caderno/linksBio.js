const textoPlano = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const LIMITE_LINKS_BIO = 15;
export const INSTAGRAM_URL = 'https://www.instagram.com/hdlsolucoes/';
export const URL_TODAS_BIO = '/caderno/?utm_source=instagram&utm_medium=bio';

export function linkComUtm(slug) {
  return `/caderno/${slug}/?utm_source=instagram&utm_medium=bio&utm_campaign=caderno`;
}

export function capaInstagram(slug) {
  return `/api/caderno/ig/${encodeURIComponent(slug)}.1.jpg`;
}

export function maisRecentes(posts, limite = LIMITE_LINKS_BIO) {
  return [...(posts || [])]
    .sort((a, b) => (Date.parse(b.publicadoEm) || 0) - (Date.parse(a.publicadoEm) || 0))
    .slice(0, limite);
}

export function filtrarNoticias(posts, termo) {
  const t = textoPlano(termo).trim();
  if (!t) return posts;
  return posts.filter((p) => textoPlano(`${p.titulo} ${p.subtitulo || ''}`).includes(t));
}
