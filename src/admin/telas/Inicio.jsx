import { useEffect, useState } from 'react';
import { Eye, Pencil, Rocket, Trash2 } from 'lucide-react';
import { GRUPOS, SECOES } from '../../cms/esquema.js';
import { ler } from '../api.js';
import { useAcoes } from '../acoes.js';
import { useDocumento, useSessao } from '../Contexto.jsx';
import { formatarData, rotuloAcao, rotulosSecoes } from '../logica.js';
import { Botao, Mensagem, Pagina, Selo } from '../ui.jsx';

function Cartao({ titulo, children, className = '' }) {
  return (
    <section className={`adm-cartao ${className}`}>
      <h2 className="adm-cartao-titulo">{titulo}</h2>
      {children}
    </section>
  );
}

function UltimasAtividades() {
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
    <Cartao titulo="Últimas atividades" className="adm-cartao--largo">
      {erro && <p className="adm-ajuda">{erro}</p>}
      {!erro && itens === null && <p className="adm-ajuda">Carregando…</p>}
      {itens && itens.length === 0 && <p className="adm-ajuda">Nenhuma atividade registrada ainda.</p>}
      {itens && itens.length > 0 && (
        <ul className="adm-atividades">
          {itens.slice(0, 8).map((it, i) => (
            <li key={`${it.em}-${i}`}>
              <time dateTime={it.em}>{formatarData(it.em)}</time>
              <span><strong>{rotuloAcao(it.acao)}</strong> · {it.quem || 'sistema'}{it.detalhe ? ` · ${it.detalhe}` : ''}</span>
            </li>
          ))}
        </ul>
      )}
      <p><a href="#/registro">Ver todo o registro</a></p>
    </Cartao>
  );
}

export default function Inicio() {
  const doc = useDocumento();
  const { pode, usuario } = useSessao();
  const acoes = useAcoes();
  const podeEditar = pode('conteudo.editar');
  const podePublicar = pode('conteudo.publicar');
  const pub = doc.docPublicado;

  const publicar = async () => {
    const resumo = rotulosSecoes(doc.diferentesDoPublicado).join(', ') || 'o rascunho';
    if (!window.confirm(`Publicar agora no site: ${resumo}?${doc.sujo ? ' As alterações não salvas serão incluídas.' : ''}`)) return;
    await acoes.publicar('');
  };
  const descartar = async () => {
    if (!window.confirm('Descartar o rascunho? O painel volta à versão publicada e as alterações do rascunho se perdem (ficam só no histórico de revisões).')) return;
    await acoes.descartar();
  };

  const haAlteracao = doc.temRascunho || doc.sujo;

  return (
    <Pagina titulo="Painel" descricao={`Olá, ${usuario.nome}. Aqui você acompanha o que está no ar e o que está em edição.`}>
      {pub?.manutencao?.ativo && (
        <Mensagem tipo="aviso">
          <p><strong>Modo de manutenção ativo no site.</strong> A página inicial está mostrando o aviso “{pub.manutencao.titulo}”. <a href="#/editar/manutencao">Ajustar</a></p>
        </Mensagem>
      )}
      {pub?.avisoGlobal?.ativo && (
        <Mensagem tipo="info">
          <p><strong>Aviso global no ar:</strong> {pub.avisoGlobal.texto || '(sem texto)'} <a href="#/editar/avisoGlobal">Ajustar</a></p>
        </Mensagem>
      )}

      <div className="adm-grade-cartoes">
        <Cartao titulo="No ar">
          {doc.publicado ? (
            <>
              <p className="adm-destaque"><Selo tipo="ok">Publicado</Selo></p>
              <dl className="adm-lista-def">
                <div><dt>Quando</dt><dd>{formatarData(doc.publicado.publicadoEm)}</dd></div>
                <div><dt>Por</dt><dd>{doc.publicado.publicadoPor || '—'}</dd></div>
                <div><dt>Revisão</dt><dd><code>{doc.publicado.revisao}</code></dd></div>
              </dl>
              <p><a href="/" target="_blank" rel="noopener noreferrer">Ver o site<span className="adm-sr"> (abre em nova aba)</span></a></p>
            </>
          ) : (
            <p>Nada foi publicado pelo painel ainda. O site usa o conteúdo padrão do código.</p>
          )}
        </Cartao>

        <Cartao titulo="Rascunho">
          {haAlteracao ? (
            <>
              <p className="adm-destaque"><Selo tipo="aviso">{doc.sujo ? 'Com alterações não salvas' : 'Aguardando publicação'}</Selo></p>
              <dl className="adm-lista-def">
                {doc.temRascunho && (
                  <>
                    <div><dt>Salvo por</dt><dd>{doc.atualizadoPor || '—'}</dd></div>
                    <div><dt>Quando</dt><dd>{formatarData(doc.atualizadoEm)}</dd></div>
                  </>
                )}
                <div><dt>Seções diferentes do site</dt><dd>{doc.diferentesDoPublicado.length ? rotulosSecoes(doc.diferentesDoPublicado).join(', ') : 'nenhuma'}</dd></div>
              </dl>
            </>
          ) : (
            <p>Não há rascunho. Tudo o que está no painel já está no ar.</p>
          )}
          <div className="adm-botoes">
            {haAlteracao && podeEditar && (
              <Botao className="adm-botao adm-botao--secundario" onClick={acoes.previa} disabled={doc.ocupado}>
                <Eye size={16} aria-hidden="true" /> Pré-visualizar
              </Botao>
            )}
            {haAlteracao && podePublicar && (
              <Botao className="adm-botao adm-botao--primario" onClick={publicar} carregando={doc.ocupado}>
                <Rocket size={16} aria-hidden="true" /> Publicar
              </Botao>
            )}
            {doc.temRascunho && podeEditar && (
              <Botao className="adm-botao adm-botao--perigo-contorno" onClick={descartar} disabled={doc.ocupado}>
                <Trash2 size={16} aria-hidden="true" /> Descartar rascunho
              </Botao>
            )}
          </div>
          {haAlteracao && !podePublicar && <p className="adm-ajuda">Seu papel salva rascunhos; quem tem permissão de publicar coloca no ar.</p>}
        </Cartao>

        <Cartao titulo="Atalhos" className="adm-cartao--largo">
          {GRUPOS.map((g) => (
            <div key={g.id} className="adm-atalhos-grupo">
              <h3>{g.rotulo}</h3>
              <ul className="adm-atalhos">
                {SECOES.filter((s) => s.grupo === g.id).map((s) => (
                  <li key={s.id}>
                    <a href={`#/editar/${s.id}`}><Pencil size={14} aria-hidden="true" /> {s.rotulo}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Cartao>

        {pode('registro.ver') && <UltimasAtividades />}
      </div>
    </Pagina>
  );
}
