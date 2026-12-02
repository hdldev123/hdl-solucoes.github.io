import { useDocumento, useMensagens } from './Contexto.jsx';
import { linhasDeErros } from './logica.js';

const URL_PREVIA = '/?cms-previa=1';

/** Ações do documento com confirmações e mensagens, compartilhadas pelo painel e pelo editor. */
export function useAcoes() {
  const doc = useDocumento();
  const { adicionar } = useMensagens();

  const relatar = (r) => {
    if (r.ok || r.status === 409) return; // 409 aparece na área de mensagens (com "Recarregar")
    if (r.erros?.length) adicionar('erro', [r.mensagem, ...linhasDeErros(r.erros)]);
    else adicionar('erro', r.mensagem);
  };

  const salvar = async (mensagem) => {
    const r = await doc.salvar(mensagem);
    if (r.ok) adicionar('status', 'Rascunho salvo. O site ainda mostra a versão publicada.');
    else relatar(r);
    return r;
  };

  const publicar = async (mensagem) => {
    const r = await doc.publicar(mensagem);
    if (r.ok) adicionar('status', 'Publicado. O site mostra a mudança em até 30 segundos (cache da CDN).');
    else relatar(r);
    return r;
  };

  const descartar = async () => {
    const r = await doc.descartar();
    if (r.ok) adicionar('status', 'Rascunho descartado. O painel voltou à versão publicada.');
    else relatar(r);
    return r;
  };

  /** Abre a prévia em nova aba, salvando antes se houver alterações (a prévia lê o rascunho salvo). */
  const previa = async () => {
    const aba = window.open('about:blank', '_blank');
    if (doc.sujo) {
      const r = await salvar('');
      if (!r.ok) { aba?.close(); return r; }
    }
    if (aba) aba.location.href = URL_PREVIA;
    else window.open(URL_PREVIA, '_blank');
    return { ok: true };
  };

  return { salvar, publicar, descartar, previa };
}
