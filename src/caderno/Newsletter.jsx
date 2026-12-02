import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, Info, Mail, X } from 'lucide-react';
import { salvarPreferencias } from './api.js';
import { ASSUNTOS, IDS_ASSUNTOS, NIVEL_PADRAO, normalizarPreferencias } from './relevancia.js';
import { AvisoRestrito, BarraNivel, MapaSemana, SeletorAssuntos, usePostsIndice } from './newsletter/Filtro.jsx';
import { Campos, Mensagem, useFormulario } from './newsletter/Formulario.jsx';
import PainelPreferencias, { PedirLink } from './newsletter/PainelPreferencias.jsx';
import '../estilos/newsletter.css';

const PADRAO = { nivel: NIVEL_PADRAO, assuntos: IDS_ASSUNTOS, mensal: true };

function Cadastro({ acao, base }) {
  const [nivel, setNivel] = useState(NIVEL_PADRAO);
  const [assuntos, setAssuntos] = useState(IDS_ASSUNTOS);
  const [mensal, setMensal] = useState(true);
  const [afinando, setAfinando] = useState(false);
  const posts = usePostsIndice();
  const prefs = useMemo(() => ({ nivel, assuntos, mensal }), [nivel, assuntos, mensal]);
  const form = useFormulario('assinar', prefs);
  const idAssuntos = `${base}-assuntos`;

  if (form.estado === 'sucesso') {
    return <Mensagem id={`${base}-msg`} estado={form.estado} mensagem={form.mensagem} />;
  }
  return (
    <>
      <BarraNivel nivel={nivel} onChange={setNivel} />
      <MapaSemana posts={posts} prefs={prefs} />
      <AvisoRestrito posts={posts} prefs={prefs} mensal={mensal} onMensal={setMensal} />
      <div className="nl-afinar">
        <button
          type="button"
          className="nl-link-botao"
          aria-expanded={afinando}
          aria-controls={idAssuntos}
          onClick={() => setAfinando((v) => !v)}
        >
          Afinar por assunto (opcional)
          <ChevronDown size={16} aria-hidden="true" className={afinando ? 'nl-gira' : ''} />
        </button>
        <div id={idAssuntos} hidden={!afinando}>
          <SeletorAssuntos assuntos={assuntos} onChange={setAssuntos} />
          {assuntos.length < IDS_ASSUNTOS.length ? (
            <p className="nl-painel-ajuda">Só {assuntos.map((a) => ASSUNTOS[a]).join(', ')}.</p>
          ) : null}
        </div>
      </div>
      <Campos acao={acao} form={form} idCampo={`${base}-email`} idMsg={`${base}-msg`} rotuloBotao="Assinar" />
      <Mensagem id={`${base}-msg`} estado={form.estado} mensagem={form.mensagem} />
    </>
  );
}

function Cancelamento({ base }) {
  const form = useFormulario('cancelar');
  return (
    <>
      {form.estado === 'sucesso' ? null : (
        <Campos acao="cancelar" form={form} idCampo={`${base}-email`} idMsg={`${base}-msg`} rotuloBotao="Cancelar inscrição" />
      )}
      <Mensagem id={`${base}-msg`} estado={form.estado} mensagem={form.mensagem} />
    </>
  );
}

function Compacta({ base }) {
  const form = useFormulario('assinar', PADRAO);
  return (
    <aside className="nl nl-compacta" aria-labelledby={`${base}-t`}>
      <span className="nl-icone" aria-hidden="true"><Mail size={20} /></span>
      <div className="nl-texto">
        <h3 id={`${base}-t`}>Receba o Caderno HDL no seu e-mail</h3>
        <p>Só o que passar do seu filtro, no máximo um e-mail por dia. Você ajusta depois de confirmar.</p>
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

export default function Newsletter({ variante = 'cartao', acao = 'assinar' }) {
  const base = useId();
  const cancelando = acao === 'cancelar';

  if (variante === 'compacta') return <Compacta base={base} />;

  return (
    <aside className={`nl nl-cartao${cancelando ? ' nl-cancelar' : ' nl-assinar'}`} aria-labelledby={`${base}-t`}>
      <span className="nl-pixels" aria-hidden="true" />
      <div className="nl-texto">
        <span className="nl-icone" aria-hidden="true"><Mail size={22} /></span>
        <h2 id={`${base}-t`}>{cancelando ? 'Cancelar inscrição' : 'Receba só o que importa, no seu e-mail'}</h2>
        <p>
          {cancelando
            ? 'Informe o e-mail da inscrição e enviaremos um link para confirmar o cancelamento.'
            : 'Escolha o nível de importância e veja quantos e-mails teria recebido. Sem cota: só escrevemos quando algo passa do seu filtro.'}
        </p>
        {cancelando ? null : (
          <>
            <p>No máximo um e-mail por dia, às 7h, só com o que passa do seu filtro. Grátis, cancele quando quiser.</p>
            <ul className="nl-apoio">
              <li>Semana fraca, nenhum e-mail</li>
              <li>“Isso não me interessou” em cada notícia ajusta o filtro</li>
              <li>Pausar por 2 semanas em vez de cancelar</li>
            </ul>
          </>
        )}
      </div>
      <div className="nl-acao">
        {cancelando ? <Cancelamento base={base} /> : <Cadastro acao={acao} base={base} />}
        <p className="nl-lgpd">Usamos seu e-mail só para enviar o Caderno. Você pode cancelar a qualquer momento.</p>
      </div>
    </aside>
  );
}

/* ---------- Retorno dos links do e-mail ---------- */

const BANNERS = {
  confirmada: {
    tipo: 'ok',
    texto: 'Inscrição confirmada! Você só recebe o que passar do seu filtro, no máximo um e-mail por dia, às 7h.',
  },
  cancelada: { tipo: 'ok', texto: 'Inscrição cancelada. Você não receberá mais o Caderno HDL por e-mail.' },
  expirada: { tipo: 'aviso', texto: 'Este link expirou. Peça um novo e-mail de confirmação abaixo.' },
  erro: { tipo: 'aviso', texto: 'Não foi possível validar o link. Tente assinar novamente.' },
};

const PARAMS = ['newsletter', 't', 'acao'];

function lerParametros() {
  try {
    const p = new URLSearchParams(window.location.search);
    const t = p.get('t') || '';
    const acao = p.get('acao');
    return { param: p.get('newsletter'), t: t.length <= 2000 ? t : '', acao: acao === 'pausar' || acao === 'cancelar' ? acao : null };
  } catch {
    return { param: null, t: '', acao: null };
  }
}

function Banner({ tipo, fechar, children }) {
  return (
    <div className={`nl-banner nl-banner-${tipo}`} role="status">
      {tipo === 'ok' ? <CheckCircle2 size={20} aria-hidden="true" /> : <Info size={20} aria-hidden="true" />}
      <div className="nl-banner-corpo">{children}</div>
      {fechar ? (
        <button type="button" className="nl-fechar" aria-label="Fechar aviso" onClick={fechar}>
          <X size={18} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

/** "Isso não me interessou" vindo do e-mail: registra ao abrir (scanners de e-mail não executam JS). */
function Desinteresse({ t, abrirPainel, fechar }) {
  const [res, setRes] = useState({ estado: 'carregando' });
  const feito = useRef(false);

  useEffect(() => {
    if (feito.current) return;
    feito.current = true;
    salvarPreferencias({ t, acao: 'desinteresse' }).then((r) => {
      if (!r.ok) { setRes({ estado: 'erro', erro: r.erro }); return; }
      setRes({ estado: 'ok', ...r.dados });
    });
  }, [t]);

  const desfazer = async () => {
    const p = normalizarPreferencias(res.preferencias);
    // O backend mescla `desinteresse` por assunto: 0 zera o contador deste assunto.
    const r = await salvarPreferencias({
      t: res.t || t,
      acao: 'salvar',
      preferencias: { nivel: p.nivel, assuntos: [...p.assuntos, res.assunto], mensal: p.mensal, desinteresse: { ...p.desinteresse, [res.assunto]: 0 } },
    });
    setRes((a) => (r.ok
      ? { ...a, estado: 'desfeito', t: r.dados.t || a.t }
      : { ...a, falhaDesfazer: r.erro || 'Não foi possível desfazer agora.' }));
  };

  const nome = ASSUNTOS[res.assunto] || 'Esse assunto';
  const tokenNovo = res.t || t;

  if (res.estado === 'carregando') {
    return <Banner tipo="ok"><p>Anotando seu feedback…</p></Banner>;
  }
  if (res.estado === 'erro') {
    return (
      <Banner tipo="aviso" fechar={fechar}>
        <p>{res.erro || 'Não foi possível registrar agora.'} Você pode ajustar o filtro nas suas preferências.</p>
      </Banner>
    );
  }
  if (res.estado === 'desfeito') {
    return (
      <Banner tipo="ok" fechar={fechar}>
        <p>Desfeito: {nome} voltou aos seus e-mails.</p>
        <button type="button" className="nl-link-botao" onClick={() => abrirPainel(tokenNovo)}>Ajustar preferências</button>
      </Banner>
    );
  }
  return (
    <Banner tipo="ok" fechar={fechar}>
      <p>
        {res.removeu ? `Pronto: ${nome} saiu dos seus e-mails.` : `Anotado. ${nome} vai pesar menos no seu filtro.`}
      </p>
      {res.falhaDesfazer ? <p className="nl-msg-erro" role="alert">{res.falhaDesfazer}</p> : null}
      {res.removeu
        ? <button type="button" className="nl-link-botao" onClick={desfazer}>Desfazer</button>
        : <button type="button" className="nl-link-botao" onClick={() => abrirPainel(tokenNovo)}>Ajustar preferências</button>}
    </Banner>
  );
}

/** Lê ?newsletter=, t e acao uma vez, limpa a URL e mostra o banner, o painel ou o formulário certo. */
export function RetornoNewsletter() {
  const [{ param, t, acao }] = useState(lerParametros);
  const [aberto, setAberto] = useState(Boolean(param));
  const [painel, setPainel] = useState(
    param === 'preferencias' && t ? { t, foco: acao } : null,
  );
  const topo = useRef(null);

  useEffect(() => {
    if (!param) return;
    const p = new URLSearchParams(window.location.search);
    PARAMS.forEach((k) => p.delete(k));
    const qs = p.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
  }, [param]);

  const abrirPainel = (token) => {
    setPainel({ t: token, foco: null });
    setTimeout(() => topo.current?.scrollIntoView?.({ block: 'start' }), 0);
  };

  const conhecido = ['cancelar', 'preferencias', 'desinteresse'].includes(param) || Boolean(BANNERS[param]);
  if (!param || !conhecido || !aberto) return null;
  const fechar = () => setAberto(false);

  let corpo;
  if (painel) {
    corpo = <PainelPreferencias key={painel.t} t={painel.t} foco={painel.foco} />;
  } else if (param === 'cancelar') {
    corpo = <Newsletter acao="cancelar" />;
  } else if (param === 'preferencias') {
    corpo = <PedirLink />;
  } else if (param === 'desinteresse') {
    corpo = t
      ? <Desinteresse t={t} abrirPainel={abrirPainel} fechar={fechar} />
      : <PedirLink />;
  } else {
    const b = BANNERS[param];
    corpo = (
      <Banner tipo={b.tipo} fechar={fechar}>
        <p>{b.texto}</p>
        {param === 'confirmada' && t
          ? <button type="button" className="nl-link-botao" onClick={() => abrirPainel(t)}>Ajustar preferências</button>
          : null}
      </Banner>
    );
  }

  return (
    <div className="nl-retorno" ref={topo}>
      {corpo}
    </div>
  );
}
