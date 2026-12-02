import { useCallback, useEffect, useState } from 'react';
import { Eye, RotateCcw, Rocket } from 'lucide-react';
import { SECOES } from '../../cms/esquema.js';
import { secoesAlteradas } from '../../cms/validar.js';
import { enviar, ler, mensagemDe } from '../api.js';
import { useDocumento, useMensagens, useSessao } from '../Contexto.jsx';
import {
  formatarData, igual, ROTULOS_ESTADO, rotulosSecoes, tituloDoItem,
} from '../logica.js';
import {
  Carregando, Mensagem, ModalConfirmar, Pagina, Selo,
} from '../ui.jsx';

const TIPO_ESTADO = { rascunho: 'neutro', publicada: 'ok', revertida: 'aviso' };

/* ---------------- Reverter (rascunho ou publicação direta) ---------------- */

function BotoesReverter({ id, aoConcluir, pequeno = true }) {
  const { pode } = useSessao();
  const doc = useDocumento();
  const { adicionar } = useMensagens();
  const [modo, setModo] = useState(null); // 'rascunho' | 'publicar'
  const [nota, setNota] = useState('');
  const [ocupado, setOcupado] = useState(false);

  if (!pode('conteudo.reverter')) return null;

  const fechar = () => { setModo(null); setNota(''); };
  const confirmar = async () => {
    setOcupado(true);
    const publicar = modo === 'publicar';
    const r = await enviar('reverter', { id, publicar, ...(nota.trim() ? { mensagem: nota.trim() } : {}) });
    setOcupado(false);
    if (!r.ok) {
      adicionar('erro', mensagemDe(r, 'Não foi possível reverter.'));
      fechar();
      return;
    }
    fechar();
    await doc.recarregar();
    adicionar('status', publicar
      ? 'Revisão revertida e publicada. O site mostra a mudança em até 30 segundos.'
      : 'Revisão copiada para o rascunho. Revise em Conteúdo e publique quando estiver certo.');
    aoConcluir?.();
  };

  const classe = pequeno ? 'adm-botao--pequeno' : '';
  return (
    <>
      <button type="button" className={`adm-botao adm-botao--secundario ${classe}`} onClick={() => setModo('rascunho')}>
        <RotateCcw size={14} aria-hidden="true" /> Reverter para esta
      </button>
      {pode('conteudo.publicar') && (
        <button type="button" className={`adm-botao adm-botao--perigo-contorno ${classe}`} onClick={() => setModo('publicar')}>
          <Rocket size={14} aria-hidden="true" /> Reverter e publicar
        </button>
      )}

      <ModalConfirmar
        aberto={modo === 'rascunho'}
        titulo="Reverter para esta revisão?"
        rotuloConfirmar="Copiar para o rascunho"
        onCancelar={fechar}
        onConfirmar={confirmar}
        ocupado={ocupado}
      >
        <p>O conteúdo desta revisão vira o rascunho atual. O site <strong>não muda</strong> até você publicar.</p>
        {doc.temRascunho && <p>O rascunho atual será substituído (continua no histórico de revisões).</p>}
        {doc.sujo && <p><strong>Atenção:</strong> as alterações não salvas deste navegador serão perdidas.</p>}
        <NotaRevisao valor={nota} onChange={setNota} />
      </ModalConfirmar>

      <ModalConfirmar
        aberto={modo === 'publicar'}
        titulo="Reverter e publicar agora"
        rotuloConfirmar="Reverter e publicar"
        perigo
        entendimento="Entendo que o site público muda imediatamente para esta revisão."
        onCancelar={fechar}
        onConfirmar={confirmar}
        ocupado={ocupado}
      >
        <p>
          Este é o <strong>atalho de incidente</strong>: o conteúdo desta revisão é publicado na hora, sem passar pelo rascunho.
          Use quando o conteúdo no ar estiver errado ou adulterado e você souber qual foi a última revisão boa.
        </p>
        <p>O que está no ar agora será substituído (continua no histórico, e dá para reverter de novo). O rascunho atual será apagado.</p>
        {doc.sujo && <p><strong>Atenção:</strong> as alterações não salvas deste navegador serão perdidas.</p>}
        <NotaRevisao valor={nota} onChange={setNota} />
      </ModalConfirmar>
    </>
  );
}

function NotaRevisao({ valor, onChange }) {
  return (
    <div className="adm-campo">
      <label className="adm-rotulo" htmlFor="adm-nota-reverter">Mensagem de revisão <span className="adm-opcional">(opcional)</span></label>
      <input id="adm-nota-reverter" className="adm-entrada" type="text" maxLength={300} value={valor} onChange={(e) => onChange(e.target.value)} placeholder="Por que está revertendo?" autoComplete="off" />
    </div>
  );
}

/* ---------------- Lista ---------------- */

export default function Revisoes() {
  const [estado, setEstado] = useState({ carregando: true, revisoes: [], publicada: null, erro: '' });

  const carregar = useCallback(async () => {
    const r = await ler('revisoes', { limite: '50' });
    if (r.ok) setEstado({ carregando: false, revisoes: r.dados.revisoes || [], publicada: r.dados.publicada ?? null, erro: '' });
    else setEstado({ carregando: false, revisoes: [], publicada: null, erro: mensagemDe(r, 'Não foi possível carregar as revisões.') });
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  return (
    <Pagina
      titulo="Revisões"
      migalhas={[{ rotulo: 'Relatórios' }]}
      descricao="Cada gravação gera uma revisão. É possível ver, comparar com o que está no ar e reverter."
    >
      {estado.carregando && <Carregando />}
      {estado.erro && <Mensagem tipo="erro"><p>{estado.erro}</p></Mensagem>}
      {!estado.carregando && !estado.erro && (
        estado.revisoes.length === 0 ? <p className="adm-vazio">Ainda não há revisões.</p> : (
          <div className="adm-tabela-rolagem">
            <table className="adm-tabela">
              <caption className="adm-sr">Histórico de revisões, da mais recente para a mais antiga</caption>
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col">Autor</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Seções alteradas</th>
                  <th scope="col">Mensagem</th>
                  <th scope="col"><span className="adm-sr">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {estado.revisoes.map((rev) => {
                  const noAr = rev.id === estado.publicada;
                  return (
                    <tr key={rev.id} className={noAr ? 'adm-linha-destaque' : undefined}>
                      <td className="adm-nowrap"><time dateTime={rev.criadoEm}>{formatarData(rev.criadoEm)}</time></td>
                      <td>{rev.autor || '—'}</td>
                      <td>
                        <div className="adm-selos">
                          {noAr && <Selo tipo="ok">No ar</Selo>}
                          <Selo tipo={TIPO_ESTADO[rev.estado] || 'neutro'}>{ROTULOS_ESTADO[rev.estado] || rev.estado}</Selo>
                        </div>
                      </td>
                      <td>{rev.secoes?.length ? rotulosSecoes(rev.secoes).join(', ') : '—'}</td>
                      <td>{rev.mensagem || <span className="adm-mudo">—</span>}</td>
                      <td>
                        <div className="adm-botoes adm-botoes--tabela">
                          <a className="adm-botao adm-botao--secundario adm-botao--pequeno" href={`#/revisoes/${encodeURIComponent(rev.id)}`}>
                            <Eye size={14} aria-hidden="true" /> Ver<span className="adm-sr"> revisão de {formatarData(rev.criadoEm)}</span>
                          </a>
                          {!noAr && <BotoesReverter id={rev.id} aoConcluir={carregar} />}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}
    </Pagina>
  );
}

/* ---------------- Leitura comparada ---------------- */

function Dif() {
  return <Selo tipo="aviso">Diferente do publicado</Selo>;
}

function Texto({ valor }) {
  return valor === '' || valor === undefined || valor === null
    ? <span className="adm-mudo">(vazio)</span>
    : <span className="adm-pre">{String(valor)}</span>;
}

function CampoLeitura({ campo, valor, outro, comparar, rotuloSecao }) {
  const diferente = comparar && !igual(valor, outro);

  let corpo;
  if (campo.tipo === 'booleano') {
    corpo = <span>{valor ? 'Sim' : 'Não'}</span>;
  } else if (campo.tipo === 'selecao') {
    corpo = <span>{campo.opcoes?.find((o) => o.valor === valor)?.rotulo || valor || '(vazio)'}</span>;
  } else if (campo.tipo === 'imagem') {
    corpo = valor ? (
      <span className="adm-leitura-imagem"><img src={valor} alt="" loading="lazy" /> <span className="adm-pre">{valor}</span></span>
    ) : <Texto valor="" />;
  } else if (campo.tipo === 'listaTexto') {
    corpo = (valor || []).length ? <ol className="adm-leitura-lista">{valor.map((t, i) => <li key={i}><Texto valor={t} /></li>)}</ol> : <Texto valor="" />;
  } else if (campo.tipo === 'lista') {
    const itens = valor || [];
    corpo = itens.length ? (
      <div className="adm-leitura-itens">
        {itens.map((item, i) => {
          const itemOutro = outro?.[i];
          const novo = comparar && itemOutro === undefined;
          return (
            <details key={i} className="adm-item" open={comparar ? !igual(item, itemOutro) : false}>
              <summary className="adm-item-titulo">
                <span>{i + 1}. {tituloDoItem(campo, item, i)}</span>
                {novo && <Selo tipo="aviso">Novo item</Selo>}
                {!novo && comparar && !igual(item, itemOutro) && <Dif />}
              </summary>
              <div className="adm-item-corpo">
                {(campo.campos || []).map((sub) => (
                  <CampoLeitura key={sub.chave} campo={sub} valor={item?.[sub.chave]} outro={itemOutro?.[sub.chave]} comparar={comparar && itemOutro !== undefined} rotuloSecao={rotuloSecao} />
                ))}
              </div>
            </details>
          );
        })}
      </div>
    ) : <Texto valor="" />;
  } else {
    corpo = <Texto valor={valor} />;
  }

  const complexo = campo.tipo === 'lista';
  return (
    <div className={diferente && !complexo ? 'adm-leitura adm-leitura--dif' : 'adm-leitura'}>
      <div className="adm-leitura-rotulo">
        <span>{campo.rotulo}</span>
        {diferente && !complexo && <Dif />}
        {diferente && complexo && <Dif />}
      </div>
      <div className="adm-leitura-valor">{corpo}</div>
      {diferente && !complexo && campo.tipo !== 'listaTexto' && (
        <div className="adm-leitura-publicado">
          No ar: {campo.tipo === 'booleano' ? (outro ? 'Sim' : 'Não') : <Texto valor={typeof outro === 'object' ? JSON.stringify(outro) : outro} />}
        </div>
      )}
    </div>
  );
}

export function RevisaoDetalhe({ id }) {
  const doc = useDocumento();
  const [estado, setEstado] = useState({ carregando: true, revisao: null, erro: '' });
  const [soDiferentes, setSoDiferentes] = useState(true);

  useEffect(() => {
    let vivo = true;
    setEstado({ carregando: true, revisao: null, erro: '' });
    ler('revisao', { id }).then((r) => {
      if (!vivo) return;
      if (r.ok) setEstado({ carregando: false, revisao: r.dados.revisao, erro: '' });
      else setEstado({ carregando: false, revisao: null, erro: r.status === 404 ? 'Revisão não encontrada.' : mensagemDe(r) });
    });
    return () => { vivo = false; };
  }, [id]);

  const { revisao } = estado;
  const publicado = doc.docPublicado;
  const diferentes = revisao && publicado ? secoesAlteradas(publicado, revisao.documento) : [];
  const secoesVisiveis = SECOES.filter((s) => !soDiferentes || !publicado || diferentes.includes(s.id));

  return (
    <Pagina
      titulo={revisao ? `Revisão de ${formatarData(revisao.criadoEm)}` : 'Revisão'}
      migalhas={[{ rotulo: 'Relatórios' }, { rotulo: 'Revisões', href: '#/revisoes' }]}
      acoes={revisao ? <BotoesReverter id={revisao.id} pequeno={false} /> : null}
    >
      {estado.carregando && <Carregando />}
      {estado.erro && <Mensagem tipo="erro"><p>{estado.erro}</p></Mensagem>}
      {revisao && (
        <>
          <dl className="adm-lista-def adm-lista-def--linha">
            <div><dt>Autor</dt><dd>{revisao.autor || '—'}</dd></div>
            <div><dt>Estado</dt><dd><Selo tipo={TIPO_ESTADO[revisao.estado] || 'neutro'}>{ROTULOS_ESTADO[revisao.estado] || revisao.estado}</Selo></dd></div>
            <div><dt>Mensagem</dt><dd>{revisao.mensagem || '—'}</dd></div>
            <div><dt>Seções alteradas nesta revisão</dt><dd>{revisao.secoes?.length ? rotulosSecoes(revisao.secoes).join(', ') : '—'}</dd></div>
          </dl>

          {publicado ? (
            <label className="adm-check">
              <input type="checkbox" checked={soDiferentes} onChange={(e) => setSoDiferentes(e.target.checked)} />
              <span className="adm-check-caixa" aria-hidden="true" />
              <span>Mostrar só as seções diferentes do que está no ar ({diferentes.length})</span>
            </label>
          ) : (
            <Mensagem tipo="info"><p>Não foi possível carregar o conteúdo publicado para comparar.</p></Mensagem>
          )}

          {publicado && diferentes.length === 0 && soDiferentes && (
            <p className="adm-vazio">Esta revisão tem o mesmo conteúdo que está no ar.</p>
          )}

          <div className="adm-secoes-leitura">
            {secoesVisiveis.map((s) => {
              const dif = diferentes.includes(s.id);
              return (
                <details key={s.id} className="adm-cartao adm-secao-leitura" open={dif || !publicado}>
                  <summary className="adm-cartao-titulo">
                    {s.rotulo} {publicado && dif && <Dif />}
                  </summary>
                  <div className="adm-secao-leitura-corpo">
                    {s.campos.map((c) => (
                      <CampoLeitura
                        key={c.chave}
                        campo={c}
                        valor={revisao.documento?.[s.id]?.[c.chave]}
                        outro={publicado?.[s.id]?.[c.chave]}
                        comparar={Boolean(publicado)}
                      />
                    ))}
                  </div>
                </details>
              );
            })}
          </div>
        </>
      )}
    </Pagina>
  );
}
