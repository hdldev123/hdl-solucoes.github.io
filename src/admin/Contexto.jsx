import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { validarDocumento, secoesAlteradas } from '../cms/validar.js';
import { enviar, ler, mensagemDe } from './api.js';
import { igual } from './logica.js';

/* ---------------- Sessão ---------------- */

const SessaoContext = createContext(null);
export const SessaoProvider = SessaoContext.Provider;

export function useSessao() {
  const ctx = useContext(SessaoContext);
  if (!ctx) throw new Error('useSessao fora do SessaoProvider');
  return ctx;
}

/* ---------------- Mensagens (status / aviso / erro, como no Drupal) ---------------- */

const MensagensContext = createContext(null);
let proximoId = 0;

export function MensagensProvider({ children }) {
  const [mensagens, setMensagens] = useState([]);

  const remover = useCallback((id) => setMensagens((m) => m.filter((x) => x.id !== id)), []);
  const limpar = useCallback(() => setMensagens([]), []);
  const adicionar = useCallback((tipo, texto, extra = {}) => {
    const id = ++proximoId;
    setMensagens((m) => [...m.filter((x) => x.texto !== texto), { id, tipo, texto, ...extra }]);
    return id;
  }, []);

  const valor = useMemo(() => ({ mensagens, adicionar, remover, limpar }), [mensagens, adicionar, remover, limpar]);
  return <MensagensContext.Provider value={valor}>{children}</MensagensContext.Provider>;
}

export function useMensagens() {
  const ctx = useContext(MensagensContext);
  if (!ctx) throw new Error('useMensagens fora do MensagensProvider');
  return ctx;
}

/* ---------------- Documento (rascunho em edição) ---------------- */

const DocumentoContext = createContext(null);

export function useDocumento() {
  const ctx = useContext(DocumentoContext);
  if (!ctx) throw new Error('useDocumento fora do DocumentoProvider');
  return ctx;
}

const clonar = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

export function DocumentoProvider({ children }) {
  const { usuario } = useSessao();
  const { adicionar } = useMensagens();

  const [status, setStatus] = useState('carregando'); // carregando | pronto | erro
  const [erroCarga, setErroCarga] = useState('');
  const [base, setBase] = useState(null); // documento como está no servidor (rascunho ou publicado)
  const [editado, setEditado] = useState(null); // cópia em edição, todas as seções
  const [meta, setMeta] = useState({
    versao: 0, temRascunho: false, atualizadoEm: null, atualizadoPor: null, publicado: null,
  });
  const [docPublicado, setDocPublicado] = useState(null);
  const [errosServidor, setErrosServidor] = useState([]);
  const [conflito, setConflito] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  const editadoRef = useRef(null);
  editadoRef.current = editado;
  const metaRef = useRef(meta);
  metaRef.current = meta;

  const carregar = useCallback(async () => {
    const [r, pub] = await Promise.all([ler('rascunho'), ler('publico', { _: String(Date.now()) })]);
    if (!r.ok) {
      setErroCarga(mensagemDe(r, 'Não foi possível carregar o conteúdo.'));
      setStatus('erro');
      return false;
    }
    const d = r.dados;
    setBase(d.documento);
    setEditado(clonar(d.documento));
    setMeta({
      versao: d.versao ?? 0,
      temRascunho: Boolean(d.temRascunho),
      atualizadoEm: d.atualizadoEm ?? null,
      atualizadoPor: d.atualizadoPor ?? null,
      publicado: d.publicado ?? null,
    });
    setDocPublicado(pub.ok ? pub.dados.documento : (d.temRascunho ? null : d.documento));
    setErrosServidor([]);
    setConflito(null);
    setStatus('pronto');
    return true;
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const sujo = useMemo(() => base !== null && editado !== null && !igual(base, editado), [base, editado]);

  // Aviso ao fechar/recarregar a aba com alterações não salvas.
  useEffect(() => {
    if (!sujo) return undefined;
    const aviso = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [sujo]);

  const naoSalvas = useMemo(() => (base && editado ? secoesAlteradas(base, editado) : []), [base, editado]);
  const diferentesDoPublicado = useMemo(
    () => (docPublicado && editado ? secoesAlteradas(docPublicado, editado) : []),
    [docPublicado, editado],
  );

  const editarSecao = useCallback((secaoId, valor) => {
    setEditado((doc) => ({ ...doc, [secaoId]: valor }));
  }, []);

  const restaurarSecao = useCallback((secaoId) => {
    if (!docPublicado) return false;
    setEditado((doc) => ({ ...doc, [secaoId]: clonar(docPublicado[secaoId]) }));
    setErrosServidor([]);
    return true;
  }, [docPublicado]);

  /** Trata 409/422 de forma uniforme. Devolve o objeto de falha para a tela. */
  const falha = useCallback((r) => {
    if (r.status === 409) {
      const texto = mensagemDe(r, 'Outra pessoa salvou alterações antes de você.');
      setConflito(texto);
      return { ok: false, status: 409, mensagem: texto };
    }
    if (r.status === 422) {
      const erros = Array.isArray(r.dados?.erros) ? r.dados.erros : [];
      setErrosServidor(erros);
      return { ok: false, status: 422, mensagem: mensagemDe(r, 'Corrija os campos indicados.'), erros };
    }
    return { ok: false, status: r.status, mensagem: mensagemDe(r) };
  }, []);

  const salvar = useCallback(async (mensagem) => {
    const enviado = editadoRef.current;
    const v = validarDocumento(enviado);
    if (!v.ok) {
      return { ok: false, status: 0, mensagem: 'Corrija os campos indicados antes de salvar.', erros: v.erros };
    }
    setOcupado(true);
    setErrosServidor([]);
    const r = await enviar('rascunho', {
      documento: v.documento,
      versao: metaRef.current.versao,
      ...(mensagem ? { mensagem } : {}),
    });
    setOcupado(false);
    if (!r.ok) return falha(r);
    setBase(v.documento);
    if (editadoRef.current === enviado) setEditado(clonar(v.documento));
    setMeta((m) => ({
      ...m,
      versao: r.dados.versao,
      temRascunho: true,
      atualizadoEm: r.dados.atualizadoEm ?? new Date().toISOString(),
      atualizadoPor: usuario.nome || usuario.email,
    }));
    return { ok: true, revisao: r.dados.revisao };
  }, [falha, usuario]);

  const publicar = useCallback(async (mensagem) => {
    const corpo = { versao: metaRef.current.versao, ...(mensagem ? { mensagem } : {}) };
    const alterado = !igual(base, editadoRef.current);
    if (alterado) {
      const v = validarDocumento(editadoRef.current);
      if (!v.ok) {
        return { ok: false, status: 0, mensagem: 'Corrija os campos indicados antes de publicar.', erros: v.erros };
      }
      corpo.documento = v.documento;
    }
    setOcupado(true);
    setErrosServidor([]);
    const r = await enviar('publicar', corpo);
    setOcupado(false);
    if (!r.ok) return falha(r);
    await carregar();
    return { ok: true, revisao: r.dados.revisao, publicadoEm: r.dados.publicadoEm };
  }, [base, carregar, falha]);

  const descartar = useCallback(async () => {
    setOcupado(true);
    const r = await enviar('descartar', { versao: metaRef.current.versao });
    setOcupado(false);
    if (!r.ok) return falha(r);
    await carregar();
    return { ok: true };
  }, [carregar, falha]);

  const recarregar = useCallback(async () => {
    const ok = await carregar();
    if (ok) adicionar('status', 'Conteúdo recarregado do servidor.');
    return ok;
  }, [carregar, adicionar]);

  const valor = useMemo(() => ({
    status,
    erroCarga,
    editado,
    base,
    docPublicado,
    ...meta,
    sujo,
    naoSalvas,
    diferentesDoPublicado,
    errosServidor,
    limparErrosServidor: () => setErrosServidor([]),
    conflito,
    ocupado,
    editarSecao,
    restaurarSecao,
    salvar,
    publicar,
    descartar,
    recarregar,
  }), [status, erroCarga, editado, base, docPublicado, meta, sujo, naoSalvas, diferentesDoPublicado,
    errosServidor, conflito, ocupado, editarSecao, restaurarSecao, salvar, publicar, descartar, recarregar]);

  return <DocumentoContext.Provider value={valor}>{children}</DocumentoContext.Provider>;
}
