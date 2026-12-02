import { useRef, useState } from 'react';
import { CheckCircle2, Info, Loader2, Mail } from 'lucide-react';
import { assinarNewsletter, cancelarNewsletter, pedirLinkPreferencias } from '../api.js';

export const MSG_SUCESSO = 'Quase lá! Enviamos um link de confirmação para seu e-mail.';
export const MSG_CANCELAR = 'Se o endereço estiver inscrito, enviamos um link para confirmar o cancelamento.';
export const MSG_PREFERENCIAS = 'Se o endereço estiver inscrito, enviamos um link para você gerenciar seus e-mails.';
const MSG_ERRO = 'Não foi possível assinar agora.';
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const ACOES = {
  assinar: { chamar: assinarNewsletter, ok: MSG_SUCESSO },
  cancelar: { chamar: cancelarNewsletter, ok: MSG_CANCELAR },
  preferencias: { chamar: pedirLinkPreferencias, ok: MSG_PREFERENCIAS },
};

/** `preferencias` só é enviado ao assinar. */
export function useFormulario(acao, preferencias) {
  const montadoEm = useRef(Date.now());
  const campoRef = useRef(null);
  const [email, setEmail] = useState('');
  const [estado, setEstado] = useState('ocioso'); // ocioso | enviando | sucesso | erro
  const [mensagem, setMensagem] = useState('');

  const enviar = async (e) => {
    e.preventDefault();
    if (estado === 'enviando') return;
    const valor = email.trim();
    if (!EMAIL_OK.test(valor) || valor.length > 254) {
      setEstado('erro');
      setMensagem('Informe um e-mail válido, como nome@exemplo.com.');
      campoRef.current?.focus();
      return;
    }
    setEstado('enviando');
    setMensagem('');
    const site = e.currentTarget.elements.site?.value || '';
    const { chamar, ok } = ACOES[acao] || ACOES.assinar;
    const r = await chamar({
      email: valor,
      site,
      tempo: Date.now() - montadoEm.current,
      ...(acao === 'assinar' && preferencias ? { preferencias } : {}),
    });
    if (r.ok) {
      setEstado('sucesso');
      setMensagem(acao === 'preferencias' && r.dados?.mensagem ? r.dados.mensagem : ok);
    } else {
      setEstado('erro');
      // Sem rede ou sem /api (dev): mensagem amigável; senão, a mensagem da API.
      setMensagem(r.status === 0 || r.status === 404 || !r.erro ? MSG_ERRO : r.erro);
    }
  };

  return { email, setEmail, estado, mensagem, enviar, campoRef };
}

export function Campos({ acao, form, idCampo, idMsg, rotuloBotao }) {
  const { email, setEmail, estado, enviar, campoRef } = form;
  const enviando = estado === 'enviando';
  return (
    <form className="nl-form" onSubmit={enviar} noValidate>
      <div className="nl-campo">
        <label className="sr-only" htmlFor={idCampo}>E-mail</label>
        <Mail size={18} aria-hidden="true" />
        <input
          ref={campoRef}
          id={idCampo}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          spellCheck="false"
          autoCapitalize="none"
          placeholder="seu@email.com…"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={estado === 'erro' ? 'true' : undefined}
          aria-describedby={idMsg}
          readOnly={enviando}
        />
      </div>
      {/* honeypot: invisível para pessoas */}
      <div className="nl-armadilha" aria-hidden="true">
        <label>Site <input type="text" name="site" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
      </div>
      <button type="submit" className="nl-botao" disabled={enviando} data-acao={acao}>
        {enviando ? <Loader2 className="girar" size={17} aria-hidden="true" /> : null}
        <span>{rotuloBotao}{enviando ? '…' : ''}</span>
      </button>
    </form>
  );
}

export function Mensagem({ id, estado, mensagem }) {
  return (
    <p
      id={id}
      className={`nl-msg${estado === 'erro' ? ' nl-msg-erro' : ''}${estado === 'sucesso' ? ' nl-msg-ok' : ''}`}
      role={estado === 'erro' ? 'alert' : 'status'}
      aria-live="polite"
    >
      {mensagem ? (
        <>
          {estado === 'sucesso' ? <CheckCircle2 size={16} aria-hidden="true" /> : <Info size={16} aria-hidden="true" />}
          <span>{mensagem}</span>
        </>
      ) : null}
    </p>
  );
}
