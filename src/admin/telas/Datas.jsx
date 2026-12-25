import { useCallback, useEffect, useState } from 'react';
import {
  CalendarPlus, Pencil, Power, Trash2,
} from 'lucide-react';
import {
  DIAS_SEMANA, LIMITES_DATAS, MESES, SEMANAS, TEMAS, descreverRegra, validarData,
} from '../../cms/datas.js';
import { enviar, ler, mensagemDe } from '../api.js';
import { useMensagens, useSessao } from '../Contexto.jsx';
import { dataHoraBrasilia, horasDoDia, rotuloHora } from '../agendaLogica.js';
import {
  Botao, Carregando, Mensagem, Modal, ModalConfirmar, Pagina, Selo,
} from '../ui.jsx';

const ESPERA_PREVIA_MS = 700;

const REGRAS = {
  fixa: { rotulo: 'Todo ano, no mesmo dia', inicial: { tipo: 'fixa', dia: 1, mes: 1 } },
  semana: { rotulo: 'Todo ano, em um dia da semana (ex.: 2º domingo de maio)', inicial: { tipo: 'semana', semana: 2, diaSemana: 0, mes: 5 } },
  pascoa: { rotulo: 'Todo ano, contando a partir da Páscoa', inicial: { tipo: 'pascoa', deslocamento: 0 } },
  unica: { rotulo: 'Uma vez só', inicial: { tipo: 'unica', data: '' } },
};

const NOVA = {
  nome: '', regra: REGRAS.fixa.inicial, tema: 'festa', titulo: '', texto: '', hora: 9, ativo: true,
};

const fmtDia = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'UTC', weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric',
});
const formatarDia = (dia) => (dia ? fmtDia.format(new Date(`${dia}T00:00:00Z`)) : '—');

const agruparPorCampo = (erros) => {
  const m = {};
  for (const e of erros || []) (m[e.campo] ||= []).push(e.mensagem);
  return m;
};

function Campo({ id, rotulo, ajuda, erros, children }) {
  return (
    <div className="adm-campo">
      <label className="adm-rotulo" htmlFor={id}>{rotulo}</label>
      {children({
        id,
        className: 'adm-entrada',
        'aria-invalid': erros ? 'true' : undefined,
        'aria-describedby': [ajuda && `${id}-ajuda`, erros && `${id}-erro`].filter(Boolean).join(' ') || undefined,
      })}
      {ajuda && <p className="adm-ajuda" id={`${id}-ajuda`}>{ajuda}</p>}
      {erros && <p className="adm-campo-erro" id={`${id}-erro`}>{erros.join(' ')}</p>}
    </div>
  );
}

function SelectNumero({ rotulo, valor, onChange, opcoes }) {
  return (
    <select className="adm-entrada" aria-label={rotulo} value={valor} onChange={(e) => onChange(Number(e.target.value))}>
      {opcoes.map(([v, texto]) => <option key={v} value={v}>{texto}</option>)}
    </select>
  );
}

const OPCOES_MES = MESES.map((m, i) => [i + 1, m]);

function CamposRegra({ regra, onChange, erros }) {
  const mudar = (campo) => (valor) => onChange({ ...regra, [campo]: valor });
  return (
    <fieldset className="adm-data-regra" aria-describedby={erros ? 'adm-dt-regra-erro' : undefined}>
      <legend className="adm-rotulo">Quando acontece</legend>
      <select className="adm-entrada" aria-label="Tipo de data" value={regra.tipo} onChange={(e) => onChange(REGRAS[e.target.value].inicial)}>
        {Object.entries(REGRAS).map(([v, r]) => <option key={v} value={v}>{r.rotulo}</option>)}
      </select>
      <div className="adm-agenda-linha">
        {regra.tipo === 'fixa' && (
          <>
            <SelectNumero rotulo="Dia" valor={regra.dia} onChange={mudar('dia')} opcoes={Array.from({ length: 31 }, (_, i) => [i + 1, i + 1])} />
            <SelectNumero rotulo="Mês" valor={regra.mes} onChange={mudar('mes')} opcoes={OPCOES_MES} />
          </>
        )}
        {regra.tipo === 'semana' && (
          <>
            <SelectNumero rotulo="Semana do mês" valor={regra.semana} onChange={mudar('semana')} opcoes={SEMANAS.map((s, i) => [i + 1, s])} />
            <SelectNumero rotulo="Dia da semana" valor={regra.diaSemana} onChange={mudar('diaSemana')} opcoes={DIAS_SEMANA.map((d, i) => [i, d])} />
            <SelectNumero rotulo="Mês" valor={regra.mes} onChange={mudar('mes')} opcoes={OPCOES_MES} />
          </>
        )}
        {regra.tipo === 'pascoa' && (
          <input
            className="adm-entrada"
            type="number"
            aria-label="Dias em relação à Páscoa"
            aria-describedby="adm-dt-pascoa-ajuda"
            min={-LIMITES_DATAS.deslocamento}
            max={LIMITES_DATAS.deslocamento}
            value={regra.deslocamento ?? ''}
            onChange={(e) => mudar('deslocamento')(e.target.value === '' ? null : Number(e.target.value))}
          />
        )}
        {regra.tipo === 'unica' && (
          <input className="adm-entrada" type="date" aria-label="Data" value={regra.data} onChange={(e) => mudar('data')(e.target.value)} />
        )}
      </div>
      {regra.tipo === 'pascoa' && (
        <p className="adm-ajuda" id="adm-dt-pascoa-ajuda">
          Em dias: 0 é o domingo de Páscoa, -47 a terça de Carnaval, -2 a Sexta-feira Santa e 60 o Corpus Christi.
        </p>
      )}
      {erros && <p className="adm-campo-erro" id="adm-dt-regra-erro">{erros.join(' ')}</p>}
    </fieldset>
  );
}

/** Prévia da arte, atualizada sozinha pouco depois da última mudança. */
function Previa({ form }) {
  const [estado, setEstado] = useState({ imagem: '', erro: '', carregando: false });
  const { nome, tema, titulo, texto } = form;

  useEffect(() => {
    if (!nome.trim() || !titulo.trim()) {
      setEstado((e) => ({ ...e, carregando: false }));
      return undefined;
    }
    let vivo = true;
    const timer = setTimeout(async () => {
      setEstado((e) => ({ ...e, carregando: true }));
      // A arte não depende de quando a data acontece: a prévia sai mesmo com esses campos incompletos.
      const r = await enviar('datas-previa', { item: { ...NOVA, nome, tema, titulo, texto } });
      if (!vivo) return;
      if (r.ok) setEstado({ imagem: r.dados.imagem, erro: '', carregando: false });
      else setEstado({ imagem: '', erro: r.dados?.erros?.map((e) => e.mensagem).join(' ') || mensagemDe(r, 'Não foi possível gerar a prévia.'), carregando: false });
    }, ESPERA_PREVIA_MS);
    return () => { vivo = false; clearTimeout(timer); };
  }, [nome, tema, titulo, texto]);

  return (
    <div className="adm-data-previa">
      <p className="adm-rotulo">Prévia do story</p>
      {estado.imagem
        ? <img src={estado.imagem} width="1080" height="1920" alt={`Story de ${nome}: ${titulo.replace(/\*/g, '')} ${texto}`} />
        : <div className="adm-data-previa-vazia">{estado.carregando ? 'Gerando…' : 'Preencha o nome e o título para ver a arte.'}</div>}
      <div role="status">
        {estado.imagem && estado.carregando && <p className="adm-ajuda">Atualizando…</p>}
        {estado.erro && <p className="adm-campo-erro">{estado.erro}</p>}
      </div>
    </div>
  );
}

function Editor({ inicial, aoSalvar, aoFechar }) {
  const [form, setForm] = useState(inicial);
  const [erros, setErros] = useState({});
  const [erroGeral, setErroGeral] = useState('');
  const [salvando, setSalvando] = useState(false);
  // O erro some assim que o campo muda; ao salvar, tudo é conferido de novo.
  const mudar = (campo) => (valor) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErros((e) => ({ ...e, [campo]: undefined }));
    setErroGeral('');
  };

  const submeter = async (e) => {
    e.preventDefault();
    const { ok, erros: lista } = validarData({ ...form, id: form.id || 'nova' });
    setErros(agruparPorCampo(lista));
    setErroGeral(ok ? '' : 'Corrija os campos destacados.');
    if (!ok) return;
    setSalvando(true);
    const r = await enviar('datas', { acao: 'salvar', item: form });
    setSalvando(false);
    if (r.ok) {
      aoSalvar(r.dados.item);
      return;
    }
    const doServidor = agruparPorCampo(r.dados?.erros);
    setErros(doServidor);
    setErroGeral(doServidor['']?.join(' ') || mensagemDe(r, 'Não foi possível salvar a data.'));
  };

  const texto = (campo) => (props) => (
    <input {...props} value={form[campo]} maxLength={LIMITES_DATAS[campo]} onChange={(e) => mudar(campo)(e.target.value)} autoComplete="off" />
  );

  return (
    <form className="adm-data-editor" onSubmit={submeter} noValidate>
      <div className="adm-formulario">
        {erroGeral && <Mensagem tipo="erro"><p>{erroGeral}</p></Mensagem>}
        <Campo id="adm-dt-nome" rotulo="Nome da data" ajuda="Aparece no selo, no alto da arte." erros={erros.nome}>{texto('nome')}</Campo>
        <CamposRegra regra={form.regra} onChange={mudar('regra')} erros={erros.regra} />
        <Campo id="adm-dt-hora" rotulo="Horário do story (Brasília)" erros={erros.hora}>
          {(props) => (
            <select {...props} value={form.hora} onChange={(e) => mudar('hora')(Number(e.target.value))}>
              {horasDoDia().slice(0, LIMITES_DATAS.hora + 1).map((h) => <option key={h} value={h}>{rotuloHora(h)}</option>)}
            </select>
          )}
        </Campo>
        <Campo id="adm-dt-tema" rotulo="Tema da arte" erros={erros.tema}>
          {(props) => (
            <select {...props} value={form.tema} onChange={(e) => mudar('tema')(e.target.value)}>
              {Object.entries(TEMAS).map(([v, rotulo]) => <option key={v} value={v}>{rotulo}</option>)}
            </select>
          )}
        </Campo>
        <Campo id="adm-dt-titulo" rotulo="Título" ajuda={`Até ${LIMITES_DATAS.titulo} caracteres. O trecho entre *asteriscos* sai colorido.`} erros={erros.titulo}>{texto('titulo')}</Campo>
        <Campo id="adm-dt-texto" rotulo="Mensagem" ajuda={`Até ${LIMITES_DATAS.texto} caracteres. Emojis não aparecem na arte.`} erros={erros.texto}>
          {(props) => <textarea {...props} rows={3} maxLength={LIMITES_DATAS.texto} value={form.texto} onChange={(e) => mudar('texto')(e.target.value)} />}
        </Campo>
        <label className="adm-check" htmlFor="adm-dt-ativo">
          <input id="adm-dt-ativo" type="checkbox" checked={form.ativo} onChange={(e) => mudar('ativo')(e.target.checked)} />
          <span className="adm-check-caixa" aria-hidden="true" />
          <span>Publicar o story automaticamente nesta data</span>
        </label>
      </div>
      <Previa form={form} />
      <div className="adm-modal-acoes">
        <button type="button" className="adm-botao adm-botao--secundario" onClick={aoFechar}>Cancelar</button>
        <Botao type="submit" className="adm-botao adm-botao--primario" carregando={salvando}>Salvar data</Botao>
      </div>
    </form>
  );
}

function Situacao({ data }) {
  if (!data.proxima) return <Selo>Encerrada</Selo>;
  return data.ativo ? <Selo tipo="ok">Ligada</Selo> : <Selo>Desligada</Selo>;
}

export default function Datas() {
  const { pode } = useSessao();
  const { adicionar } = useMensagens();
  const podeEditar = pode('agenda.editar');
  const [estado, setEstado] = useState({ carregando: true, dados: null, erro: '' });
  const [editando, setEditando] = useState(null);
  const [excluindo, setExcluindo] = useState(null);
  const [ocupado, setOcupado] = useState('');

  const carregar = useCallback(async () => {
    const r = await ler('datas');
    if (r.ok) setEstado({ carregando: false, dados: r.dados, erro: '' });
    else setEstado((e) => ({ carregando: false, dados: e.dados, erro: mensagemDe(r, 'Não foi possível carregar as datas.') }));
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const { dados } = estado;
  const datas = [...(dados?.datas || [])].sort((a, b) => (a.proxima || '9999').localeCompare(b.proxima || '9999'));

  const relatarSalva = (item) => {
    const dia = item.proxima;
    if (!item.ativo) adicionar('status', `${item.nome} salva e desligada: o story não sai enquanto ela estiver assim.`);
    else if (!dia) adicionar('aviso', `${item.nome} salva, mas nenhum story vai sair: o prazo já passou ou o story deste ano já foi publicado.`);
    else if (dia === dados.hoje) adicionar('status', `${item.nome} salva. É hoje: se o horário já passou, o story sai na próxima hora cheia.`);
    else adicionar('status', `${item.nome} salva. O story sai em ${formatarDia(dia)}, às ${rotuloHora(item.hora)}.`);
    carregar();
  };

  const alternar = async (data) => {
    setOcupado(data.id);
    const r = await enviar('datas', { acao: 'ligar', id: data.id, ativo: !data.ativo });
    setOcupado('');
    if (r.ok) {
      relatarSalva(r.dados.item);
      return;
    }
    adicionar('erro', r.dados?.erros?.map((e) => e.mensagem).join(' ') || mensagemDe(r, 'Não foi possível alterar a data.'));
    carregar();
  };

  const excluir = async () => {
    setOcupado(excluindo.id);
    const r = await enviar('datas', { acao: 'excluir', id: excluindo.id });
    setOcupado('');
    setExcluindo(null);
    if (r.ok) adicionar('status', `${excluindo.nome} foi excluída.`);
    else adicionar('erro', mensagemDe(r, 'Não foi possível excluir a data.'));
    carregar();
  };

  return (
    <Pagina
      titulo="Datas comemorativas"
      descricao="No dia e no horário de cada data ligada, o story sai sozinho no Instagram da HDL, com a arte e a mensagem definidas aqui."
      acoes={podeEditar && dados && (
        <button type="button" className="adm-botao adm-botao--primario" onClick={() => setEditando(NOVA)}>
          <CalendarPlus size={16} aria-hidden="true" /> Nova data
        </button>
      )}
    >
      {estado.carregando && <Carregando />}
      {estado.erro && <Mensagem tipo="erro"><p>{estado.erro}</p></Mensagem>}
      {dados && !dados.instagramAtivo && (
        <Mensagem tipo="aviso"><p>A postagem no Instagram está desligada em <a href="#/agendamentos">Agendamentos</a>. Enquanto estiver assim, nenhuma data é publicada.</p></Mensagem>
      )}
      {dados && datas.length === 0 && <p className="adm-vazio">Nenhuma data cadastrada.</p>}
      {datas.length > 0 && (
        <div className="adm-tabela-rolagem">
          <table className="adm-tabela">
            <caption className="adm-sr">Datas comemorativas, da mais próxima para a mais distante</caption>
            <thead>
              <tr>
                <th scope="col">Data</th>
                <th scope="col">Próximo story</th>
                <th scope="col">Situação</th>
                <th scope="col" className="adm-data-quebra">Publicado este ano</th>
                {podeEditar && <th scope="col"><span className="adm-sr">Ações</span></th>}
              </tr>
            </thead>
            <tbody>
              {datas.map((d) => (
                <tr key={d.id}>
                  <th scope="row" className="adm-celula-titulo">{d.nome}<div className="adm-ajuda">{descreverRegra(d.regra)}</div></th>
                  <td className="adm-nowrap">{d.proxima ? `${formatarDia(d.proxima)}, ${rotuloHora(d.hora)}` : '—'}</td>
                  <td><Situacao data={d} /></td>
                  <td className="adm-nowrap">{d.publicadoEm ? dataHoraBrasilia(d.publicadoEm) : '—'}</td>
                  {podeEditar && (
                    <td>
                      <div className="adm-botoes adm-botoes--tabela adm-data-acoes">
                        <button type="button" className="adm-botao adm-botao--secundario adm-botao--pequeno" onClick={() => setEditando(d)}>
                          <Pencil size={14} aria-hidden="true" /> Editar<span className="adm-sr"> {d.nome}</span>
                        </button>
                        <Botao className="adm-botao adm-botao--secundario adm-botao--pequeno" carregando={ocupado === d.id} onClick={() => alternar(d)}>
                          <Power size={14} aria-hidden="true" /> {d.ativo ? 'Desligar' : 'Ligar'}<span className="adm-sr"> {d.nome}</span>
                        </Botao>
                        <button type="button" className="adm-botao adm-botao--perigo-contorno adm-botao--pequeno" onClick={() => setExcluindo(d)}>
                          <Trash2 size={14} aria-hidden="true" /> Excluir<span className="adm-sr"> {d.nome}</span>
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dados && !podeEditar && <p className="adm-ajuda">Só administradores e editores alteram as datas.</p>}

      <Modal aberto={Boolean(editando)} onFechar={() => setEditando(null)} titulo={editando?.id ? `Editar ${editando.nome}` : 'Nova data comemorativa'} largo>
        {editando && (
          <Editor
            inicial={editando}
            aoFechar={() => setEditando(null)}
            aoSalvar={(item) => { setEditando(null); relatarSalva(item); }}
          />
        )}
      </Modal>
      <ModalConfirmar
        aberto={Boolean(excluindo)}
        titulo={`Excluir ${excluindo?.nome}?`}
        rotuloConfirmar="Excluir data"
        perigo
        ocupado={Boolean(ocupado)}
        onCancelar={() => setExcluindo(null)}
        onConfirmar={excluir}
      >
        <p>O story desta data deixa de sair. Para só pausar, use Desligar: o texto e a arte ficam guardados.</p>
      </ModalConfirmar>
    </Pagina>
  );
}
