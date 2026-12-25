import { Fragment, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Briefcase,
  CheckCircle,
  Cloud,
  Code2,
  Cpu,
  Database,
  GraduationCap,
  Globe,
  Heart,
  Layers,
  Leaf,
  Mail,
  Map,
  Menu,
  Rocket,
  Shield,
  ShoppingCart,
  Smartphone,
  Stethoscope,
  Truck,
  Users,
  Utensils,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import logoClaro from './assets/logo-hdl-claro.webp';
import logoEscuro from './assets/logo-hdl-escuro.webp';
import financeArtwork from './assets/minha-gestao-financeira.webp';
import routesArtwork from './assets/recurso-grafico-rotas.webp';
import SeletorTema from './SeletorTema.jsx';
import { useTema } from './tema.js';
import { dataRelativa, rotuloCategoria, urlDoPost, slugDaUrl, useIndice } from './caderno/dados.js';
import { useConteudo } from './cms/useConteudo.js';
import { resolverTokens } from './cms/tokens.js';
import { avisar } from './monitoramento/navegador.js';
import './estilos/global.css';
import './estilos/cms-site.css';

const Newsletter = lazy(() => import('./caderno/Newsletter.jsx'));
const LinksBio = lazy(() => import('./caderno/LinksBio.jsx'));
const CadernoLista = lazy(() => import('./caderno/CadernoLista.jsx'));
const CadernoArtigo = lazy(() => import('./caderno/CadernoArtigo.jsx'));
const Painel = lazy(() => import('./admin/Painel.jsx'));
const Jogos = lazy(() => import('./jogos/Jogos.tsx'));
const Privacidade = lazy(() => import('./privacidade/Privacidade.jsx'));

// Nome (ICONES do esquema do CMS) -> componente do lucide-react.
const ICONES_LUCIDE = {
  Smartphone, Wind, Map, Utensils, Code2, Briefcase, BookOpen, Mail, Globe, Shield, Database,
  Cpu, Rocket, Users, Layers, Zap, Heart, Cloud, BarChart3, ShoppingCart, Truck, Stethoscope,
  GraduationCap, Leaf,
};

const supportRoutePages = {
  '/rotaluzdeminas/reset-password/': {
    src: '/rotaluzdeminas/reset-password/index.html',
    title: 'Resetar senha - Rota Luz de Minas',
  },
  '/rotaluzdeminas/exclusao-conta/': {
    src: '/rotaluzdeminas/exclusao-conta/index.html',
    title: 'Exclusão de conta - Rota Luz de Minas',
  },
  '/rotaluzdeminas/politica-privacidade/': {
    src: '/rotaluzdeminas/politica-privacidade/index.html',
    title: 'Política de privacidade - Rota Luz de Minas',
  },
};

function normalizePathname(pathname) {
  if (!pathname || pathname === '/') {
    return '/';
  }

  if (pathname === '/admin') {
    return '/admin/';
  }

  return pathname.endsWith('/') ? pathname : `${pathname}/`;
}

function SupportRouteFrame({ src, title }) {
  const frameSrc = `${src}${window.location.search}${window.location.hash}`;

  return (
    <main className="support-route-shell">
      <iframe className="support-route-frame" title={title} src={frameSrc} />
    </main>
  );
}

function ProjectVisual({ type, imagem }) {
  if (type === 'imagem') {
    // Sem imagem definida, cai num mockup neutro (sem quebrar o layout do cartão).
    return imagem ? (
      <div className="mockup mockup-imagem">
        <img src={imagem} alt="" loading="lazy" />
      </div>
    ) : (
      <div className="mockup mockup-imagem mockup-imagem-vazio" aria-hidden="true" />
    );
  }

  if (type === 'mobile') {
    return (
      <div className="mockup mockup-mobile" aria-hidden="true">
        <img className="finance-artwork" src={financeArtwork} alt="" />
        <span className="artwork-label">Web + mobile</span>
      </div>
    );
  }

  if (type === 'breathe') {
    return (
      <div className="mockup mockup-breathe" aria-hidden="true">
        <div className="breath-orbit breath-orbit-outer" />
        <div className="breath-orbit breath-orbit-inner" />
        <div className="breath-core">
          <Wind size={26} strokeWidth={1.5} />
          <span>respire</span>
        </div>
        <span className="breath-time">02:00</span>
      </div>
    );
  }

  if (type === 'routes') {
    return (
      <div className="mockup mockup-routes" aria-hidden="true">
        <img className="routes-artwork" src={routesArtwork} alt="" />
      </div>
    );
  }

  return (
    <div className="mockup mockup-food" aria-hidden="true">
      <div className="food-header">
        <span>perto de você</span>
        <strong>Escolha seu rangô.</strong>
      </div>
      <div className="food-list">
        <div><i className="food-picture food-picture-one" /><span>Almoço<br /><small>25 min</small></span></div>
        <div><i className="food-picture food-picture-two" /><span>Lanches<br /><small>18 min</small></span></div>
      </div>
    </div>
  );
}

function BrevoContactForm({ isReady, titulo, texto }) {
  const formRef = useRef(null);
  const recaptchaRef = useRef(null);
  const widgetIdRef = useRef(null);
  const enviandoRef = useRef(false);
  const [submitState, setSubmitState] = useState('idle');
  const [feedbackMessage, setFeedbackMessage] = useState('');

  const submitToBrevo = async (token) => {
    enviandoRef.current = false;
    if (!formRef.current) {
      setSubmitState('error');
      setFeedbackMessage('Nao foi possivel preparar o envio do formulario.');
      return;
    }

    // O que a equipe lê no Sentry se o envio falhar; muda conforme a etapa.
    let falha = { motivo: 'o navegador não conseguiu falar com o Brevo', nivel: 'warning' };
    try {
      const formData = new FormData(formRef.current);
      formData.set('g-recaptcha-response', token);

      const response = await fetch(`${formRef.current.action}?isAjax=1`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        },
        body: new URLSearchParams(Array.from(formData.entries())),
      });

      falha = { motivo: `o Brevo respondeu em formato inesperado (HTTP ${response.status})`, nivel: 'error' };
      const responseText = await response.text();
      const result = responseText ? JSON.parse(responseText) : {};

      if (!response.ok || !result.success) {
        const campos = Object.keys(result.errors || {}).join(', ');
        falha = campos
          ? { motivo: `o Brevo recusou os campos ${campos}`, nivel: 'warning' }
          : { motivo: `o Brevo recusou o envio (HTTP ${response.status})`, nivel: 'error' };
        const fieldErrors = result.errors ? Object.values(result.errors).join(' ') : '';
        throw new Error(fieldErrors || result.message || 'Sua mensagem nao pode ser enviada.');
      }

      setSubmitState('success');
      setFeedbackMessage('Sua mensagem para contato foi enviada com sucesso. Em breve entraremos em contato.');
      formRef.current.reset();
    } catch (error) {
      avisar(`A mensagem do formulário de contato não foi enviada: ${falha.motivo}.`, { origem: 'contato', nivel: falha.nivel });
      setSubmitState('error');
      setFeedbackMessage(error instanceof Error && error.message
        ? error.message
        : 'Sua mensagem nao pode ser enviada.');
    }
  };

  useEffect(() => {
    if (!isReady || !window.grecaptcha || !recaptchaRef.current || widgetIdRef.current !== null) {
      return;
    }

    widgetIdRef.current = window.grecaptcha.render(recaptchaRef.current, {
      sitekey: '6LelGXQtAAAAAENeVrTnvxegZQN6D1Sz8IfWq8XU',
      size: 'invisible',
      callback: submitToBrevo,
      'error-callback': () => {
        // Em endereço não autorizado (o de cada deploy), o reCAPTCHA falha só de abrir a página.
        if (!enviandoRef.current) return;
        enviandoRef.current = false;
        avisar('O reCAPTCHA do formulário de contato não respondeu.', { origem: 'contato', nivel: 'warning' });
        setSubmitState('error');
        setFeedbackMessage('Nao foi possivel validar o reCAPTCHA. Tente novamente.');
      },
    });
  }, [isReady]);

  const handleSend = () => {
    if (!formRef.current) {
      return;
    }

    if (!formRef.current.reportValidity()) {
      return;
    }

    if (widgetIdRef.current === null || !window.grecaptcha) {
      setSubmitState('error');
      setFeedbackMessage('O formulario ainda esta carregando. Aguarde alguns segundos e tente novamente.');
      return;
    }

    enviandoRef.current = true;
    setSubmitState('loading');
    setFeedbackMessage('');
    window.grecaptcha.reset(widgetIdRef.current);
    window.grecaptcha.execute(widgetIdRef.current);
  };

  return (
    <div className="sib-form contact-brevo-form">
      <div id="sib-form-container" className="sib-form-container">
        <div
          id="error-message"
          className={`sib-form-message-panel${submitState === 'error' ? ' sib-form-message-panel-visible' : ''}`}
          role="alert"
        >
          <div className="sib-form-message-panel__text sib-form-message-panel__text--center">
            <span className="sib-form-message-panel__icon" aria-hidden="true">!</span>
            <span className="sib-form-message-panel__inner-text">
              {feedbackMessage || 'Sua mensagem nao pode ser enviada.'}
            </span>
          </div>
        </div>

        <div
          id="success-message"
          className={`sib-form-message-panel sib-form-message-panel-success${submitState === 'success' ? ' sib-form-message-panel-visible' : ''}`}
          role="status"
        >
          <div className="sib-form-message-panel__text sib-form-message-panel__text--center">
            <span className="sib-form-message-panel__icon" aria-hidden="true">OK</span>
            <span className="sib-form-message-panel__inner-text">
              {feedbackMessage || 'Sua mensagem para contato foi enviada com sucesso. Em breve entraremos em contato.'}
            </span>
          </div>
        </div>

        <div id="sib-container" className="sib-container--large sib-container--vertical">
          <form
            id="sib-form"
            ref={formRef}
            method="POST"
            action="https://3040d3ef.sibforms.com/serve/MUIFAE0ROVDslblzfMzwKpXtNHwMeYIoR-sbE3pY7YxSglkpmvhJYo_7F0tfj3e27S9XrqoWoD8NhBnmyHMkvVP0Kq6hQDEAv_Gp0o5C-sEG1pjoZRtG_4jGBNGkN3BrRyal4zVDv4btVYnirZiVCcDBl67CsiJn5zXIUV-V9JU0mCh7NmA7zcV3V6l5jM7mkkFaJt8vKkQlK9qf_g=="
            data-type="subscription"
            onSubmit={(event) => event.preventDefault()}
          >
            <div className="sib-form-block sib-form-block-captcha" aria-hidden="true">
              <div ref={recaptchaRef} className="g-recaptcha" />
            </div>

            <div className="sib-form-block sib-form-block-title">
              <p>{titulo}</p>
            </div>

            <div className="sib-form-block sib-form-block-copy">
              <div className="sib-text-form-block">
                <p>{texto}</p>
              </div>
            </div>

            <div className="sib-input sib-form-block">
              <div className="form__entry entry_block">
                <div className="form__label-row">
                  <label className="entry__label" htmlFor="BREVE_DESCRICAO" data-required="*">
                    Breve descrição
                  </label>
                  <div className="entry__field">
                    <input
                      className="input"
                      maxLength="200"
                      type="text"
                      id="BREVE_DESCRICAO"
                      name="BREVE_DESCRICAO"
                      autoComplete="off"
                      placeholder="Conte-nos um pouco mais para acelerarmos o contato"
                      data-required="true"
                      required
                    />
                  </div>
                </div>

                <label className="entry__error entry__error--primary" />

                <label className="entry__specification">
                  Descreva rapidamente sua necessidade para direcionarmos o primeiro retorno.
                </label>
              </div>
            </div>

            <div className="sib-input sib-form-block">
              <div className="form__entry entry_block">
                <div className="form__label-row">
                  <label className="entry__label" htmlFor="EMAIL" data-required="*">
                    Insira seu e-mail para contato
                  </label>
                  <div className="entry__field">
                    <input
                      className="input"
                      type="email"
                      id="EMAIL"
                      name="EMAIL"
                      autoComplete="email"
                      defaultValue=""
                      placeholder="Digite aqui seu e-mail"
                      data-required="true"
                      required
                    />
                  </div>
                </div>

                <label className="entry__error entry__error--primary" />

                <label className="entry__specification">
                  Forneca um e-mail valido para entrarmos em contato com voce.
                </label>
              </div>
            </div>

            <div className="sib-form-block sib-form-block-submit">
              <button
                className="sib-form-block__button sib-form-block__button-with-loader"
                type="button"
                disabled={!isReady || submitState === 'loading'}
                onClick={handleSend}
              >
                <span>
                  {submitState === 'loading'
                    ? 'Enviando...'
                    : isReady
                      ? 'Enviar'
                      : 'Carregando formulario...'}
                </span>
              </button>
            </div>

            <input type="text" name="email_address_check" value="" className="input--hidden" readOnly />
            <input type="hidden" name="locale" value="pt" />
          </form>
        </div>
      </div>
    </div>
  );
}

function useCadernoRecentes() {
  const { estado, indice } = useIndice();
  return { estado, posts: (indice?.posts ?? []).slice(0, 3) };
}

function PaginaCarregando() {
  return <div className="pagina-carregando" role="status" aria-label="Carregando" />;
}

// Texto com "\n" vira <br /> (campos textoLongo do CMS).
function ComQuebras({ texto }) {
  const linhas = String(texto ?? '').split('\n');
  return linhas.map((linha, indice) => (
    <Fragment key={indice}>
      {indice > 0 ? <br /> : null}
      {linha}
    </Fragment>
  ));
}

// Só usa o href quando for uma string não vazia.
const hrefValido = (href) => (typeof href === 'string' && href.trim() ? href : undefined);

const montarMailto = (email, assunto) =>
  `mailto:${email}${assunto ? `?subject=${encodeURIComponent(assunto)}` : ''}`;

// Exibe o e-mail com quebra de linha permitida logo após o "@".
function EmailComQuebra({ email }) {
  const [usuario, ...resto] = String(email ?? '').split('@');
  if (!resto.length) return email;
  return <>{usuario}@<wbr />{resto.join('@')}</>;
}

const pad2 = (n) => String(n).padStart(2, '0');

function PaginaManutencao({ site, manutencao }) {
  const tema = useTema();

  return (
    <div className="site-shell manutencao-shell">
      <div className="manutencao-tema"><SeletorTema {...tema} /></div>
      <main className="manutencao" id="conteudo">
        <img className="brand-logo brand-logo-light" src={logoClaro} alt={site.nome} width="600" height="358" />
        <img className="brand-logo brand-logo-dark" src={logoEscuro} alt={site.nome} width="600" height="358" />
        <h1><ComQuebras texto={manutencao.titulo} /></h1>
        <p><ComQuebras texto={manutencao.mensagem} /></p>
        {site.emailContato ? (
          <a className="manutencao-email" href={montarMailto(site.emailContato)}>
            <span><EmailComQuebra email={site.emailContato} /></span> <ArrowUpRight size={18} aria-hidden="true" />
          </a>
        ) : null}
      </main>
    </div>
  );
}

function FaixaPrevia({ manutencaoAtiva }) {
  return (
    <div className="faixa-previa" role="status">
      <span>
        Pré-visualização do rascunho — não publicado.
        {manutencaoAtiva ? ' O modo de manutenção está ativo e será exibido no site publicado.' : ''}
      </span>
      <a href="/admin/">Voltar ao painel</a>
    </div>
  );
}

function HomePage() {
  const { conteudo: bruto, pronto, previa } = useConteudo();
  // Marcadores como {email} viram o valor real (Configuração › Informações do site).
  const conteudo = useMemo(() => resolverTokens(bruto), [bruto]);
  const { site, manutencao } = conteudo;

  // Título e descrição da aba vêm do CMS (só na home).
  useEffect(() => {
    if (!pronto) return;
    if (site.tituloAba) document.title = site.tituloAba;
    const meta = document.querySelector('meta[name="description"]');
    if (meta && site.descricaoMeta) meta.setAttribute('content', site.descricaoMeta);
  }, [pronto, site.tituloAba, site.descricaoMeta]);

  if (!pronto) {
    return <PaginaCarregando />;
  }

  if (manutencao.ativo && !previa) {
    return <PaginaManutencao site={site} manutencao={manutencao} />;
  }

  return (
    <>
      {previa ? <FaixaPrevia manutencaoAtiva={manutencao.ativo} /> : null}
      <HomeConteudo conteudo={conteudo} />
    </>
  );
}

function HomeConteudo({ conteudo }) {
  const {
    site, menu, avisoGlobal, modalContato, suporte,
    hero, valor, projetos, processo, sobre, caderno, vagas, contato,
  } = conteudo;
  const tema = useTema();
  const { posts: postsRecentes, estado: estadoCaderno } = useCadernoRecentes();
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [menuCelularAberto, setMenuCelularAberto] = useState(false);
  const cabecalhoRef = useRef(null);
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);
  const [isBrevoReady, setIsBrevoReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const markReadyWhenAvailable = () => {
      if (!cancelled && window.grecaptcha && typeof window.grecaptcha.render === 'function') {
        setIsBrevoReady(true);
      }
    };

    if (document.querySelector('script[data-brevo-recaptcha="true"]')) {
      const readinessTimer = window.setInterval(markReadyWhenAvailable, 250);
      return () => {
        cancelled = true;
        window.clearInterval(readinessTimer);
      };
    }

    const recaptchaScript = document.createElement('script');
    recaptchaScript.src = 'https://www.google.com/recaptcha/api.js?hl=pt&render=explicit';
    recaptchaScript.async = true;
    recaptchaScript.defer = true;
    recaptchaScript.dataset.brevoRecaptcha = 'true';
    recaptchaScript.addEventListener('load', markReadyWhenAvailable, { once: true });
    document.body.appendChild(recaptchaScript);

    const readinessTimer = window.setInterval(markReadyWhenAvailable, 250);

    return () => {
      cancelled = true;
      window.clearInterval(readinessTimer);
    };
  }, []);

  useEffect(() => {
    if (!isContactModalOpen && !isSupportModalOpen) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsContactModalOpen(false);
        setIsSupportModalOpen(false);
      }
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isContactModalOpen, isSupportModalOpen]);

  // Menu do celular: fecha com Esc, com toque fora do cabeçalho e quando a tela passa a mostrar o menu normal.
  useEffect(() => {
    if (!menuCelularAberto) return undefined;
    const aoTeclar = (evento) => {
      if (evento.key === 'Escape') setMenuCelularAberto(false);
    };
    const aoTocarFora = (evento) => {
      if (cabecalhoRef.current && !cabecalhoRef.current.contains(evento.target)) setMenuCelularAberto(false);
    };
    const telaLarga = window.matchMedia('(min-width: 981px)');
    const aoMudarTela = () => {
      if (telaLarga.matches) setMenuCelularAberto(false);
    };
    window.addEventListener('keydown', aoTeclar);
    document.addEventListener('pointerdown', aoTocarFora);
    telaLarga.addEventListener('change', aoMudarTela);
    return () => {
      window.removeEventListener('keydown', aoTeclar);
      document.removeEventListener('pointerdown', aoTocarFora);
      telaLarga.removeEventListener('change', aoMudarTela);
    };
  }, [menuCelularAberto]);

  const emailContato = site.emailContato;
  const mostrarAviso = avisoGlobal.ativo && avisoGlobal.texto;

  return (
    <div className="site-shell">
      {mostrarAviso ? (
        <div className={`aviso-global aviso-global-${avisoGlobal.tom === 'alerta' ? 'alerta' : 'info'}`} role="status">
          <span>{avisoGlobal.texto}</span>
          {hrefValido(avisoGlobal.link) && avisoGlobal.rotuloLink ? (
            <a
              href={avisoGlobal.link}
              {...(avisoGlobal.link.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}
            >
              {avisoGlobal.rotuloLink} <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          ) : null}
        </div>
      ) : null}

      <a className="skip-link" href="#conteudo">Ir para o conteúdo</a>

      <header className="site-header" ref={cabecalhoRef}>
        <a className="brand" href="#inicio" aria-label={`${site.nome}, início`}>
          <img className="brand-logo brand-logo-light" src={logoClaro} alt={site.nome} width="600" height="358" />
          <img className="brand-logo brand-logo-dark" src={logoEscuro} alt={site.nome} width="600" height="358" />
        </a>

        <nav className="site-nav" aria-label="Navegação principal">
          {menu.itens.map((item, indice) => (
            <a href={hrefValido(item.href)} key={`${item.rotulo}-${indice}`}>{item.rotulo}</a>
          ))}
        </nav>

        <div className="header-actions">
          <SeletorTema {...tema} />

          <button className="header-contact" type="button" onClick={() => setIsContactModalOpen(true)}>
            <span>{modalContato.kicker}</span> <ArrowUpRight size={16} aria-hidden="true" />
          </button>

          <button
            className="header-menu"
            type="button"
            aria-expanded={menuCelularAberto}
            aria-controls="menu-celular"
            aria-label={menuCelularAberto ? 'Fechar menu' : 'Abrir menu'}
            onClick={() => setMenuCelularAberto((aberto) => !aberto)}
          >
            {menuCelularAberto ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>

        {menuCelularAberto ? (
          <nav id="menu-celular" className="menu-celular" aria-label="Navegação principal">
            {menu.itens.map((item, indice) => (
              <a href={hrefValido(item.href)} key={`${item.rotulo}-${indice}`} onClick={() => setMenuCelularAberto(false)}>
                {item.rotulo}
              </a>
            ))}
          </nav>
        ) : null}
      </header>

      <main id="conteudo">
        <section className="hero" id="inicio">
          <div className="hero-copy">
            <span className="eyebrow"><i /> {hero.eyebrow}</span>
            <h1><ComQuebras texto={hero.titulo} /></h1>
            <p>{hero.texto}</p>
            <div className="hero-actions">
              {hero.ctaPrimarioRotulo ? (
                <a className="button button-primary" href={hrefValido(hero.ctaPrimarioHref)}>
                  {hero.ctaPrimarioRotulo} <ArrowRight size={18} aria-hidden="true" />
                </a>
              ) : null}
              {hero.ctaSecundarioRotulo ? (
                <a className="text-link" href={hrefValido(hero.ctaSecundarioHref)}>
                  {hero.ctaSecundarioRotulo} <ArrowUpRight size={17} aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </div>

          <div className="hero-visual" aria-label="Visão de um produto digital em operação">
            <div className="hero-pixels" aria-hidden="true">
              <span /><span /><span /><span /><span />
            </div>
            <div className="signal-card">
              <div className="signal-card-header">
                <span><i /> {hero.cardRotulo}</span>
                <Code2 size={20} aria-hidden="true" />
              </div>
              <div className="signal-main">
                <span>{hero.cardLinha}</span>
                <strong><ComQuebras texto={hero.cardTitulo} /></strong>
              </div>
              <div className="signal-progress"><i /></div>
              <div className="signal-footer">
                {hero.cardEtapas.map((etapa, indice) => (
                  <span key={`${etapa}-${indice}`}><CheckCircle size={16} /> {etapa}</span>
                ))}
              </div>
            </div>
            <div className="hero-stamp">
              <span>{hero.seloTitulo}</span>
              <small>{hero.seloSubtitulo}</small>
            </div>
          </div>
        </section>

        {valor.visivel !== false ? (
          <section className="value-section" aria-labelledby="value-title">
            <div className="value-intro">
              <span className="eyebrow eyebrow-light">{valor.eyebrow}</span>
              <h2 id="value-title"><ComQuebras texto={valor.titulo} /></h2>
              <p>{valor.texto}</p>
            </div>
            <div className="value-grid">
              {valor.itens.map((item, indice) => (
                <article key={`${item.titulo}-${indice}`}>
                  <span>{pad2(indice + 1)}</span>
                  <strong>{item.titulo}</strong>
                  <p>{item.texto}</p>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        {projetos.visivel !== false ? (
          <section className="section projects" id="projetos">
            <div className="section-heading">
              <div>
                <span className="eyebrow">{projetos.eyebrow}</span>
                <h2>{projetos.titulo}</h2>
              </div>
              <p>{projetos.texto}</p>
            </div>

            {projetos.aviso ? (
              <div className="content-notice" role="note">{projetos.aviso}</div>
            ) : null}

            <div className="projects-grid">
              {projetos.itens.map((projeto, index) => {
                const Icone = ICONES_LUCIDE[projeto.icone] || Code2;
                const acoes = projeto.acoes ?? [];
                return (
                  <article className={`project-card project-card-${projeto.visual}`} key={`${projeto.nome}-${index}`}>
                    <div className="project-meta">
                      <span className="project-number">{pad2(index + 1)}</span>
                      <span className="project-status">{projeto.status}</span>
                    </div>
                    <ProjectVisual type={projeto.visual} imagem={projeto.imagem} />
                    <div className="project-copy">
                      <span className="project-icon"><Icone size={18} aria-hidden="true" /></span>
                      <div>
                        <h3>{projeto.nome}</h3>
                        <p>{projeto.descricao}</p>
                      </div>
                    </div>
                    {acoes.length ? (
                      <div className="project-actions">
                        {acoes.map(({ href, rotulo, variante, tipo }, i) => (
                          tipo === 'suporte' ? (
                            <button
                              key={`${rotulo}-${i}`}
                              className={`project-card-action project-card-action-${variante}`}
                              type="button"
                              onClick={() => setIsSupportModalOpen(true)}
                            >
                              <span>{rotulo}</span>
                              <ArrowUpRight size={14} aria-hidden="true" />
                            </button>
                          ) : (
                            <a
                              key={`${rotulo}-${i}`}
                              className={`project-card-action project-card-action-${variante}`}
                              href={hrefValido(href)}
                              {...(hrefValido(href)?.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}
                            >
                              <span>{rotulo}</span>
                              <ArrowUpRight size={14} aria-hidden="true" />
                            </a>
                          )
                        ))}
                      </div>
                    ) : projeto.textoSemAcoes ? (
                      <span className="project-access">{projeto.textoSemAcoes}</span>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}

        {processo.visivel !== false ? (
          <section className="section process" id="processo">
            <div className="process-intro">
              <span className="eyebrow eyebrow-light">{processo.eyebrow}</span>
              <h2><ComQuebras texto={processo.titulo} /></h2>
              <p>{processo.texto}</p>
            </div>
            <ol className="process-list">
              {processo.passos.map((passo, indice) => (
                <li key={`${passo.titulo}-${indice}`}>
                  <span>{pad2(indice + 1)}</span>
                  <div><strong>{passo.titulo}</strong><p>{passo.texto}</p></div>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {sobre.visivel !== false ? (
          <section className="section about" id="sobre">
            <div className="about-story">
              <div>
                <span className="eyebrow">{sobre.eyebrow}</span>
                <h2><ComQuebras texto={sobre.titulo} /></h2>
              </div>
              <div className="about-copy">
                {sobre.paragrafos.map((paragrafo, indice) => (
                  <p key={indice}><ComQuebras texto={paragrafo} /></p>
                ))}
                {sobre.destaques.length ? (
                  <div className="about-signature">
                    {sobre.destaques.map((destaque, indice) => <span key={`${destaque}-${indice}`}>{destaque}</span>)}
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        {caderno.visivel !== false ? (
          <section className="section journal" id="blog">
            <div className="section-heading journal-heading">
              <div>
                <span className="eyebrow"><BookOpen size={15} /> {caderno.eyebrow}</span>
                <h2>{caderno.titulo}</h2>
              </div>
              <div className="journal-side">
                <span className="coming-label">{caderno.rotuloAtualizacao}</span>
                <a className="text-link" href="/caderno/">{caderno.rotuloLink} <ArrowRight size={16} aria-hidden="true" /></a>
              </div>
            </div>
            <div className="notes-grid">
              {postsRecentes.length ? postsRecentes.map((post) => (
                <a className="note-card note-card-link" href={urlDoPost(post.slug)} key={post.slug}>
                  <span>{rotuloCategoria(post.categoria)} · {dataRelativa(post.publicadoEm)}</span>
                  <h3>{post.titulo}</h3>
                  <small>Ler notícia <ArrowUpRight size={13} aria-hidden="true" /></small>
                </a>
              )) : [0, 1, 2].map((n) => (
                <article className="note-card" key={n} aria-hidden={n > 0 ? 'true' : undefined}>
                  <span>{estadoCaderno === 'carregando' ? 'Carregando…' : 'Caderno HDL'}</span>
                  <h3>{estadoCaderno === 'carregando' ? ' ' : 'Primeiras notícias a caminho'}</h3>
                  <small>{estadoCaderno === 'carregando' ? ' ' : caderno.rotuloAtualizacao}</small>
                </article>
              ))}
            </div>
            <Suspense fallback={null}><Newsletter variante="compacta" /></Suspense>
          </section>
        ) : null}

        {vagas.visivel !== false ? (
          <section className="careers" id="vagas">
            <div className="careers-icon"><Briefcase size={25} aria-hidden="true" /></div>
            <div>
              <span className="eyebrow eyebrow-light">{vagas.eyebrow}</span>
              <h2>{vagas.titulo}</h2>
            </div>
            <a href={montarMailto(emailContato, vagas.emailAssunto)}>
              {vagas.rotuloBotao} <ArrowUpRight size={18} aria-hidden="true" />
            </a>
          </section>
        ) : null}

        {contato.visivel !== false ? (
          <section className="contact" id="contato">
            <div className="contact-kicker"><Mail size={18} /> {contato.kicker}</div>
            <h2>{contato.titulo}</h2>
            <p>{contato.texto}</p>
            <div className="contact-actions">
              <button className="contact-cta" type="button" onClick={() => setIsContactModalOpen(true)}>
                {contato.rotuloBotao} <ArrowUpRight size={22} aria-hidden="true" />
              </button>
              <a className="contact-email" href={montarMailto(emailContato, contato.emailAssunto)}>
                <span><EmailComQuebra email={emailContato} /></span> <ArrowUpRight size={30} aria-hidden="true" />
              </a>
            </div>
          </section>
        ) : null}
      </main>

      <footer className="site-footer">
        <a className="brand brand-footer" href="#inicio" aria-label="Voltar ao início">
          <img className="brand-logo brand-logo-light" src={logoClaro} alt={site.nome} width="600" height="358" />
          <img className="brand-logo brand-logo-dark" src={logoEscuro} alt={site.nome} width="600" height="358" />
        </a>
        <p>{site.fraseRodape}</p>
        <span>© {new Date().getFullYear()} {site.nome}{' · '}<a className="link-privacidade" href="/privacidade/">Privacidade</a></span>
      </footer>

      <div
        className={`contact-modal-backdrop${isContactModalOpen ? ' is-open' : ''}`}
        role="presentation"
        aria-hidden={isContactModalOpen ? 'false' : 'true'}
        onClick={() => setIsContactModalOpen(false)}
      >
        <section
          className="contact-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="contact-modal-title"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="contact-modal-head">
            <div>
              <span className="contact-modal-kicker">{modalContato.kicker}</span>
              <h2 id="contact-modal-title">{modalContato.titulo}</h2>
              <p><ComQuebras texto={modalContato.texto} /></p>
            </div>
            <button
              className="contact-modal-close"
              type="button"
              aria-label="Fechar formulário de contato"
              onClick={() => setIsContactModalOpen(false)}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="contact-modal-frame">
            <BrevoContactForm
              isReady={isBrevoReady}
              titulo={modalContato.tituloFormulario}
              texto={modalContato.textoFormulario}
            />
          </div>

          <a className="contact-modal-email" href={montarMailto(emailContato, contato.emailAssunto)}>
            <span>Ou fale direto: <EmailComQuebra email={emailContato} /></span> <ArrowUpRight size={18} aria-hidden="true" />
          </a>
        </section>
      </div>

      <div
        className={`contact-modal-backdrop${isSupportModalOpen ? ' is-open' : ''}`}
        role="presentation"
        aria-hidden={isSupportModalOpen ? 'false' : 'true'}
        onClick={() => setIsSupportModalOpen(false)}
      >
        <section
          className="contact-modal support-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="support-modal-title"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="contact-modal-head support-modal-head">
            <div>
              <span className="contact-modal-kicker">{suporte.kicker}</span>
              <h2 id="support-modal-title">{suporte.titulo}</h2>
              <p><ComQuebras texto={suporte.texto} /></p>
            </div>
            <button
              className="contact-modal-close"
              type="button"
              aria-label={`Fechar suporte${suporte.kicker ? ` do ${suporte.kicker}` : ''}`}
              onClick={() => setIsSupportModalOpen(false)}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="support-link-list">
            {suporte.links.map(({ href, rotulo, descricao }, indice) => {
              if (!hrefValido(href)) {
                return (
                  <div key={`${rotulo}-${indice}`} className="support-link-card" role="note">
                    <div>
                      <strong>{rotulo}</strong>
                      <p>{descricao}</p>
                    </div>
                  </div>
                );
              }

              return (
                <a key={`${href}-${indice}`} className="support-link-card" href={href}>
                  <div>
                    <strong>{rotulo}</strong>
                    <p>{descricao}</p>
                  </div>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </a>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

function App() {
  const supportRoutePage = supportRoutePages[normalizePathname(window.location.pathname)];

  if (supportRoutePage) {
    return <SupportRouteFrame {...supportRoutePage} />;
  }

  const pathname = normalizePathname(window.location.pathname);

  if (pathname.startsWith('/admin/')) {
    return <Suspense fallback={<PaginaCarregando />}><Painel /></Suspense>;
  }

  if (pathname.startsWith('/jogos/')) {
    return <Suspense fallback={<PaginaCarregando />}><Jogos /></Suspense>;
  }

  if (pathname === '/privacidade/') {
    return <Suspense fallback={<PaginaCarregando />}><Privacidade /></Suspense>;
  }

  if (pathname === '/caderno/') {
    return <Suspense fallback={<PaginaCarregando />}><CadernoLista /></Suspense>;
  }

  if (pathname === '/caderno/links/') {
    return <Suspense fallback={<PaginaCarregando />}><LinksBio /></Suspense>;
  }

  if (slugDaUrl(pathname)) {
    return <Suspense fallback={<PaginaCarregando />}><CadernoArtigo /></Suspense>;
  }

  return <HomePage />;
}

export default App;
