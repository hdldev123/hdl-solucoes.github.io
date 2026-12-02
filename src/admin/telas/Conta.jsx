import { useState } from 'react';
import { PAPEIS, PERMISSOES } from '../../cms/permissoes.js';
import { enviar, mensagemDe } from '../api.js';
import { useSessao } from '../Contexto.jsx';
import { Botao, Mensagem, Pagina } from '../ui.jsx';

export default function Conta() {
  const { usuario } = useSessao();
  const [c, setC] = useState({ atual: '', nova: '', confirmacao: '' });
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const mudar = (k) => (e) => setC((x) => ({ ...x, [k]: e.target.value }));
  const papel = PAPEIS[usuario.papel];

  const submeter = async (e) => {
    e.preventDefault();
    setErro('');
    setOk(false);
    if (!c.atual) return setErro('Informe a senha atual.');
    if (c.nova.length < 10) return setErro('A nova senha precisa ter pelo menos 10 caracteres.');
    if (c.nova !== c.confirmacao) return setErro('A confirmação não confere com a nova senha.');
    if (c.nova === c.atual) return setErro('A nova senha precisa ser diferente da atual.');
    setOcupado(true);
    const r = await enviar('senha', { senhaAtual: c.atual, novaSenha: c.nova });
    setOcupado(false);
    if (!r.ok) return setErro(mensagemDe(r));
    setC({ atual: '', nova: '', confirmacao: '' });
    return setOk(true);
  };

  return (
    <Pagina titulo="Minha conta">
      <div className="adm-grade-cartoes">
        <section className="adm-cartao">
          <h2 className="adm-cartao-titulo">Seus dados</h2>
          <dl className="adm-lista-def">
            <div><dt>Nome</dt><dd>{usuario.nome}</dd></div>
            <div><dt>E-mail</dt><dd>{usuario.email}</dd></div>
            <div><dt>Papel</dt><dd>{papel?.rotulo || usuario.papel}</dd></div>
          </dl>
          <p className="adm-ajuda">{papel?.descricao}</p>
          <h3 className="adm-subtitulo">O que você pode fazer</h3>
          <ul className="adm-lista-simples">
            {(usuario.permissoes || []).map((p) => <li key={p}>{PERMISSOES[p] || p}</li>)}
          </ul>
        </section>

        <section className="adm-cartao" aria-labelledby="adm-troca-senha">
          <h2 className="adm-cartao-titulo" id="adm-troca-senha">Trocar senha</h2>
          {erro && <Mensagem tipo="erro"><p>{erro}</p></Mensagem>}
          {ok && <Mensagem tipo="status"><p>Senha alterada com sucesso.</p></Mensagem>}
          <form className="adm-formulario" onSubmit={submeter} noValidate>
            <div className="adm-campo">
              <label className="adm-rotulo" htmlFor="adm-senha-atual">Senha atual</label>
              <input id="adm-senha-atual" className="adm-entrada" type="password" autoComplete="current-password" value={c.atual} onChange={mudar('atual')} />
            </div>
            <div className="adm-campo">
              <label className="adm-rotulo" htmlFor="adm-senha-nova">Nova senha</label>
              <input id="adm-senha-nova" className="adm-entrada" type="password" autoComplete="new-password" value={c.nova} onChange={mudar('nova')} aria-describedby="adm-senha-nova-ajuda" />
              <p className="adm-ajuda" id="adm-senha-nova-ajuda">Mínimo de 10 caracteres.</p>
            </div>
            <div className="adm-campo">
              <label className="adm-rotulo" htmlFor="adm-senha-conf">Confirmar nova senha</label>
              <input id="adm-senha-conf" className="adm-entrada" type="password" autoComplete="new-password" value={c.confirmacao} onChange={mudar('confirmacao')} />
            </div>
            <Botao type="submit" className="adm-botao adm-botao--primario" carregando={ocupado}>Trocar senha</Botao>
          </form>
        </section>
      </div>
    </Pagina>
  );
}
