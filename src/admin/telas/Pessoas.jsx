import { useCallback, useEffect, useState } from 'react';
import { Check, KeyRound, Minus, ShieldOff, UserCheck, UserMinus, UserPlus, Users } from 'lucide-react';
import { PAPEIS, PERMISSOES } from '../../cms/permissoes.js';
import { enviar, ler, mensagemDe } from '../api.js';
import { useMensagens, useSessao } from '../Contexto.jsx';
import { emailValido, formatarData } from '../logica.js';
import {
  Botao, Carregando, Mensagem, Modal, Pagina, Selo,
} from '../ui.jsx';

const SENHA_MIN = 10;
const rotuloPapel = (p) => PAPEIS[p]?.rotulo || p;

function SelectPapel({ id, valor, onChange }) {
  return (
    <select id={id} className="adm-entrada" value={valor} onChange={(e) => onChange(e.target.value)}>
      {Object.entries(PAPEIS).map(([chave, p]) => <option key={chave} value={chave}>{p.rotulo}</option>)}
    </select>
  );
}

function FormularioNovaPessoa({ aoCriar }) {
  const [c, setC] = useState({ nome: '', email: '', papel: 'redator', senha: '' });
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const mudar = (k) => (e) => setC((x) => ({ ...x, [k]: e.target.value }));

  const submeter = async (e) => {
    e.preventDefault();
    setErro('');
    if (!c.nome.trim()) return setErro('Informe o nome.');
    if (!emailValido(c.email)) return setErro('Informe um e-mail válido.');
    if (c.senha.length < SENHA_MIN) return setErro(`A senha inicial precisa ter pelo menos ${SENHA_MIN} caracteres.`);
    setOcupado(true);
    const r = await enviar('usuarios', {
      acao: 'criar', nome: c.nome.trim(), email: c.email.trim(), papel: c.papel, senha: c.senha,
    });
    setOcupado(false);
    if (!r.ok) return setErro(mensagemDe(r));
    setC({ nome: '', email: '', papel: 'redator', senha: '' });
    return aoCriar(r.dados.usuario);
  };

  return (
    <section className="adm-cartao" aria-labelledby="adm-nova-pessoa">
      <h2 className="adm-cartao-titulo" id="adm-nova-pessoa"><UserPlus size={18} aria-hidden="true" /> Adicionar pessoa</h2>
      {erro && <Mensagem tipo="erro"><p>{erro}</p></Mensagem>}
      <form className="adm-formulario adm-formulario--grade" onSubmit={submeter} noValidate>
        <div className="adm-campo">
          <label className="adm-rotulo" htmlFor="adm-p-nome">Nome</label>
          <input id="adm-p-nome" className="adm-entrada" value={c.nome} onChange={mudar('nome')} autoComplete="off" />
        </div>
        <div className="adm-campo">
          <label className="adm-rotulo" htmlFor="adm-p-email">E-mail</label>
          <input id="adm-p-email" className="adm-entrada" type="email" value={c.email} onChange={mudar('email')} autoComplete="off" />
        </div>
        <div className="adm-campo">
          <label className="adm-rotulo" htmlFor="adm-p-papel">Papel</label>
          <SelectPapel id="adm-p-papel" valor={c.papel} onChange={(v) => setC((x) => ({ ...x, papel: v }))} />
          <p className="adm-ajuda">{PAPEIS[c.papel]?.descricao}</p>
        </div>
        <div className="adm-campo">
          <label className="adm-rotulo" htmlFor="adm-p-senha">Senha inicial</label>
          <input id="adm-p-senha" className="adm-entrada" type="password" value={c.senha} onChange={mudar('senha')} autoComplete="new-password" aria-describedby="adm-p-senha-ajuda" />
          <p className="adm-ajuda" id="adm-p-senha-ajuda">Mínimo de {SENHA_MIN} caracteres. Combine com a pessoa um canal seguro para entregá-la.</p>
        </div>
        <div className="adm-formulario-acao">
          <Botao type="submit" className="adm-botao adm-botao--primario" carregando={ocupado}>Adicionar pessoa</Botao>
        </div>
      </form>
    </section>
  );
}

function MatrizPermissoes() {
  const papeis = Object.entries(PAPEIS);
  return (
    <section className="adm-cartao" aria-labelledby="adm-matriz">
      <h2 className="adm-cartao-titulo" id="adm-matriz">Papéis e permissões</h2>
      <ul className="adm-papeis">
        {papeis.map(([chave, p]) => (
          <li key={chave}><strong>{p.rotulo}.</strong> {p.descricao}</li>
        ))}
      </ul>
      <div className="adm-tabela-rolagem">
        <table className="adm-tabela adm-tabela--matriz">
          <caption className="adm-sr">Permissões de cada papel</caption>
          <thead>
            <tr>
              <th scope="col">Permissão</th>
              {papeis.map(([chave, p]) => <th scope="col" key={chave} className="adm-centro">{p.rotulo}</th>)}
            </tr>
          </thead>
          <tbody>
            {Object.entries(PERMISSOES).map(([chave, descricao]) => (
              <tr key={chave}>
                <th scope="row">{descricao}</th>
                {papeis.map(([papel, p]) => {
                  const tem = p.permissoes.includes(chave);
                  return (
                    <td key={papel} className="adm-centro">
                      {tem ? <Check size={18} aria-hidden="true" className="adm-sim" /> : <Minus size={18} aria-hidden="true" className="adm-nao" />}
                      <span className="adm-sr">{tem ? 'Sim' : 'Não'}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function Pessoas() {
  const { usuario: eu } = useSessao();
  const { adicionar } = useMensagens();
  const [estado, setEstado] = useState({ carregando: true, usuarios: [], erro: '' });
  const [acao, setAcao] = useState(null); // { tipo: 'papel'|'senha', pessoa }
  const [papel, setPapel] = useState('redator');
  const [senha, setSenha] = useState('');
  const [erroModal, setErroModal] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    const r = await ler('usuarios');
    if (r.ok) setEstado({ carregando: false, usuarios: r.dados.usuarios || [], erro: '' });
    else setEstado({ carregando: false, usuarios: [], erro: mensagemDe(r, 'Não foi possível carregar as pessoas.') });
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const fechar = () => { setAcao(null); setSenha(''); setErroModal(''); };
  const abrir = (tipo, pessoa) => { setAcao({ tipo, pessoa }); setPapel(pessoa.papel); setSenha(''); setErroModal(''); };

  const chamar = async (corpo, sucesso) => {
    setOcupado(true);
    const r = await enviar('usuarios', corpo);
    setOcupado(false);
    if (!r.ok) return mensagemDe(r);
    adicionar('status', sucesso);
    await carregar();
    return null;
  };

  const confirmarModal = async (e) => {
    e.preventDefault();
    const { tipo, pessoa } = acao;
    if (tipo === 'senha' && senha.length < SENHA_MIN) { setErroModal(`A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`); return; }
    const erro = tipo === 'papel'
      ? await chamar({ acao: 'atualizar', email: pessoa.email, papel }, `Papel de ${pessoa.nome} alterado para ${rotuloPapel(papel)}.`)
      : await chamar({ acao: 'senha', email: pessoa.email, senha }, `Senha de ${pessoa.nome} redefinida. As sessões dela foram encerradas.`);
    if (erro) setErroModal(erro); else fechar();
  };

  const alternarAtivo = async (pessoa) => {
    const desativar = pessoa.ativo !== false;
    const texto = desativar
      ? `Desativar ${pessoa.nome}? A pessoa perde o acesso e as sessões abertas são encerradas.`
      : `Reativar ${pessoa.nome}?`;
    if (!window.confirm(texto)) return;
    const erro = await chamar(
      { acao: desativar ? 'desativar' : 'ativar', email: pessoa.email },
      desativar ? `${pessoa.nome} foi desativada.` : `${pessoa.nome} foi reativada.`,
    );
    if (erro) adicionar('erro', erro);
  };

  const zerar2fa = async (pessoa) => {
    if (!window.confirm(`Redefinir a verificação em duas etapas de ${pessoa.nome}? No próximo login a pessoa cadastra o app autenticador de novo.`)) return;
    const erro = await chamar({ acao: 'zerar-2fa', email: pessoa.email }, `Verificação em duas etapas de ${pessoa.nome} redefinida. Ela cadastra de novo no próximo login.`);
    if (erro) adicionar('erro', erro);
  };

  return (
    <Pagina titulo="Pessoas" descricao="Quem acessa o painel e o que cada papel pode fazer.">
      <Mensagem tipo="info">
        <p>Só e-mails autorizados na variável de ambiente <code>CMS_EMAILS_PERMITIDOS</code> (na Vercel) podem ter acesso ao painel. Para adicionar alguém novo, inclua o e-mail na lista antes de cadastrar a pessoa. Toda conta usa verificação em duas etapas por app autenticador.</p>
      </Mensagem>
      {estado.carregando && <Carregando />}
      {estado.erro && <Mensagem tipo="erro"><p>{estado.erro}</p></Mensagem>}
      {!estado.carregando && !estado.erro && (
        <div className="adm-tabela-rolagem">
          <table className="adm-tabela">
            <caption className="adm-sr">Pessoas com acesso ao painel</caption>
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">E-mail</th>
                <th scope="col">Papel</th>
                <th scope="col">Situação</th>
                <th scope="col">2 etapas</th>
                <th scope="col">Último acesso</th>
                <th scope="col"><span className="adm-sr">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {estado.usuarios.map((p) => {
                const sou = p.email === eu.email;
                const ativo = p.ativo !== false;
                return (
                  <tr key={p.email}>
                    <th scope="row" className="adm-celula-titulo">{p.nome}{sou && <> <Selo tipo="info">Você</Selo></>}</th>
                    <td>{p.email}</td>
                    <td>{rotuloPapel(p.papel)}</td>
                    <td>{ativo ? <Selo tipo="ok">Ativa</Selo> : <Selo>Desativada</Selo>}</td>
                    <td>{p.doisFatores ? <Selo tipo="ok">Ativa</Selo> : <Selo tipo="aviso">Pendente</Selo>}</td>
                    <td className="adm-nowrap">{formatarData(p.ultimoAcesso)}</td>
                    <td>
                      <div className="adm-botoes adm-botoes--tabela">
                        <button type="button" className="adm-botao adm-botao--secundario adm-botao--pequeno" disabled={sou} onClick={() => abrir('papel', p)}>
                          <Users size={14} aria-hidden="true" /> Trocar papel<span className="adm-sr"> de {p.nome}</span>
                        </button>
                        <button type="button" className="adm-botao adm-botao--secundario adm-botao--pequeno" onClick={() => abrir('senha', p)}>
                          <KeyRound size={14} aria-hidden="true" /> Redefinir senha<span className="adm-sr"> de {p.nome}</span>
                        </button>
                        <button type="button" className="adm-botao adm-botao--secundario adm-botao--pequeno" onClick={() => zerar2fa(p)}>
                          <ShieldOff size={14} aria-hidden="true" /> Redefinir 2 etapas<span className="adm-sr"> de {p.nome}</span>
                        </button>
                        <button type="button" className={ativo ? 'adm-botao adm-botao--perigo-contorno adm-botao--pequeno' : 'adm-botao adm-botao--secundario adm-botao--pequeno'} disabled={sou} onClick={() => alternarAtivo(p)}>
                          {ativo ? <UserMinus size={14} aria-hidden="true" /> : <UserCheck size={14} aria-hidden="true" />}
                          {ativo ? 'Desativar' : 'Ativar'}<span className="adm-sr"> {p.nome}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <FormularioNovaPessoa aoCriar={(u) => { adicionar('status', `${u?.nome || 'Pessoa'} foi adicionada.`); carregar(); }} />
      <MatrizPermissoes />

      <Modal aberto={Boolean(acao)} onFechar={fechar} titulo={acao?.tipo === 'papel' ? `Trocar papel de ${acao?.pessoa.nome}` : `Redefinir senha de ${acao?.pessoa.nome}`}>
        {acao && (
          <form className="adm-formulario" onSubmit={confirmarModal} noValidate>
            {erroModal && <Mensagem tipo="erro"><p>{erroModal}</p></Mensagem>}
            {acao.tipo === 'papel' ? (
              <div className="adm-campo">
                <label className="adm-rotulo" htmlFor="adm-modal-papel">Papel</label>
                <SelectPapel id="adm-modal-papel" valor={papel} onChange={setPapel} />
                <p className="adm-ajuda">{PAPEIS[papel]?.descricao}</p>
              </div>
            ) : (
              <div className="adm-campo">
                <label className="adm-rotulo" htmlFor="adm-modal-senha">Nova senha</label>
                <input id="adm-modal-senha" className="adm-entrada" type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} aria-describedby="adm-modal-senha-ajuda" />
                <p className="adm-ajuda" id="adm-modal-senha-ajuda">Mínimo de {SENHA_MIN} caracteres. As sessões abertas desta pessoa serão encerradas.</p>
              </div>
            )}
            <div className="adm-modal-acoes">
              <button type="button" className="adm-botao adm-botao--secundario" onClick={fechar}>Cancelar</button>
              <Botao type="submit" className="adm-botao adm-botao--primario" carregando={ocupado}>Salvar</Botao>
            </div>
          </form>
        )}
      </Modal>
    </Pagina>
  );
}
