import { ArrowUpRight } from 'lucide-react';
import { urlSeguirInstagram } from './linkInstagram.js';
import '../../estilos/siga-instagram.css';

function IconeInstagram() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" />
    </svg>
  );
}

export default function SigaInstagram() {
  return (
    <aside className="siga-instagram" aria-labelledby="siga-instagram-titulo">
      <div className="siga-instagram-texto">
        <h2 id="siga-instagram-titulo">Siga o Caderno no Instagram</h2>
        <p>Notícias de tecnologia explicadas em carrosséis, todo dia, e Reels com a opinião da HDL.</p>
      </div>
      <a className="siga-instagram-botao" href={urlSeguirInstagram()} target="_blank" rel="noopener noreferrer">
        <IconeInstagram />
        Seguir @hdlsolucoes
        <ArrowUpRight size={16} aria-hidden="true" />
        <span className="sr-only"> (abre em nova aba)</span>
      </a>
    </aside>
  );
}
