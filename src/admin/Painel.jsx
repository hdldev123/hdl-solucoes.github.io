import { useCallback, useEffect, useMemo, useState } from 'react';
import '../estilos/tokens.css';
import '../estilos/admin.css';
import { definirAoPerderSessao, enviar, ler, mensagemDe } from './api.js';
import { DocumentoProvider, MensagensProvider, SessaoProvider } from './Contexto.jsx';
import Shell from './Shell.jsx';
import { TelaEntrar, TelaErroCarga, TelaInstalar } from './telas/Acesso.jsx';
import { Carregando, Mensagem } from './ui.jsx';

/** Título da aba e meta robots noindex enquanto o painel está aberto. */
function useCabecalhoDoPainel() {
  useEffect(() => {
    const tituloAnterior = document.title;
    document.title = 'Painel · HDL Soluções';
    let meta = document.querySelector('meta[name="robots"]');
    const criada = !meta;
    const conteudoAnterior = meta?.getAttribute('content');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'robots');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', 'noindex');
    return () => {
      document.title = tituloAnterior;
      if (criada) meta.remove();
      else if (conteudoAnterior !== null) meta.setAttribute('content', conteudoAnterior);
    };
  }, []);
}

export default function Painel() {
  useCabecalhoDoPainel();
  const [fase, setFase] = useState({ tipo: 'carregando' });

  const carregarSessao = useCallback(async () => {
    setFase({ tipo: 'carregando' });
    const r = await ler('sessao');
    if (r.ok) {
      setFase({ tipo: 'logado', usuario: r.dados.usuario, midia: Boolean(r.dados.midia) });
    } else if (r.status === 401) {
      setFase({ tipo: r.dados?.configurado ? 'entrar' : 'instalar' });
    } else {
      setFase({ tipo: 'erro', mensagem: mensagemDe(r, 'Não foi possível abrir o painel.') });
    }
  }, []);

  useEffect(() => { carregarSessao(); }, [carregarSessao]);

  // Qualquer rota autenticada que devolva 401 volta ao login.
  useEffect(() => {
    definirAoPerderSessao(() => setFase((f) => (f.tipo === 'logado' ? { tipo: 'entrar', aviso: 'Sua sessão expirou. Entre novamente.' } : f)));
    return () => definirAoPerderSessao(null);
  }, []);

  const sair = useCallback(async () => {
    await enviar('sair');
    window.location.hash = '#/';
    setFase({ tipo: 'entrar' });
  }, []);

  const aoEntrar = useCallback(async () => {
    // Busca a sessão completa (permissões, mídia) depois do login/instalação.
    await carregarSessao();
  }, [carregarSessao]);

  const sessao = useMemo(() => {
    if (fase.tipo !== 'logado') return null;
    const permissoes = fase.usuario.permissoes || [];
    return {
      usuario: fase.usuario,
      midia: fase.midia,
      pode: (p) => permissoes.includes(p),
      sair,
    };
  }, [fase, sair]);

  if (fase.tipo === 'carregando') {
    return <div className="adm-tela-cheia"><Carregando texto="Abrindo o painel…" /></div>;
  }
  if (fase.tipo === 'erro') return <TelaErroCarga mensagem={fase.mensagem} aoTentar={carregarSessao} />;
  if (fase.tipo === 'instalar') return <TelaInstalar aoEntrar={aoEntrar} />;
  if (fase.tipo === 'entrar') {
    return (
      <>
        {fase.aviso && <div className="adm-aviso-topo"><Mensagem tipo="aviso"><p>{fase.aviso}</p></Mensagem></div>}
        <TelaEntrar aoEntrar={aoEntrar} />
      </>
    );
  }

  return (
    <MensagensProvider>
      <SessaoProvider value={sessao}>
        <DocumentoProvider>
          <Shell />
        </DocumentoProvider>
      </SessaoProvider>
    </MensagensProvider>
  );
}
