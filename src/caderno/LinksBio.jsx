import { useEffect, useId, useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, Search } from 'lucide-react';
import CadernoLayout from './CadernoLayout.jsx';
import { Campos, Mensagem, useFormulario } from './newsletter/Formulario.jsx';
import {
  INSTAGRAM_URL, URL_TODAS_BIO, capaInstagram, filtrarNoticias, linkComUtm, maisRecentes,
} from './linksBio.js';
import { IDS_ASSUNTOS, NIVEL_PADRAO } from './relevancia.js';
import { dataRelativa, definirMeta, rotuloCategoria, useIndice } from './dados.js';
import '../estilos/newsletter.css';
import '../estilos/links-bio.css';

const PADRAO = { nivel: NIVEL_PADRAO, assuntos: IDS_ASSUNTOS, mensal: true };

function NoticiaLink({ post }) {
  return (
    <li>
      <a className="lb-cartao" href={linkComUtm(post.slug)}>
        <img
          className="lb-capa"
          src={capaInstagram(post.slug)}
          width="108"
          height="135"
          loading="lazy"
          decoding="async"
          alt=""
        />
        <span className="lb-texto">
          <span className="lb-titulo">{post.titulo}</span>
          <span className="lb-meta">
            <span>{rotuloCategoria(post.categoria)}</span>
            <time dateTime={post.publicadoEm}>{dataRelativa(post.publicadoEm)}</time>
          </span>
        </span>
      </a>
    </li>
  );
}

function ResumoPorEmail() {
  const base = useId();
  const form = useFormulario('assinar', PADRAO);
  return (
    <aside className="nl nl-compacta lb-nl" aria-labelledby={`${base}-t`}>
      <div className="nl-texto">
        <h2 id={`${base}-t`}>Receba o resumo do dia por e-mail</h2>
        <p>No máximo um e-mail por dia, só com o que importa. Grátis, cancele quando quiser.</p>
      </div>
      <div className="nl-acao">
        {form.estado === 'sucesso' ? null : (
          <Campos acao="assinar" form={form} idCampo={`${base}-email`} idMsg={`${base}-msg`} rotuloBotao="Assinar" />
        )}
        <Mensagem id={`${base}-msg`} estado={form.estado} mensagem={form.mensagem} />
      </div>
    </aside>
  );
}

export default function LinksBio() {
  const { estado, indice, recarregar } = useIndice();
  const [busca, setBusca] = useState('');
  const idBusca = useId();

  useEffect(() => {
    definirMeta(
      'Notícias de tecnologia · Caderno HDL',
      'Notícias de tecnologia explicadas para o Brasil: as matérias completas dos posts do @hdlsolucoes no Instagram.',
    );
  }, []);

  const recentes = useMemo(() => maisRecentes(indice?.posts), [indice]);
  const filtradas = useMemo(() => filtrarNoticias(recentes, busca), [recentes, busca]);
  const termo = busca.trim();

  return (
    <CadernoLayout>
      <div className="lb">
        <header className="lb-cabecalho">
          <span className="eyebrow">Caderno HDL</span>
          <h1>Notícias de tecnologia do Caderno HDL</h1>
          <p>As notícias que você viu no Instagram, com a matéria completa.</p>
          <a className="lb-insta" href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
            @hdlsolucoes
            <ExternalLink size={14} aria-hidden="true" />
            <span className="sr-only"> (abre em nova aba)</span>
          </a>
        </header>

        {estado === 'carregando' ? (
          <div role="status" aria-label="Carregando notícias">
            <ul className="lb-lista">
              {[0, 1, 2, 3].map((i) => <li key={i} className="lb-esqueleto" />)}
            </ul>
          </div>
        ) : null}

        {estado === 'erro' ? (
          <div className="estado-vazio" role="alert">
            <h2>Não foi possível carregar as notícias.</h2>
            <p>Verifique sua conexão e tente novamente.</p>
            <button type="button" className="botao-caderno botao-caderno-primario" onClick={recarregar}>
              <RefreshCw size={16} aria-hidden="true" /> Tentar de novo
            </button>
          </div>
        ) : null}

        {estado === 'ok' && recentes.length === 0 ? (
          <div className="estado-vazio">
            <h2>Primeiras notícias a caminho</h2>
            <p>As primeiras notícias chegam na próxima rodada.</p>
          </div>
        ) : null}

        {estado === 'ok' && recentes.length > 0 ? (
          <section aria-label="Notícias recentes">
            <div className="lb-busca">
              <label htmlFor={idBusca}>Buscar notícia</label>
              <div className="lb-campo">
                <Search size={18} aria-hidden="true" />
                <input
                  id={idBusca}
                  type="search"
                  value={busca}
                  maxLength={80}
                  autoComplete="off"
                  onChange={(e) => setBusca(e.target.value)}
                />
              </div>
            </div>
            <p className="sr-only" role="status" aria-live="polite">
              {filtradas.length === 1 ? '1 notícia encontrada' : `${filtradas.length} notícias encontradas`}
            </p>
            {filtradas.length === 0 ? (
              <p className="lb-vazio">Nenhuma notícia encontrada para "{termo}".</p>
            ) : (
              <ul className="lb-lista">
                {filtradas.map((post) => <NoticiaLink key={post.slug} post={post} />)}
              </ul>
            )}
          </section>
        ) : null}

        <ResumoPorEmail />

        <p className="lb-todas">
          <a className="text-link" href={URL_TODAS_BIO}>Ver todas as notícias</a>
        </p>
      </div>
    </CadernoLayout>
  );
}
