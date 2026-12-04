import { useState } from 'react';
import CapaGerada from './CapaGerada.jsx';

/** URL http(s) da foto da notícia (campo `imagem`, vindo da matéria-fonte), ou null. */
export function urlFoto(post) {
  const url = post?.imagem?.url;
  return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : null;
}

/**
 * Capa da notícia: a foto da matéria-fonte quando existe; sem foto, ou se ela não carregar,
 * a ilustração gerada (CapaGerada). Mesmas variantes: 'card' (lista/relacionadas) e 'hero'
 * (topo do artigo, com o crédito da foto).
 * A foto é carregada direto do veículo, sem enviar o Referer (alguns bloqueiam hotlink).
 */
export default function CapaPost({ post, variante = 'card', cheia = false }) {
  const [falhou, setFalhou] = useState(false);
  const url = urlFoto(post);
  const gerada = (
    <CapaGerada categoria={post.categoria} slug={post.slug} palavra={post.tags?.[0]} variante={variante} cheia={cheia} />
  );
  if (!url || falhou) return gerada;

  const hero = variante === 'hero';
  const foto = (
    <img
      className={`capa-gerada capa-gerada-${variante} capa-foto${cheia ? ' capa-gerada-cheia' : ''}`}
      src={url}
      alt={hero ? `Foto da notícia: ${post.titulo}` : ''}
      width={post.imagem?.largura || undefined}
      height={post.imagem?.altura || undefined}
      loading={hero ? 'eager' : 'lazy'}
      fetchpriority={hero ? 'high' : undefined}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFalhou(true)}
    />
  );
  if (!hero) return foto;

  const fonte = post.imagem?.fonte;
  return (
    <figure className="capa-hero">
      {foto}
      <figcaption>{fonte ? `Foto: ${fonte}` : 'Foto: reprodução'}</figcaption>
    </figure>
  );
}
