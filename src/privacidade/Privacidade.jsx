import { useEffect } from 'react';
import CadernoLayout from '../caderno/CadernoLayout.jsx';
import { definirMeta } from '../caderno/dados.js';
import { useConteudo } from '../cms/useConteudo.js';
import { ATUALIZADO_EM, CONTATO, INTRO, SECOES } from './textos.js';
import '../estilos/privacidade.css';

export default function Privacidade() {
  const { site } = useConteudo().conteudo;

  useEffect(() => {
    definirMeta('Aviso de privacidade | HDL Soluções', 'Quais dados o site da HDL Soluções usa, para quê e com quem são compartilhados.');
  }, []);

  return (
    <CadernoLayout>
      <article className="privacidade">
        <h1>Aviso de privacidade</h1>
        <p className="privacidade-data">Atualizado em {ATUALIZADO_EM}</p>
        <p>{INTRO}</p>
        {SECOES.map(({ titulo, texto, itens }) => (
          <section key={titulo}>
            <h2>{titulo}</h2>
            {texto ? <p>{texto}</p> : null}
            {itens ? (
              <dl>
                {itens.map(([nome, descricao]) => (
                  <div key={nome}>
                    <dt>{nome}</dt>
                    <dd>{descricao}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </section>
        ))}
        <section>
          <h2>Fale com a gente</h2>
          <p>{CONTATO} <a href={`mailto:${site.emailContato}`}>{site.emailContato}</a>.</p>
          <p>
            O aplicativo Rota Luz de Minas tem a própria{' '}
            <a href="/rotaluzdeminas/politica-privacidade/">política de privacidade</a>.
          </p>
        </section>
      </article>
    </CadernoLayout>
  );
}
