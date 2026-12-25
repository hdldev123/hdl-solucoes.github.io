// Área de jogos do site (/jogos/*), carregada sob demanda pelo App.jsx (PLANO C7).
import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import logoClaro from '../assets/logo-hdl-claro.webp';
import logoEscuro from '../assets/logo-hdl-escuro.webp';
import SeletorTema from '../SeletorTema.jsx';
import { useTema } from '../tema.js';
import { ROTAS } from './disco-de-ouro/contrato.js';
import { TEXTOS } from './disco-de-ouro/textos.js';
import { ROTAS as ROTAS_PA } from './primeiro-acorde/contrato.js';
import { TEXTOS as TEXTOS_PA } from './primeiro-acorde/textos.js';
import { Carregando, CreditosJogo } from './disco-de-ouro/ui';
import { CreditosPrimeiroAcorde } from './primeiro-acorde/ui';
import Hub from './Hub';
import { JOGOS_PRONTOS } from './registro.js';
import { COMPONENTES_DIARIOS } from './componentes';
import './jogos.css';

const DiscoDeOuro = lazy(() => import('./disco-de-ouro/DiscoDeOuro'));
const MataMata = lazy(() => import('./disco-de-ouro/mata-mata/MataMata'));
const PrimeiroAcorde = lazy(() => import('./primeiro-acorde/PrimeiroAcorde'));

/** Jogos diários prontos, por rota (docs/jogos/diario/PLANO.md, seção 4.9). */
const DIARIOS_PRONTOS = JOGOS_PRONTOS.filter((jogo) => jogo.diario);

function normalizar(pathname: string) {
  return pathname.endsWith('/') ? pathname : `${pathname}/`;
}

function Layout({ children, creditos }: { children: ReactNode; creditos: ReactNode }) {
  const tema = useTema();
  return (
    <div className="site-shell jogos-shell">
      <a className="skip-link" href="#conteudo">Ir para o conteúdo</a>
      <header className="site-header jogos-header">
        <a className="brand" href="/" aria-label="HDL Soluções, página inicial">
          <img className="brand-logo brand-logo-light" src={logoClaro} alt="HDL Soluções" width="600" height="358" />
          <img className="brand-logo brand-logo-dark" src={logoEscuro} alt="HDL Soluções" width="600" height="358" />
        </a>
        <nav className="site-nav" aria-label="Navegação dos jogos">
          <a href={ROTAS.hub}>{TEXTOS.geral.jogos}</a>
          <a href="/">{TEXTOS.geral.voltarAoSite}</a>
        </nav>
        <div className="header-actions">
          <a className="jogos-voltar" href="/">
            <ArrowLeft size={16} aria-hidden="true" />
            <span>{TEXTOS.geral.voltarAoSite}</span>
          </a>
          <SeletorTema {...tema} />
        </div>
      </header>
      <main id="conteudo" className="jogos-main" tabIndex={-1}>
        {children}
      </main>
      <footer className="jogos-rodape">
        {creditos}
        <span>© {new Date().getFullYear()} HDL Soluções{' · '}<a className="link-privacidade" href="/privacidade/">Privacidade</a></span>
      </footer>
    </div>
  );
}

export default function Jogos() {
  const caminho = normalizar(window.location.pathname);

  useEffect(() => {
    const titulos: Record<string, string> = {
      [ROTAS.hub]: `${TEXTOS.hub.titulo} | HDL Soluções`,
      [ROTAS.jogo]: `${TEXTOS.jogo.nome} | ${TEXTOS.hub.titulo}`,
      [ROTAS.mataMata]: `${TEXTOS.mataMata.titulo} · ${TEXTOS.jogo.nome}`,
      [ROTAS_PA.jogo]: `${TEXTOS_PA.jogo.nome} | ${TEXTOS.hub.titulo}`,
      ...Object.fromEntries(DIARIOS_PRONTOS.map((jogo) => [jogo.rota, `${jogo.titulo} | ${TEXTOS.hub.titulo}`])),
    };
    document.title = titulos[caminho] ?? `${TEXTOS.hub.titulo} | HDL Soluções`;
  }, [caminho]);

  const diario = DIARIOS_PRONTOS.find((jogo) => jogo.rota === caminho);
  let conteudo: ReactNode;
  if (caminho === ROTAS.hub) conteudo = <Hub />;
  else if (caminho === ROTAS.jogo) conteudo = <DiscoDeOuro />;
  else if (caminho === ROTAS.mataMata) conteudo = <MataMata />;
  else if (caminho === ROTAS_PA.jogo) conteudo = <PrimeiroAcorde />;
  else if (diario && COMPONENTES_DIARIOS[diario.slug]) {
    const JogoDiario = COMPONENTES_DIARIOS[diario.slug];
    conteudo = <JogoDiario />;
  } else {
    conteudo = (
      <section className="jogos-nao-encontrado">
        <h1>{TEXTOS.geral.naoEncontrado}</h1>
        <a className="text-link" href={ROTAS.hub}>{TEXTOS.geral.verJogos}</a>
      </section>
    );
  }

  return (
    <Layout creditos={caminho.startsWith(ROTAS.jogo) ? <CreditosJogo /> : caminho === ROTAS_PA.jogo ? <CreditosPrimeiroAcorde /> : null}>
      <Suspense fallback={<Carregando tela />}>{conteudo}</Suspense>
    </Layout>
  );
}
