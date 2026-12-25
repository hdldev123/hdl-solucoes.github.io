import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarClock, CalendarHeart, ExternalLink, Flame, FileText, History, Image, Layers, LayoutDashboard, LogOut, Menu, ScrollText, Settings2, Users, X,
} from 'lucide-react';
import { PAPEIS } from '../cms/permissoes.js';
import { useTema, themeOptions } from '../tema.js';
import logoClaro from '../assets/logo-hdl-claro.webp';
import logoEscuro from '../assets/logo-hdl-escuro.webp';
import { useDocumento, useMensagens, useSessao } from './Contexto.jsx';
import { parseHash, rotulosSecoes } from './logica.js';
import { Carregando, Mensagem, Pagina } from './ui.jsx';
import { SECOES_POR_ID } from '../cms/esquema.js';
import Inicio from './telas/Inicio.jsx';
import ListaSecoes from './telas/ListaSecoes.jsx';
import Editor from './telas/Editor.jsx';
import Revisoes, { RevisaoDetalhe } from './telas/Revisoes.jsx';
import Midia from './telas/Midia.jsx';
import Pessoas from './telas/Pessoas.jsx';
import Registro from './telas/Registro.jsx';
import Agendamentos from './telas/Agendamentos.jsx';
import Datas from './telas/Datas.jsx';
import Radar from './telas/Radar.jsx';
import Conta from './telas/Conta.jsx';

const MSG_SAIR = 'Há alterações não salvas nesta seção. Elas continuam neste navegador enquanto o painel estiver aberto, mas ainda não estão no rascunho. Sair mesmo assim?';
const MQ_GAVETA = '(max-width: 1023.98px)';

/** Roteamento por hash, com confirmação ao sair do editor com alterações não salvas. */
function useRota(precisaConfirmar) {
  const [hash, setHash] = useState(() => window.location.hash);
  const atual = useRef(hash);
  const guarda = useRef(precisaConfirmar);
  guarda.current = precisaConfirmar;

  useEffect(() => {
    const aoMudar = () => {
      const novo = window.location.hash;
      const anterior = atual.current;
      if (novo === anterior) return;
      if (guarda.current(parseHash(anterior), parseHash(novo)) && !window.confirm(MSG_SAIR)) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${anterior}`);
        return;
      }
      atual.current = novo;
      setHash(novo);
    };
    window.addEventListener('hashchange', aoMudar);
    return () => window.removeEventListener('hashchange', aoMudar);
  }, []);

  return parseHash(hash);
}

/** Item da navegação lateral que fica ativo para a rota atual. */
function itemAtivo(rota) {
  switch (rota.nome) {
    case 'inicio': return 'inicio';
    case 'conteudo': case 'estrutura': case 'configuracao': return rota.nome;
    case 'editar': return SECOES_POR_ID[rota.param]?.grupo || 'conteudo';
    case 'revisoes': case 'revisao': return 'revisoes';
    case 'registro': return 'registro';
    case 'midia': return 'midia';
    case 'agendamentos': return 'agendamentos';
    case 'datas': return 'datas';
    case 'radar': return 'radar';
    case 'pessoas': return 'pessoas';
    case 'conta': return 'conta';
    default: return '';
  }
}

function iniciais(nome = '') {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] || '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase() || '?';
}

function BotaoTema() {
  const { theme, setTheme, activeTheme } = useTema();
  const Icone = activeTheme.icon;
  const proximo = themeOptions[(themeOptions.findIndex((o) => o.value === theme) + 1) % themeOptions.length];
  return (
    <button
      type="button"
      className="adm-lateral-botao"
      onClick={() => setTheme(proximo.value)}
      aria-label={`Tema: ${activeTheme.label}. Alternar para ${proximo.label}`}
      title={`Tema: ${activeTheme.label}`}
    >
      <Icone size={17} aria-hidden="true" />
    </button>
  );
}

function SemPermissao() {
  return (
    <Pagina titulo="Acesso negado">
      <Mensagem tipo="aviso"><p>Seu papel não tem permissão para ver esta página.</p></Mensagem>
      <p><a href="#/">Voltar ao painel</a></p>
    </Pagina>
  );
}

function NaoEncontrada() {
  return (
    <Pagina titulo="Página não encontrada">
      <p>O endereço pedido não existe no painel.</p>
      <p><a href="#/">Voltar ao painel</a></p>
    </Pagina>
  );
}

/** Situação do conteúdo, sempre visível na barra superior. */
function SituacaoConteudo() {
  const doc = useDocumento();
  const { pode } = useSessao();
  if (doc.status !== 'pronto') return null;
  if (doc.sujo) {
    return (
      <div className="adm-situacao-topo adm-situacao-topo--sujo" role="status">
        <span className="adm-ponto" aria-hidden="true" />
        <span className="adm-situacao-texto">
          Não salvo: <strong>{rotulosSecoes(doc.naoSalvas).join(', ')}</strong>
        </span>
        {pode('conteudo.editar') && (
          <button
            type="button"
            className="adm-botao adm-botao--pequeno adm-botao--primario"
            disabled={doc.ocupado}
            onClick={async () => {
              const r = await doc.salvar('');
              if (!r.ok) window.location.hash = `#/editar/${doc.naoSalvas[0]}`;
            }}
          >
            Salvar rascunho
          </button>
        )}
      </div>
    );
  }
  if (doc.temRascunho) {
    return (
      <a className="adm-situacao-topo adm-situacao-topo--rascunho" href="#/">
        <span className="adm-ponto" aria-hidden="true" />
        <span className="adm-situacao-texto">Rascunho aguardando publicação</span>
      </a>
    );
  }
  return (
    <span className="adm-situacao-topo adm-situacao-topo--ok">
      <span className="adm-ponto" aria-hidden="true" />
      <span className="adm-situacao-texto">Tudo publicado</span>
    </span>
  );
}

export default function Shell() {
  const { usuario, pode, sair } = useSessao();
  const doc = useDocumento();
  const { limpar } = useMensagens();
  const [menuAberto, setMenuAberto] = useState(false);
  const lateralRef = useRef(null);
  const botaoMenuRef = useRef(null);

  const precisaConfirmar = useCallback((de, para) => {
    if (de.nome !== 'editar' || (para.nome === 'editar' && para.param === de.param)) return false;
    return doc.naoSalvas.includes(de.param);
  }, [doc.naoSalvas]);

  const rota = useRota(precisaConfirmar);

  // Trocar de página fecha a gaveta e limpa as mensagens.
  useEffect(() => {
    limpar();
    setMenuAberto(false);
  }, [rota.nome, rota.param, limpar]);

  // Gaveta (celular/tablet): Esc fecha, trava a rolagem do fundo e leva o foco para dentro.
  useEffect(() => {
    if (!menuAberto) return undefined;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    lateralRef.current?.querySelector('a, button')?.focus();
    const aoTeclar = (e) => {
      if (e.key === 'Escape') {
        setMenuAberto(false);
        botaoMenuRef.current?.focus();
      }
    };
    // Se a tela crescer até o layout de desktop, a gaveta deixa de existir.
    const mq = window.matchMedia(MQ_GAVETA);
    const aoMudarTela = () => { if (!mq.matches) setMenuAberto(false); };
    window.addEventListener('keydown', aoTeclar);
    mq.addEventListener('change', aoMudarTela);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener('keydown', aoTeclar);
      mq.removeEventListener('change', aoMudarTela);
    };
  }, [menuAberto]);

  const ativo = itemAtivo(rota);
  const papel = PAPEIS[usuario.papel]?.rotulo || usuario.papel;
  const podeRevisoes = pode('revisoes.ver');
  const podeRegistro = pode('registro.ver');
  const podePessoas = pode('usuarios.gerenciar');

  const item = (id, href, rotulo, Icone) => (
    <li key={id}>
      <a href={href} className="adm-nav-link" aria-current={ativo === id ? 'page' : undefined}>
        <Icone size={18} aria-hidden="true" />
        <span>{rotulo}</span>
      </a>
    </li>
  );

  let tela;
  const precisaDoc = ['inicio', 'conteudo', 'estrutura', 'configuracao', 'editar'].includes(rota.nome);
  if (precisaDoc && doc.status === 'carregando') {
    tela = <Pagina titulo="Carregando conteúdo"><Carregando texto="Carregando o conteúdo do site…" /></Pagina>;
  } else if (precisaDoc && doc.status === 'erro') {
    tela = (
      <Pagina titulo="Conteúdo indisponível">
        <Mensagem
          tipo="erro"
          acoes={<button type="button" className="adm-botao adm-botao--pequeno adm-botao--secundario" onClick={doc.recarregar}>Tentar de novo</button>}
        >
          <p>{doc.erroCarga}</p>
        </Mensagem>
      </Pagina>
    );
  } else {
    switch (rota.nome) {
      case 'inicio': tela = <Inicio />; break;
      case 'conteudo': case 'estrutura': case 'configuracao': tela = <ListaSecoes grupo={rota.nome} />; break;
      case 'editar': tela = <Editor secaoId={rota.param} />; break;
      case 'revisoes': tela = podeRevisoes ? <Revisoes /> : <SemPermissao />; break;
      case 'revisao': tela = podeRevisoes ? <RevisaoDetalhe id={rota.param} /> : <SemPermissao />; break;
      case 'midia': tela = <Midia />; break;
      case 'pessoas': tela = podePessoas ? <Pessoas /> : <SemPermissao />; break;
      case 'registro': tela = podeRegistro ? <Registro /> : <SemPermissao />; break;
      case 'agendamentos': tela = <Agendamentos />; break;
      case 'datas': tela = <Datas />; break;
      case 'radar': tela = <Radar />; break;
      case 'conta': tela = <Conta />; break;
      default: tela = <NaoEncontrada />;
    }
  }

  return (
    <div className={menuAberto ? 'adm-raiz adm-raiz--gaveta' : 'adm-raiz'}>
      <a className="adm-pular" href="#adm-conteudo" onClick={(e) => { e.preventDefault(); document.getElementById('adm-conteudo')?.focus(); }}>
        Pular para o conteúdo
      </a>

      <aside
        id="adm-lateral"
        ref={lateralRef}
        className={menuAberto ? 'adm-lateral adm-lateral--aberta' : 'adm-lateral'}
        aria-label="Menu do painel"
      >
        <div className="adm-lateral-topo">
          <a href="#/" className="adm-marca" aria-label="HDL Soluções, painel de conteúdo">
            <img src={logoEscuro} alt="" width="600" height="358" />
            <span>CMS</span>
          </a>
          <button
            type="button"
            className="adm-lateral-botao adm-lateral-fechar"
            onClick={() => { setMenuAberto(false); botaoMenuRef.current?.focus(); }}
            aria-label="Fechar menu"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <nav className="adm-nav" aria-label="Gerenciar">
          <p className="adm-nav-grupo" id="adm-nav-conteudo">Conteúdo</p>
          <ul aria-labelledby="adm-nav-conteudo">
            {item('inicio', '#/', 'Painel', LayoutDashboard)}
            {item('conteudo', '#/conteudo', 'Página inicial', FileText)}
            {item('estrutura', '#/estrutura', 'Estrutura', Layers)}
            {item('configuracao', '#/configuracao', 'Configuração', Settings2)}
            {item('midia', '#/midia', 'Mídia', Image)}
            {item('datas', '#/datas', 'Datas comemorativas', CalendarHeart)}
          </ul>
          <p className="adm-nav-grupo" id="adm-nav-relatorios">Relatórios</p>
          <ul aria-labelledby="adm-nav-relatorios">
            {item('agendamentos', '#/agendamentos', 'Agendamentos', CalendarClock)}
            {item('radar', '#/radar', 'Radar', Flame)}
            {podeRevisoes && item('revisoes', '#/revisoes', 'Revisões', History)}
            {podeRegistro && item('registro', '#/registro', 'Registro de atividades', ScrollText)}
          </ul>
          {podePessoas && (
            <>
              <p className="adm-nav-grupo" id="adm-nav-admin">Administração</p>
              <ul aria-labelledby="adm-nav-admin">
                {item('pessoas', '#/pessoas', 'Pessoas', Users)}
              </ul>
            </>
          )}
        </nav>

        <div className="adm-lateral-rodape">
          <a className="adm-conta" href="#/conta" aria-current={ativo === 'conta' ? 'page' : undefined}>
            <span className="adm-avatar" aria-hidden="true">{iniciais(usuario.nome)}</span>
            <span className="adm-conta-texto">
              <strong>{usuario.nome}</strong>
              <small>{papel} · Minha conta</small>
            </span>
          </a>
          <div className="adm-lateral-acoes">
            <a className="adm-lateral-botao" href="/" target="_blank" rel="noopener noreferrer" title="Ver site">
              <ExternalLink size={17} aria-hidden="true" />
              <span className="adm-sr">Ver site (abre em nova aba)</span>
            </a>
            <BotaoTema />
            <button type="button" className="adm-lateral-botao" onClick={sair} title="Sair">
              <LogOut size={17} aria-hidden="true" />
              <span className="adm-sr">Sair</span>
            </button>
          </div>
        </div>
      </aside>

      {menuAberto && <div className="adm-veu" aria-hidden="true" onClick={() => setMenuAberto(false)} />}

      <div className="adm-area">
        <header className="adm-barra">
          <button
            type="button"
            ref={botaoMenuRef}
            className="adm-barra-menu"
            aria-expanded={menuAberto}
            aria-controls="adm-lateral"
            onClick={() => setMenuAberto(true)}
          >
            <Menu size={20} aria-hidden="true" />
            <span className="adm-sr">Abrir menu</span>
          </button>
          <a href="#/" className="adm-barra-marca" aria-label="HDL Soluções, painel de conteúdo">
            <img className="adm-logo-claro" src={logoClaro} alt="" width="600" height="358" />
            <img className="adm-logo-escuro" src={logoEscuro} alt="" width="600" height="358" />
          </a>
          <div className="adm-barra-direita">
            <SituacaoConteudo />
          </div>
        </header>

        <main className="adm-principal" id="adm-conteudo" tabIndex={-1}>{tela}</main>
      </div>
    </div>
  );
}
