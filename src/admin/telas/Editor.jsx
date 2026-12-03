import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Rocket, RotateCcw, Save } from 'lucide-react';
import { GRUPOS, SECOES_POR_ID } from '../../cms/esquema.js';
import { validarDocumento } from '../../cms/validar.js';
import { useAcoes } from '../acoes.js';
import { useDocumento, useSessao } from '../Contexto.jsx';
import FormularioCampo, { CampoProvider } from '../FormularioCampo.jsx';
import { errosSob, formatarData, rotulosSecoes } from '../logica.js';
import { Botao, Mensagem, Modal, Pagina } from '../ui.jsx';
import { BibliotecaMidia } from './Midia.jsx';

const MAX_MENSAGEM = 300;

export default function Editor({ secaoId }) {
  const secao = SECOES_POR_ID[secaoId];
  const doc = useDocumento();
  const { pode, midia } = useSessao();
  const acoes = useAcoes();
  const [mensagem, setMensagem] = useState('');
  const [mostrarErros, setMostrarErros] = useState(false);
  const [seletor, setSeletor] = useState(null); // { aoEscolher }
  const formRef = useRef(null);

  const podeEditar = pode('conteudo.editar');
  const podePublicar = pode('conteudo.publicar');

  useEffect(() => { setMostrarErros(false); }, [secaoId]);

  const valor = doc.editado?.[secaoId];

  // Campos de outras seções exibidos aqui (ex.: e-mail de contato em "Contato"). Valor num lugar só.
  const vinculados = useMemo(() => (secao?.vinculados || [])
    .map((v) => ({ ...v, campo: SECOES_POR_ID[v.secao]?.campos.find((c) => c.chave === v.chave) }))
    .filter((v) => v.campo), [secao]);
  const caminhosVinculados = useMemo(() => vinculados.map((v) => `${v.secao}.${v.chave}`), [vinculados]);
  const daTela = useCallback((erros) => [
    ...errosSob(erros, secaoId),
    ...(erros || []).filter((e) => caminhosVinculados.includes(e.caminho)),
  ], [secaoId, caminhosVinculados]);

  const errosCliente = useMemo(() => {
    if (!secao || !doc.editado) return [];
    return daTela(validarDocumento(doc.editado).erros);
  }, [secao, doc.editado, daTela]);

  const errosVisiveis = useMemo(() => {
    const servidor = daTela(doc.errosServidor);
    const todos = [...(mostrarErros ? errosCliente : []), ...servidor];
    const vistos = new Set();
    return todos.filter((e) => {
      const k = `${e.caminho}|${e.mensagem}`;
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    });
  }, [errosCliente, doc.errosServidor, mostrarErros, daTela]);

  const abrirBiblioteca = useCallback((aoEscolher) => setSeletor({ aoEscolher }), []);
  const ctx = useMemo(
    () => ({ erros: errosVisiveis, abrirBiblioteca: midia ? abrirBiblioteca : null }),
    [errosVisiveis, midia, abrirBiblioteca],
  );

  if (!secao) {
    return (
      <Pagina titulo="Seção não encontrada">
        <p>Não existe a seção “{secaoId}”. <a href="#/conteudo">Voltar à lista de conteúdo</a>.</p>
      </Pagina>
    );
  }

  const grupo = GRUPOS.find((g) => g.id === secao.grupo);
  const focarPrimeiroErro = () => {
    window.setTimeout(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus(), 50);
  };

  // Executa uma ação que envia o documento; marca erros e foca o primeiro campo inválido.
  const executar = async (fn) => {
    const r = await fn();
    if (!r.ok && r.erros?.length) {
      setMostrarErros(true);
      focarPrimeiroErro();
    }
    return r;
  };

  const salvar = async (e) => {
    e?.preventDefault();
    const r = await executar(() => acoes.salvar(mensagem.trim()));
    if (r.ok) setMensagem('');
  };

  const previa = () => executar(() => acoes.previa());

  const publicar = async () => {
    const resumo = rotulosSecoes(doc.diferentesDoPublicado).join(', ') || 'nenhuma alteração em relação ao site';
    if (!window.confirm(`Publicar agora no site?\n\nSeções diferentes do que está no ar: ${resumo}.${doc.sujo ? '\nAs alterações não salvas serão incluídas.' : ''}`)) return;
    const r = await executar(() => acoes.publicar(mensagem.trim()));
    if (r.ok) setMensagem('');
  };

  const restaurar = () => {
    if (!window.confirm(`Restaurar “${secao.rotulo}” para a versão publicada? As alterações desta seção, salvas ou não, serão desfeitas no editor (você ainda precisa salvar o rascunho).`)) return;
    doc.restaurarSecao(secaoId);
    setMostrarErros(false);
  };

  const difereDoPublicado = doc.diferentesDoPublicado.includes(secaoId);
  const naoSalva = doc.naoSalvas.includes(secaoId);
  const podePublicarAgora = podePublicar && (doc.temRascunho || doc.sujo);

  return (
    <Pagina
      titulo={secao.rotulo}
      descricao={secao.descricao}
      migalhas={[{ rotulo: grupo?.rotulo || 'Conteúdo', href: `#/${secao.grupo}` }]}
    >
      {!podeEditar && <Mensagem tipo="aviso"><p>Seu papel só permite visualizar o conteúdo.</p></Mensagem>}

      {/* Duas colunas como na edição de nós do Drupal: campos à esquerda, publicação à direita.
          No celular a coluna de publicação vem depois dos campos. */}
      <form className="adm-editor" ref={formRef} onSubmit={salvar} noValidate>
        <CampoProvider value={ctx}>
          <fieldset className="adm-editor-campos" disabled={!podeEditar || doc.ocupado}>
            <legend className="adm-sr">Campos de {secao.rotulo}</legend>
            {vinculados.length > 0 && (
              <div className="adm-vinculados">
                <p className="adm-rotulo-caps">Compartilhado com todo o site</p>
                {vinculados.map((v) => (
                  <FormularioCampo
                    key={`${v.secao}.${v.chave}`}
                    campo={v.campo}
                    caminho={`${v.secao}.${v.chave}`}
                    valor={doc.editado?.[v.secao]?.[v.chave]}
                    onChange={(x) => doc.editarSecao(v.secao, { ...doc.editado?.[v.secao], [v.chave]: x })}
                  />
                ))}
                <p className="adm-ajuda">
                  Alterar aqui muda em todos os lugares onde ele aparece. Também fica em{' '}
                  <a href={`#/editar/${vinculados[0].secao}`}>{SECOES_POR_ID[vinculados[0].secao]?.rotulo}</a>.
                </p>
              </div>
            )}
            {secao.campos.map((campo) => (
              <FormularioCampo
                key={campo.chave}
                campo={campo}
                caminho={`${secao.id}.${campo.chave}`}
                valor={valor?.[campo.chave]}
                onChange={(v) => doc.editarSecao(secaoId, { ...valor, [campo.chave]: v })}
              />
            ))}
          </fieldset>
        </CampoProvider>

        <aside className="adm-editor-lateral" aria-label="Publicação">
          <section className="adm-publicacao">
            <h2 className="adm-rotulo-caps">Publicação</h2>
            <p className="adm-publicacao-estado">
              {naoSalva && <><span className="adm-ponto adm-ponto--aviso" aria-hidden="true" /> Alterações não salvas</>}
              {difereDoPublicado && !naoSalva && <><span className="adm-ponto adm-ponto--info" aria-hidden="true" /> Rascunho diferente do site</>}
              {!difereDoPublicado && !naoSalva && <><span className="adm-ponto adm-ponto--ok" aria-hidden="true" /> Igual ao que está no ar</>}
            </p>
            <dl className="adm-publicacao-meta">
              <div><dt>No ar</dt><dd>{doc.publicado ? formatarData(doc.publicado.publicadoEm) : 'conteúdo original'}</dd></div>
              {doc.temRascunho && <div><dt>Rascunho</dt><dd>{doc.atualizadoPor || '—'}, {formatarData(doc.atualizadoEm)}</dd></div>}
            </dl>

            {podeEditar && (
              <>
                <div className="adm-campo">
                  <label htmlFor="adm-mensagem-revisao" className="adm-rotulo">
                    Mensagem de revisão <span className="adm-opcional">(opcional)</span>
                  </label>
                  <textarea
                    id="adm-mensagem-revisao"
                    className="adm-entrada adm-entrada--curta"
                    rows={2}
                    maxLength={MAX_MENSAGEM}
                    placeholder="O que mudou e por quê"
                    autoComplete="off"
                    value={mensagem}
                    onChange={(e) => setMensagem(e.target.value)}
                  />
                </div>
                <div className="adm-publicacao-botoes">
                  <Botao className="adm-botao adm-botao--primario" carregando={doc.ocupado} type="submit">
                    <Save size={16} aria-hidden="true" /> Salvar rascunho
                  </Botao>
                  <Botao className="adm-botao adm-botao--secundario" onClick={previa} disabled={doc.ocupado}>
                    <Eye size={16} aria-hidden="true" /> Pré-visualizar
                  </Botao>
                  {podePublicar && (
                    <Botao className="adm-botao adm-botao--destaque" onClick={publicar} disabled={doc.ocupado || !podePublicarAgora}>
                      <Rocket size={16} aria-hidden="true" /> Publicar
                    </Botao>
                  )}
                </div>
                <Botao
                  className="adm-botao adm-botao--texto adm-botao--pequeno"
                  onClick={restaurar}
                  disabled={doc.ocupado || !doc.docPublicado || (!difereDoPublicado && !naoSalva)}
                  title="Desfaz as alterações desta seção e volta ao texto que está no ar"
                >
                  <RotateCcw size={15} aria-hidden="true" /> Restaurar ao publicado
                </Botao>
              </>
            )}
          </section>
        </aside>
      </form>

      <Modal aberto={Boolean(seletor)} onFechar={() => setSeletor(null)} titulo="Escolher imagem da biblioteca" largo>
        <BibliotecaMidia
          modo="selecionar"
          aoEscolher={(url) => { seletor?.aoEscolher(url); setSeletor(null); }}
        />
      </Modal>
    </Pagina>
  );
}
