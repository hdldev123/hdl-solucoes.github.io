import { useState } from 'react';
import CapaGerada from './CapaGerada.jsx';
import { imagemReserva, creditoImagem } from '../../api/_lib/imagens-reserva.js';

/** URL http(s) da foto da notícia (campo `imagem`, vindo da matéria-fonte), ou null. */
export function urlFoto(post) {
  const url = post?.imagem?.url;
  return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : null;
}

/** "Foto: ..." (ou "Imagem: ..." para logos). */
export function legendaImagem(imagem) {
  const credito = creditoImagem(imagem);
  if (!credito) return 'Foto: reprodução';
  return `${imagem?.modo === 'logo' ? 'Imagem' : 'Foto'}: ${credito}`;
}

/**
 * Capa da notícia, em ordem: a imagem do post (foto da matéria-fonte ou imagem do assunto) →
 * a imagem de reserva da editoria (sem imagem, ou se a do post não carregar) → a ilustração
 * gerada, só se nem a reserva carregar. Variantes: 'card' (lista/relacionadas) e 'hero' (topo do
 * artigo, com crédito). Logos aparecem inteiros sobre fundo branco.
 * A imagem é carregada direto da origem, sem enviar o Referer (alguns bloqueiam hotlink).
 */
export default function CapaPost({ post, variante = 'card', cheia = false }) {
  // 0 = imagem do post, 1 = reserva da editoria, 2 = ilustração gerada.
  const [etapa, setEtapa] = useState(() => (urlFoto(post) ? 0 : 1));
  if (etapa >= 2) {
    return <CapaGerada categoria={post.categoria} slug={post.slug} palavra={post.tags?.[0]} variante={variante} cheia={cheia} />;
  }

  const imagem = etapa === 0 ? post.imagem : imagemReserva(post.categoria);
  const hero = variante === 'hero';
  const classes = [
    'capa-gerada',
    `capa-gerada-${variante}`,
    'capa-foto',
    imagem.modo === 'logo' ? 'capa-foto-logo' : '',
    imagem.modo === 'inteira' ? 'capa-foto-inteira' : '',
    cheia ? 'capa-gerada-cheia' : '',
  ].filter(Boolean).join(' ');
  const foto = (
    <img
      key={imagem.url}
      className={classes}
      src={imagem.url}
      alt={hero ? `Imagem da notícia: ${post.titulo}` : ''}
      width={imagem.largura || undefined}
      height={imagem.altura || undefined}
      loading={hero ? 'eager' : 'lazy'}
      fetchpriority={hero ? 'high' : undefined}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setEtapa((e) => e + 1)}
    />
  );
  if (!hero) return foto;

  return (
    <figure className="capa-hero">
      {foto}
      <figcaption>{legendaImagem(imagem)}</figcaption>
    </figure>
  );
}
