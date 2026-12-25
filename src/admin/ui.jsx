import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, ChevronRight, Info, Loader2, X,
} from 'lucide-react';
import { useDocumento, useMensagens } from './Contexto.jsx';

/* ---------------- Modal (usa <dialog>: foco preso, Esc e ::backdrop nativos) ---------------- */

export function Modal({ aberto, onFechar, titulo, children, largo = false }) {
  const ref = useRef(null);
  const cliqueNoFundo = useRef(false);
  const tituloId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);

  return (
    <dialog
      ref={ref}
      className={largo ? 'adm-modal adm-modal--largo' : 'adm-modal'}
      aria-labelledby={tituloId}
      onClose={onFechar}
      // Só fecha se o clique também começou no fundo: arrastar para selecionar texto pode terminar nele.
      onMouseDown={(e) => { cliqueNoFundo.current = e.target === ref.current; }}
      onClick={(e) => { if (e.target === ref.current && cliqueNoFundo.current) onFechar(); }}
    >
      {aberto && (
        <div className="adm-modal-conteudo">
          <header className="adm-modal-cabecalho">
            <h2 id={tituloId}>{titulo}</h2>
            <button type="button" className="adm-icone-botao" onClick={onFechar} aria-label="Fechar">
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          <div className="adm-modal-corpo">{children}</div>
        </div>
      )}
    </dialog>
  );
}

/** Confirmação forte: exige marcar a caixa "Entendo…" antes de habilitar o botão. */
export function ModalConfirmar({
  aberto, titulo, onCancelar, onConfirmar, rotuloConfirmar, perigo = false, entendimento, ocupado = false, children,
}) {
  const [marcado, setMarcado] = useState(false);
  useEffect(() => { if (!aberto) setMarcado(false); }, [aberto]);
  const bloqueado = ocupado || (Boolean(entendimento) && !marcado);
  return (
    <Modal aberto={aberto} onFechar={onCancelar} titulo={titulo}>
      <div className="adm-texto-corrido">{children}</div>
      {entendimento && (
        <label className="adm-check adm-check--bloco">
          <input type="checkbox" checked={marcado} onChange={(e) => setMarcado(e.target.checked)} />
          <span className="adm-check-caixa" aria-hidden="true" />
          <span>{entendimento}</span>
        </label>
      )}
      <div className="adm-modal-acoes">
        <button type="button" className="adm-botao adm-botao--secundario" onClick={onCancelar}>Cancelar</button>
        <button
          type="button"
          className={perigo ? 'adm-botao adm-botao--perigo' : 'adm-botao adm-botao--primario'}
          disabled={bloqueado}
          onClick={onConfirmar}
        >
          {ocupado && <Loader2 size={16} className="adm-giro" aria-hidden="true" />}
          {rotuloConfirmar}
        </button>
      </div>
    </Modal>
  );
}

/* ---------------- Mensagens ---------------- */

const ICONES_MSG = { status: CheckCircle2, aviso: AlertTriangle, erro: AlertTriangle, info: Info };
const TITULOS_MSG = { status: 'Mensagem de status', aviso: 'Aviso', erro: 'Mensagem de erro', info: 'Informação' };

export function Mensagem({ tipo = 'status', onFechar, children, acoes }) {
  const Icone = ICONES_MSG[tipo] || Info;
  return (
    <div className={`adm-mensagem adm-mensagem--${tipo}`} role={tipo === 'erro' ? 'alert' : 'status'}>
      <Icone size={20} aria-hidden="true" className="adm-mensagem-icone" />
      <div className="adm-mensagem-texto">
        <h2 className="adm-sr">{TITULOS_MSG[tipo]}</h2>
        {children}
        {acoes && <div className="adm-mensagem-acoes">{acoes}</div>}
      </div>
      {onFechar && (
        <button type="button" className="adm-icone-botao" onClick={onFechar} aria-label="Dispensar mensagem">
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function AreaMensagens() {
  const { mensagens, remover } = useMensagens();
  const { conflito, recarregar } = useDocumento();
  return (
    <div className="adm-mensagens">
      {conflito && (
        <Mensagem
          tipo="erro"
          acoes={<button type="button" className="adm-botao adm-botao--pequeno adm-botao--secundario" onClick={recarregar}>Recarregar do servidor</button>}
        >
          <p>{conflito}</p>
          <p>Recarregar descarta as alterações não salvas deste navegador e traz a versão mais recente.</p>
        </Mensagem>
      )}
      {mensagens.map((m) => (
        <Mensagem key={m.id} tipo={m.tipo} onFechar={() => remover(m.id)} acoes={m.acoes}>
          {Array.isArray(m.texto) ? (
            <ul>{m.texto.map((t, i) => <li key={i}>{t}</li>)}</ul>
          ) : <p>{m.texto}</p>}
        </Mensagem>
      ))}
    </div>
  );
}

/* ---------------- Página (migalhas + título + mensagens) ---------------- */

export function Pagina({ titulo, migalhas = [], acoes, descricao, children }) {
  const h1 = useRef(null);
  useEffect(() => {
    h1.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [titulo]);

  return (
    <div className="adm-pagina">
      <nav className="adm-migalhas" aria-label="Você está aqui">
        <ol>
          <li><a href="#/">Início</a></li>
          {migalhas.map((m) => (
            <li key={m.rotulo}>
              <ChevronRight size={14} aria-hidden="true" />
              {m.href ? <a href={m.href}>{m.rotulo}</a> : <span>{m.rotulo}</span>}
            </li>
          ))}
          <li aria-current="page">
            <ChevronRight size={14} aria-hidden="true" />
            <span>{titulo}</span>
          </li>
        </ol>
      </nav>
      <div className="adm-pagina-cabecalho">
        <div>
          <h1 className="adm-titulo" tabIndex={-1} ref={h1}>{titulo}</h1>
          {descricao && <p className="adm-descricao">{descricao}</p>}
        </div>
        {acoes && <div className="adm-pagina-acoes">{acoes}</div>}
      </div>
      <AreaMensagens />
      {children}
    </div>
  );
}

export function Carregando({ texto = 'Carregando…' }) {
  return (
    <div className="adm-carregando" role="status">
      <Loader2 size={20} className="adm-giro" aria-hidden="true" />
      <span>{texto}</span>
    </div>
  );
}

export function Selo({ tipo = 'neutro', children }) {
  return <span className={`adm-selo adm-selo--${tipo}`}>{children}</span>;
}

export function Botao({ carregando, children, className = '', ...rest }) {
  return (
    <button type="button" className={className} {...rest} disabled={rest.disabled || carregando}>
      {carregando && <Loader2 size={16} className="adm-giro" aria-hidden="true" />}
      {children}
    </button>
  );
}
