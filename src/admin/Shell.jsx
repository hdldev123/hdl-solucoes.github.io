import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown, ExternalLink, LogOut, Menu, Monitor, Moon, Sun, User, X,
} from 'lucide-react';
import { PAPEIS } from '../cms/permissoes.js';
import { useTema, themeOptions } from '../tema.js';
import logoEscuro from '../assets/logo-hdl-escuro.webp';
import { useDocumento, useMensagens, useSessao } from './Contexto.jsx';
import { parseHash, rotulosSecoes } from './logica.js';
import { Carregando, Mensagem, Pagina } from './ui.jsx';
import Inicio from './telas/Inicio.jsx';
import ListaSecoes from './telas/ListaSecoes.jsx';
import Editor from './telas/Editor.jsx';
import Revisoes, { RevisaoDetalhe } from './telas/Revisoes.jsx';
import Midia from './telas/Midia.jsx';
import Pessoas from './telas/Pessoas.jsx';
import Registro from './telas/Registro.jsx';
import Conta from './telas/Conta.jsx';

const MSG_SAIR = 'Há alterações não salvas nesta seção. Elas continuam neste navegador enquanto o painel estiver aberto, mas ainda não estão no rascunho. Sair mesmo assim?';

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

function grupoAtivo(rota, secaoGrupo) {
  switch (rota.nome) {
    case 'inicio': return 'inicio';
    case 'conteudo': case 'estrutura': case 'configuracao': return rota.nome;
    case 'editar': return secaoGrupo || 'conteudo';
    case 'revisoes': case 'revisao': return 'relatorios';
    case 'registro': return 'relatorios';
    case 'midia': return 'midia';
    case 'pessoas': return 'pessoas';
    default: return '';
  }
}

function BotaoTema() {
  const { theme, setTheme, activeTheme } = useTema();
  const Icone = activeTheme.icon;
  const proximo = themeOptions[(themeOptions.findIndex((o) => o.value === theme) + 1) % themeOptions.length];
  return (
    <button
      type="button"
      className="adm-topo-botao"
      onClick={() => setTheme(proximo.value)}
      title={`Tema: ${activeTheme.label}. Clique para alternar para ${proximo.label}.`}
    >
      <Icone size={16} aria-hidden="true" />
      <span className="adm-topo-botao-texto">Tema: {activeTheme.label}</span>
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

export default function Shell() {
  const { usuario, pode, sair } = useSessao();
  const doc = useDocumento();
  const { limpar } = useMensagens();
  const [menuAberto, setMenuAberto] = useState(false);
  const relatoriosRef = useRef(null);

  const precisaConfirmar = useCallback((de, para) => {
    if (de.nome !== 'editar' || (para.nome === 'editar' && para.param === de.param)) return false;
    return doc.naoSalvas.includes(de.param);
  }, [doc.naoSalvas]);

  const rota = useRota(precisaConfirmar);

  useEffect(() => {
    limpar();
    setMenuAberto(false);
    relatoriosRef.current?.removeAttribute('open');
  }, [rota.nome, rota.param, limpar]);

  const ativo = grupoAtivo(rota);
  const papel = PAPEIS[usuario.papel]?.rotulo || usuario.papel;
  const link = (id, href, rotulo) => (
    <li key={id}>
      <a href={href} className="adm-nav-link" aria-current={ativo === id ? 'page' : undefined}>{rotulo}</a>
    </li>
  );

  const podeRevisoes = pode('revisoes.ver');
  const podeRegistro = pode('registro.ver');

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
      case 'pessoas': tela = pode('usuarios.gerenciar') ? <Pessoas /> : <SemPermissao />; break;
      case 'registro': tela = podeRegistro ? <Registro /> : <SemPermissao />; break;
      case 'conta': tela = <Conta />; break;
      default: tela = <NaoEncontrada />;
    }
  }

  return (
    <div className="adm-raiz">
      <a className="adm-pular" href="#adm-conteudo" onClick={(e) => { e.preventDefault(); document.getElementById('adm-conteudo')?.focus(); }}>
        Pular para o conteúdo
      </a>
      <header className="adm-topo">
        <div className="adm-topo-interno">
          <a href="#/" className="adm-marca" aria-label="HDL Soluções, painel administrativo">
            <img src={logoEscuro} alt="" width="600" height="358" />
            <span>Gerenciar</span>
          </a>
          <button
            type="button"
            className="adm-topo-botao adm-menu-botao"
            aria-expanded={menuAberto}
            aria-controls="adm-menu"
            onClick={() => setMenuAberto((v) => !v)}
          >
            {menuAberto ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            <span>Menu</span>
          </button>
          <div id="adm-menu" className={menuAberto ? 'adm-menu adm-menu--aberto' : 'adm-menu'}>
            <nav aria-label="Gerenciar">
              <ul className="adm-nav">
                {link('inicio', '#/', 'Painel')}
                {link('conteudo', '#/conteudo', 'Conteúdo')}
                {link('estrutura', '#/estrutura', 'Estrutura')}
                {link('configuracao', '#/configuracao', 'Configuração')}
                {link('midia', '#/midia', 'Mídia')}
                {pode('usuarios.gerenciar') && link('pessoas', '#/pessoas', 'Pessoas')}
                {(podeRevisoes || podeRegistro) && (
                  <li>
                    <details className="adm-submenu" ref={relatoriosRef}>
                      <summary className="adm-nav-link" data-ativo={ativo === 'relatorios' ? 'true' : undefined}>
                        Relatórios <ChevronDown size={14} aria-hidden="true" />
                      </summary>
                      <ul className="adm-submenu-lista">
                        {podeRevisoes && <li><a href="#/revisoes" aria-current={rota.nome === 'revisoes' || rota.nome === 'revisao' ? 'page' : undefined}>Revisões</a></li>}
                        {podeRegistro && <li><a href="#/registro" aria-current={rota.nome === 'registro' ? 'page' : undefined}>Registro de atividades</a></li>}
                      </ul>
                    </details>
                  </li>
                )}
              </ul>
            </nav>
            <div className="adm-usuario">
              <a className="adm-topo-botao" href="/" target="_blank" rel="noopener noreferrer">
                <ExternalLink size={16} aria-hidden="true" /> Ver site<span className="adm-sr"> (abre em nova aba)</span>
              </a>
              <BotaoTema />
              <a className="adm-topo-botao" href="#/conta" aria-current={rota.nome === 'conta' ? 'page' : undefined} title="Minha conta">
                <User size={16} aria-hidden="true" />
                <span className="adm-usuario-nome">{usuario.nome}<small>{papel}</small></span>
                <span className="adm-sr">Minha conta</span>
              </a>
              <button type="button" className="adm-topo-botao" onClick={sair}>
                <LogOut size={16} aria-hidden="true" /> Sair
              </button>
            </div>
          </div>
        </div>
      </header>

      {doc.sujo && (
        <div className="adm-faixa-sujo" role="status">
          <span>
            <strong>Alterações não salvas</strong> em {rotulosSecoes(doc.naoSalvas).join(', ')}.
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
      )}

      <main className="adm-principal" id="adm-conteudo" tabIndex={-1}>{tela}</main>
    </div>
  );
}
