import { useEffect, useId, useRef, useState } from 'react';
import { CheckCircle2, Info, Loader2, Settings2 } from 'lucide-react';
import { lerPreferencias, salvarPreferencias } from '../api.js';
import {
  ASSUNTOS, LIMITE_DESINTERESSE, PAUSA_DIAS, normalizarPreferencias, pausado,
} from '../relevancia.js';
import { AvisoRestrito, BarraNivel, MapaSemana, SeletorAssuntos, usePostsIndice } from './Filtro.jsx';
import { Campos, Mensagem, useFormulario } from './Formulario.jsx';

const MSG_FALHA = 'Não foi possível concluir agora. Tente de novo em instantes.';

function mascarar(email = '') {
  if (email.includes('*')) return email;
  const [local, dominio] = email.split('@');
  if (!dominio) return email;
  return `${local.slice(0, 2)}${'*'.repeat(Math.max(3, Math.min(6, local.length - 2)))}@${dominio}`;
}

const dataCurta = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');

/** Formulário "Gerencie seus e-mails": pede um link novo para o endereço informado. */
export function PedirLink({ titulo = 'Gerencie seus e-mails', texto, aviso }) {
  const form = useFormulario('preferencias');
  const base = useId();
  return (
    <section className="nl nl-cartao nl-cancelar" aria-labelledby={`${base}-t`}>
      <span className="nl-pixels" aria-hidden="true" />
      <div className="nl-texto">
        <span className="nl-icone" aria-hidden="true"><Settings2 size={22} /></span>
        <h2 id={`${base}-t`}>{titulo}</h2>
        {aviso ? <p className="nl-aviso-texto" role="alert">{aviso}</p> : null}
        <p>{texto || 'Informe o e-mail da inscrição e enviaremos um link para ajustar, pausar ou cancelar.'}</p>
      </div>
      <div className="nl-acao">
        {form.estado === 'sucesso' ? null : (
          <Campos acao="preferencias" form={form} idCampo={`${base}-email`} idMsg={`${base}-msg`} rotuloBotao="Enviar link" />
        )}
        <Mensagem id={`${base}-msg`} estado={form.estado} mensagem={form.mensagem} />
      </div>
    </section>
  );
}

function Interruptor({ ligado, onChange, rotulo, descricao }) {
  const id = useId();
  return (
    <div className="nl-interruptor">
      <div>
        <span id={`${id}-r`} className="nl-sub">{rotulo}</span>
        <p id={`${id}-d`}>{descricao}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={ligado}
        aria-labelledby={`${id}-r`}
        aria-describedby={`${id}-d`}
        className="nl-switch"
        onClick={() => onChange(!ligado)}
      >
        <span className="nl-switch-bola" aria-hidden="true" />
        <span className="nl-switch-txt" aria-hidden="true">{ligado ? 'Ligado' : 'Desligado'}</span>
      </button>
    </div>
  );
}

/** Área do assinante. `foco`: 'pausar' | 'cancelar' | null (vindo do link do e-mail). */
export default function PainelPreferencias({ t, foco = null }) {
  const [carga, setCarga] = useState({ estado: 'carregando' }); // carregando | pronto | erro | cancelado
  const [email, setEmail] = useState('');
  const [salvas, setSalvas] = useState(null); // preferências conhecidas pelo servidor
  const [prefs, setPrefs] = useState(null); // edição local
  const [token, setToken] = useState(t);
  const [salvo, setSalvo] = useState('ocioso'); // ocioso | salvando | salvo | erro
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirmaPausa, setConfirmaPausa] = useState(foco === 'pausar');
  const [confirmaCancelar, setConfirmaCancelar] = useState(foco === 'cancelar');
  const posts = usePostsIndice();
  const titulo = useRef(null);
  const pausaRef = useRef(null);
  const cancelarRef = useRef(null);
  const base = useId();

  useEffect(() => {
    let cancelado = false;
    lerPreferencias(t).then((r) => {
      if (cancelado) return;
      if (!r.ok) { setCarga({ estado: 'erro', status: r.status, erro: r.erro }); return; }
      if (r.dados.inscrito === false) {
        setCarga({ estado: 'erro', status: 409, erro: 'Este e-mail não está inscrito no Caderno HDL.' });
        return;
      }
      const p = normalizarPreferencias(r.dados.preferencias);
      setEmail(r.dados.email || '');
      setSalvas(p);
      setPrefs(p);
      setCarga({ estado: 'pronto' });
    });
    return () => { cancelado = true; };
  }, [t]);

  // Foco: título do painel, ou o bloco pedido pelo link do e-mail.
  useEffect(() => {
    if (carga.estado !== 'pronto') return;
    const alvo = foco === 'pausar' ? pausaRef.current : foco === 'cancelar' ? cancelarRef.current : titulo.current;
    alvo?.focus();
    alvo?.scrollIntoView?.({ block: 'center', behavior: 'auto' });
  }, [carga.estado, foco]);

  const sujo = Boolean(prefs && salvas
    && (prefs.nivel !== salvas.nivel || prefs.mensal !== salvas.mensal || prefs.assuntos.join() !== salvas.assuntos.join()));

  useEffect(() => {
    if (!sujo) return undefined;
    const aoSair = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', aoSair);
    return () => window.removeEventListener('beforeunload', aoSair);
  }, [sujo]);

  const mudar = (parte) => { setPrefs((p) => ({ ...p, ...parte })); setSalvo('ocioso'); };

  const aplicar = (r) => {
    const p = normalizarPreferencias(r.dados.preferencias || {});
    setSalvas(p);
    setPrefs(p);
    if (r.dados.t) setToken(r.dados.t);
  };

  const chamar = async (acao, preferencias) => {
    const r = await salvarPreferencias({ t: token, acao, preferencias });
    if (!r.ok && (r.status === 401 || r.status === 410 || r.status === 409)) {
      setCarga({ estado: 'erro', status: r.status, erro: r.status === 409 ? 'Este e-mail não está inscrito no Caderno HDL.' : r.erro });
    }
    return r;
  };

  const salvar = async () => {
    if (salvo === 'salvando') return;
    setSalvo('salvando');
    const r = await chamar('salvar', { nivel: prefs.nivel, assuntos: prefs.assuntos, mensal: prefs.mensal, desinteresse: prefs.desinteresse });
    if (r.ok) { aplicar(r); setSalvo('salvo'); } else setSalvo('erro');
  };

  const acaoSimples = async (acao, depois) => {
    setOcupado(true);
    setAviso('');
    const r = await chamar(acao);
    setOcupado(false);
    if (!r.ok) { setAviso(r.erro || MSG_FALHA); return; }
    depois(r);
  };

  const pausar = () => acaoSimples('pausar', (r) => {
    // `pausar`/`retomar` não mexem no resto: só absorvemos a pausa.
    const p = normalizarPreferencias(r.dados.preferencias || {});
    setSalvas((s) => ({ ...s, pausaAte: p.pausaAte }));
    setPrefs((s) => ({ ...s, pausaAte: p.pausaAte }));
    if (r.dados.t) setToken(r.dados.t);
    setConfirmaPausa(false);
  });

  const retomar = () => acaoSimples('retomar', (r) => {
    setSalvas((s) => ({ ...s, pausaAte: '' }));
    setPrefs((s) => ({ ...s, pausaAte: '' }));
    if (r.dados.t) setToken(r.dados.t);
  });

  const cancelar = () => acaoSimples('cancelar', () => setCarga({ estado: 'cancelado' }));

  const desfazer = async (id) => {
    setOcupado(true);
    setAviso('');
    // O backend mescla `desinteresse` por assunto: 0 zera o contador deste assunto.
    const r = await chamar('salvar', {
      nivel: salvas.nivel,
      assuntos: [...salvas.assuntos, id],
      mensal: salvas.mensal,
      desinteresse: { ...salvas.desinteresse, [id]: 0 },
    });
    setOcupado(false);
    if (!r.ok) { setAviso(r.erro || MSG_FALHA); return; }
    // Mantém edições locais não salvas, atualizando só o que o desfazer tocou.
    const novo = normalizarPreferencias(r.dados.preferencias || {});
    setSalvas(novo);
    setPrefs((p) => ({ ...p, assuntos: p.assuntos.includes(id) ? p.assuntos : [...p.assuntos, id], desinteresse: novo.desinteresse }));
    if (r.dados.t) setToken(r.dados.t);
  };

  if (carga.estado === 'carregando') {
    return (
      <section className="nl nl-painel" aria-busy="true" aria-label="Preferências de e-mail">
        <p className="nl-carregando" role="status"><Loader2 className="girar" size={18} aria-hidden="true" /> Carregando suas preferências…</p>
      </section>
    );
  }

  if (carga.estado === 'erro') {
    const expirado = carga.status === 410;
    const inscrito = carga.status === 409;
    return (
      <PedirLink
        titulo={inscrito ? 'Você não está inscrito' : expirado ? 'Este link expirou' : 'Link inválido'}
        aviso={carga.erro || MSG_FALHA}
        texto={inscrito
          ? 'Se foi engano, assine de novo pelo formulário do Caderno. Ou peça um novo link para outro e-mail.'
          : 'Informe o e-mail da inscrição e enviaremos um link novo.'}
      />
    );
  }

  if (carga.estado === 'cancelado') {
    return (
      <section className="nl nl-painel" aria-labelledby={`${base}-t`}>
        <h2 id={`${base}-t`} ref={(el) => el?.focus()} tabIndex={-1}>Inscrição cancelada</h2>
        <p className="nl-painel-ajuda" role="status">Você não receberá mais e-mails do Caderno HDL. Se mudar de ideia, é só assinar de novo.</p>
      </section>
    );
  }

  const emPausa = pausado(salvas);
  const aprendidos = Object.entries(salvas.desinteresse)
    .filter(([id, n]) => n >= LIMITE_DESINTERESSE && ASSUNTOS[id] && !salvas.assuntos.includes(id));

  return (
    <section className="nl nl-painel" aria-labelledby={`${base}-t`}>
      <header className="nl-painel-topo">
        <span className="nl-icone" aria-hidden="true"><Settings2 size={22} /></span>
        <div>
          <h2 id={`${base}-t`} ref={titulo} tabIndex={-1}>Suas preferências de e-mail</h2>
          <p className="nl-painel-email">{mascarar(email)}</p>
        </div>
      </header>

      <div className="nl-bloco">
        <h3 className="nl-sub">Nível de importância</h3>
        <BarraNivel nivel={prefs.nivel} onChange={(nivel) => mudar({ nivel })} />
        <MapaSemana posts={posts} prefs={prefs} />
        <AvisoRestrito posts={posts} prefs={prefs} mensal={prefs.mensal} onMensal={(mensal) => mudar({ mensal })} />
      </div>

      <div className="nl-bloco">
        <h3 className="nl-sub">Assuntos</h3>
        <SeletorAssuntos assuntos={prefs.assuntos} onChange={(assuntos) => mudar({ assuntos })} />
        <p className="nl-painel-ajuda">Pelo menos um assunto fica sempre marcado.</p>
      </div>

      <div className="nl-bloco">
        <Interruptor
          ligado={prefs.mensal}
          onChange={(mensal) => mudar({ mensal })}
          rotulo="Resumo mensal"
          descricao="Um e-mail por mês com os destaques, mesmo se o filtro deixar passar pouca coisa."
        />
      </div>

      {aprendidos.length ? (
        <div className="nl-bloco">
          <h3 className="nl-sub">O filtro aprendeu com você</h3>
          <ul className="nl-aprendeu">
            {aprendidos.map(([id, n]) => (
              <li key={id}>
                <span>{ASSUNTOS[id]} aparece menos depois de {n} cliques em “Isso não me interessou”.</span>
                <button type="button" className="nl-link-botao" disabled={ocupado} onClick={() => desfazer(id)}>
                  Desfazer<span className="sr-only"> para {ASSUNTOS[id]}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="nl-salvar">
        <button type="button" className="nl-botao" onClick={salvar} disabled={salvo === 'salvando'}>
          {salvo === 'salvando' ? <Loader2 className="girar" size={17} aria-hidden="true" /> : null}
          <span>Salvar preferências{salvo === 'salvando' ? '…' : ''}</span>
        </button>
        <p
          className={`nl-msg${salvo === 'erro' ? ' nl-msg-erro' : ''}${salvo === 'salvo' ? ' nl-msg-ok' : ''}`}
          role={salvo === 'erro' ? 'alert' : 'status'}
          aria-live="polite"
        >
          {salvo === 'salvo' ? <><CheckCircle2 size={16} aria-hidden="true" /><span>Preferências salvas.</span></> : null}
          {salvo === 'erro' ? <><Info size={16} aria-hidden="true" /><span>Não foi possível salvar. Tente de novo.</span></> : null}
          {sujo && salvo === 'ocioso' ? <span className="nl-pendente">Alterações não salvas.</span> : null}
        </p>
      </div>

      <div className="nl-bloco nl-zona-sensivel">
        <div className={`nl-pausa${foco === 'pausar' ? ' nl-realce' : ''}`}>
          {emPausa ? (
            <>
              <p className="nl-sub">Pausado até {dataCurta(salvas.pausaAte)}</p>
              <button type="button" className="nl-botao-sec" disabled={ocupado} onClick={retomar}>Retomar agora</button>
            </>
          ) : confirmaPausa ? (
            <>
              <p className="nl-sub" ref={pausaRef} tabIndex={-1}>Pausar por {PAUSA_DIAS / 7} semanas?</p>
              <p className="nl-painel-ajuda">Você não recebe nenhum e-mail durante esse período e volta sozinho depois.</p>
              <div className="nl-acoes">
                <button type="button" className="nl-botao" disabled={ocupado} onClick={pausar}>Pausar</button>
                <button type="button" className="nl-botao-sec" onClick={() => setConfirmaPausa(false)}>Agora não</button>
              </div>
            </>
          ) : (
            <button type="button" className="nl-botao-sec" disabled={ocupado} onClick={pausar}>Pausar por {PAUSA_DIAS / 7} semanas</button>
          )}
        </div>

        <div className="nl-cancelar-bloco">
          {confirmaCancelar ? (
            <>
              <p className="nl-sub" ref={cancelarRef} tabIndex={-1}>Cancelar a assinatura?</p>
              <p className="nl-painel-ajuda">Você deixa de receber o Caderno HDL. Prefere só um respiro? Pause em vez de cancelar.</p>
              <div className="nl-acoes">
                <button type="button" className="nl-botao-perigo" disabled={ocupado} onClick={cancelar}>Sim, cancelar</button>
                <button type="button" className="nl-botao-sec" onClick={() => setConfirmaCancelar(false)}>Manter inscrição</button>
              </div>
            </>
          ) : (
            <button type="button" className="nl-link-botao nl-link-perigo" onClick={() => setConfirmaCancelar(true)}>Cancelar assinatura…</button>
          )}
        </div>
        <p className="nl-msg nl-msg-erro" role="alert" aria-live="assertive">{aviso}</p>
      </div>
    </section>
  );
}
