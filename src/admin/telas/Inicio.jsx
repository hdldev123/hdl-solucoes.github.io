import { useEffect, useState } from 'react';
import { Eye, Rocket, Trash2 } from 'lucide-react';
import { ler } from '../api.js';
import { useAcoes } from '../acoes.js';
import { useDocumento, useSessao } from '../Contexto.jsx';
import { formatarData, rotuloAcao, rotulosSecoes } from '../logica.js';
import TabelaSecoes from '../TabelaSecoes.jsx';
import { Botao, Mensagem, Pagina } from '../ui.jsx';

function AtividadeRecente() {
  const [itens, setItens] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    let vivo = true;
    ler('registro', { limite: '8' }).then((r) => {
      if (!vivo) return;
      if (r.ok) setItens(r.dados.itens || []);
      else setErro(r.dados?.erro || 'Não foi possível carregar o registro.');
    });
    return () => { vivo = false; };
  }, []);

  return (
    <section className="adm-bloco" aria-labelledby="adm-atividade-titulo">
      <header className="adm-bloco-cabecalho">
        <h2 id="adm-atividade-titulo">Atividade recente</h2>
        <a href="#/registro">Ver tudo</a>
      </header>
      {erro && <p className="adm-ajuda">{erro}</p>}
      {!erro && itens === null && <p className="adm-ajuda">Carregando…</p>}
      {itens && itens.length === 0 && <p className="adm-ajuda">Nenhuma atividade registrada ainda.</p>}
      {itens && itens.length > 0 && (
        <ol className="adm-linha-tempo">
          {itens.slice(0, 8).map((it, i) => (
            <li key={`${it.em}-${i}`}>
              <strong>{rotuloAcao(it.acao)}</strong>
              <span>{it.quem || 'sistema'}{it.detalhe ? ` · ${it.detalhe}` : ''}</span>
              <time dateTime={it.em}>{formatarData(it.em)}</time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default function Inicio() {
  const doc = useDocumento();
  const { pode, usuario } = useSessao();
  const acoes = useAcoes();
  const podeEditar = pode('conteudo.editar');
  const podePublicar = pode('conteudo.publicar');
  const pub = doc.docPublicado;
  const haAlteracao = doc.temRascunho || doc.sujo;
  const primeiroNome = (usuario.nome || '').split(/\s+/)[0];

  const publicar = async () => {
    const resumo = rotulosSecoes(doc.diferentesDoPublicado).join(', ') || 'o rascunho';
    if (!window.confirm(`Publicar agora no site: ${resumo}?${doc.sujo ? ' As alterações não salvas serão incluídas.' : ''}`)) return;
    await acoes.publicar('');
  };
  const descartar = async () => {
    if (!window.confirm('Descartar o rascunho? O painel volta à versão publicada e as alterações do rascunho se perdem (ficam só no histórico de revisões).')) return;
    await acoes.descartar();
  };

  return (
    <Pagina titulo="Painel" descricao={`Olá, ${primeiroNome}. O que está no ar e o que está em edição.`}>
      {pub?.manutencao?.ativo && (
        <Mensagem tipo="aviso">
          <p><strong>Modo de manutenção ativo.</strong> A página inicial mostra o aviso “{pub.manutencao.titulo}”. <a href="#/editar/manutencao">Ajustar</a></p>
        </Mensagem>
      )}
      {pub?.avisoGlobal?.ativo && (
        <Mensagem tipo="info">
          <p><strong>Aviso global no ar:</strong> {pub.avisoGlobal.texto || '(sem texto)'} <a href="#/editar/avisoGlobal">Ajustar</a></p>
        </Mensagem>
      )}

      <section className="adm-situacao" aria-label="Situação do conteúdo">
        <div className="adm-situacao-coluna">
          <p className="adm-rotulo-caps"><span className="adm-ponto adm-ponto--ok" aria-hidden="true" /> No ar</p>
          {doc.publicado ? (
            <>
              <p className="adm-situacao-principal">Publicado {formatarData(doc.publicado.publicadoEm)}</p>
              <p className="adm-situacao-meta">por {doc.publicado.publicadoPor || '—'} · <code>{doc.publicado.revisao}</code></p>
            </>
          ) : (
            <>
              <p className="adm-situacao-principal">Conteúdo original do site</p>
              <p className="adm-situacao-meta">Nada foi publicado pelo painel ainda.</p>
            </>
          )}
          <a className="adm-situacao-link" href="/" target="_blank" rel="noopener noreferrer">Abrir o site<span className="adm-sr"> (nova aba)</span></a>
        </div>

        <div className="adm-situacao-coluna">
          <p className="adm-rotulo-caps">
            <span className={haAlteracao ? 'adm-ponto adm-ponto--aviso' : 'adm-ponto'} aria-hidden="true" /> Em edição
          </p>
          {haAlteracao ? (
            <>
              <p className="adm-situacao-principal">
                {doc.diferentesDoPublicado.length
                  ? `${doc.diferentesDoPublicado.length} ${doc.diferentesDoPublicado.length === 1 ? 'seção diferente' : 'seções diferentes'} do site`
                  : 'Rascunho igual ao site'}
              </p>
              <p className="adm-situacao-meta">
                {doc.sujo ? 'Há alterações não salvas neste navegador. ' : ''}
                {doc.temRascunho ? `Salvo por ${doc.atualizadoPor || '—'} ${formatarData(doc.atualizadoEm)}.` : ''}
              </p>
              <div className="adm-botoes">
                {podePublicar && (
                  <Botao className="adm-botao adm-botao--destaque" onClick={publicar} carregando={doc.ocupado}>
                    <Rocket size={16} aria-hidden="true" /> Publicar
                  </Botao>
                )}
                {podeEditar && (
                  <Botao className="adm-botao adm-botao--secundario" onClick={acoes.previa} disabled={doc.ocupado}>
                    <Eye size={16} aria-hidden="true" /> Pré-visualizar
                  </Botao>
                )}
                {doc.temRascunho && podeEditar && (
                  <Botao className="adm-botao adm-botao--texto adm-botao--texto-perigo" onClick={descartar} disabled={doc.ocupado}>
                    <Trash2 size={16} aria-hidden="true" /> Descartar
                  </Botao>
                )}
              </div>
              {!podePublicar && <p className="adm-ajuda">Seu papel salva rascunhos; quem tem permissão de publicar coloca no ar.</p>}
            </>
          ) : (
            <>
              <p className="adm-situacao-principal">Nada pendente</p>
              <p className="adm-situacao-meta">Tudo o que está no painel já está no ar.</p>
            </>
          )}
        </div>
      </section>

      <div className="adm-inicio-grade">
        <section className="adm-bloco" aria-labelledby="adm-secoes-titulo">
          <header className="adm-bloco-cabecalho">
            <h2 id="adm-secoes-titulo">Seções do site</h2>
          </header>
          <TabelaSecoes />
        </section>
        {pode('registro.ver') && <AtividadeRecente />}
      </div>
    </Pagina>
  );
}
