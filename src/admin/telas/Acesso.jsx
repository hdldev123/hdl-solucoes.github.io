import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import logoClaro from '../../assets/logo-hdl-claro.webp';
import logoEscuro from '../../assets/logo-hdl-escuro.webp';
import { enviar, mensagemDe } from '../api.js';
import { emailValido, formatarEspera } from '../logica.js';
import { Mensagem } from '../ui.jsx';

function Cartao({ titulo, descricao, children }) {
  return (
    <main className="adm-acesso" id="adm-conteudo">
      <div className="adm-acesso-cartao">
        <img className="adm-acesso-logo adm-logo-claro" src={logoClaro} alt="HDL Soluções" width="600" height="358" />
        <img className="adm-acesso-logo adm-logo-escuro" src={logoEscuro} alt="" aria-hidden="true" width="600" height="358" />
        <h1 className="adm-titulo adm-titulo--acesso">{titulo}</h1>
        {descricao && <p className="adm-descricao">{descricao}</p>}
        {children}
      </div>
    </main>
  );
}

function Entrada({ id, rotulo, ajuda, ...rest }) {
  return (
    <div className="adm-campo">
      <label className="adm-rotulo" htmlFor={id}>{rotulo}</label>
      <input id={id} className="adm-entrada" aria-describedby={ajuda ? `${id}-ajuda` : undefined} {...rest} />
      {ajuda && <p className="adm-ajuda" id={`${id}-ajuda`}>{ajuda}</p>}
    </div>
  );
}

function agrupar(segredo) {
  return String(segredo || '').replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();
}

/** Campo do código de 6 dígitos + envio para entrar-totp. */
function PassoCodigo({ desafio, aoEntrar, aoExpirar, rotuloBotao = 'Verificar e entrar' }) {
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const submeter = async (e) => {
    e.preventDefault();
    if (codigo.length !== 6) { setErro('Digite os 6 dígitos do código.'); return; }
    setOcupado(true);
    setErro('');
    const r = await enviar('entrar-totp', { desafio, codigo });
    setOcupado(false);
    if (r.ok) { aoEntrar(r.dados.usuario); return; }
    if (r.status === 410) { aoExpirar(mensagemDe(r, 'O código expirou. Entre de novo.')); return; }
    setErro(mensagemDe(r, 'Código inválido.'));
    setCodigo('');
  };

  return (
    <form className="adm-formulario" onSubmit={submeter} noValidate>
      {erro && <Mensagem tipo="erro"><p>{erro}</p></Mensagem>}
      <Entrada
        id="adm-codigo"
        rotulo="Código de 6 dígitos do app autenticador"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        pattern="[0-9]*"
        value={codigo}
        onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))}
        autoFocus
      />
      <button type="submit" className="adm-botao adm-botao--primario adm-botao--bloco" disabled={ocupado}>
        {ocupado && <Loader2 size={16} className="adm-giro" aria-hidden="true" />} {rotuloBotao}
      </button>
    </form>
  );
}

function CadastroTotp({ etapa, aoEntrar, aoExpirar }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(String(etapa.segredo).replace(/\s+/g, ''));
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch { /* o usuário ainda pode selecionar a chave */ }
  };
  return (
    <Cartao
      titulo="Configure a verificação em duas etapas"
      descricao="Para proteger o painel, toda conta usa um código que muda a cada 30 segundos."
    >
      <ol className="adm-passos">
        <li>Abra um app autenticador (Google Authenticator, Microsoft Authenticator, 1Password ou Authy).</li>
        <li>Adicione uma conta usando a chave abaixo (ou toque em “Abrir no app autenticador” no celular).</li>
        <li>Digite o código de 6 dígitos que o app mostrar.</li>
      </ol>
      <div className="adm-segredo">
        <code aria-label="Chave de configuração">{agrupar(etapa.segredo)}</code>
        <button type="button" className="adm-botao adm-botao--secundario adm-botao--pequeno" onClick={copiar}>
          {copiado ? 'Copiada' : 'Copiar'}
        </button>
      </div>
      {etapa.otpauth && (
        <a className="adm-botao adm-botao--secundario adm-botao--bloco" href={etapa.otpauth}>Abrir no app autenticador</a>
      )}
      <PassoCodigo desafio={etapa.desafio} aoEntrar={aoEntrar} aoExpirar={aoExpirar} rotuloBotao="Confirmar e entrar" />
    </Cartao>
  );
}

export function TelaEntrar({ aoEntrar }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [etapa, setEtapa] = useState(null); // { etapa, desafio, segredo?, otpauth? }

  const expirou = (msg) => { setEtapa(null); setSenha(''); setErro(msg); };

  const submeter = async (e) => {
    e.preventDefault();
    if (!email.trim() || !senha) {
      setErro('Informe e-mail e senha.');
      return;
    }
    setOcupado(true);
    setErro('');
    const r = await enviar('entrar', { email: email.trim(), senha });
    setOcupado(false);
    if (r.ok) {
      setSenha('');
      if (r.dados?.etapa === 'totp' || r.dados?.etapa === 'cadastrar-totp') setEtapa(r.dados);
      else if (r.dados?.usuario) aoEntrar(r.dados.usuario);
      else setErro('Resposta inesperada do servidor.');
      return;
    }
    if (r.status === 429) {
      const espera = r.retryAfter ? ` Tente de novo em ${formatarEspera(r.retryAfter)}.` : '';
      setErro(`${mensagemDe(r, 'Muitas tentativas.')}${espera}`);
    } else {
      setErro(mensagemDe(r, 'E-mail ou senha inválidos.'));
    }
  };

  if (etapa?.etapa === 'cadastrar-totp') return <CadastroTotp etapa={etapa} aoEntrar={aoEntrar} aoExpirar={expirou} />;
  if (etapa?.etapa === 'totp') {
    return (
      <Cartao titulo="Verificação em duas etapas" descricao="Abra o app autenticador e digite o código de 6 dígitos.">
        <PassoCodigo desafio={etapa.desafio} aoEntrar={aoEntrar} aoExpirar={expirou} />
        <button type="button" className="adm-botao adm-botao--texto adm-botao--bloco" onClick={() => setEtapa(null)}>Voltar</button>
      </Cartao>
    );
  }

  return (
    <Cartao titulo="Entrar no painel" descricao="Use o e-mail e a senha cadastrados pelo administrador.">
      {erro && <Mensagem tipo="erro"><p>{erro}</p></Mensagem>}
      <form className="adm-formulario" onSubmit={submeter} noValidate>
        <Entrada id="adm-email" rotulo="E-mail" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        <Entrada id="adm-senha" rotulo="Senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
        <button type="submit" className="adm-botao adm-botao--primario adm-botao--bloco" disabled={ocupado}>
          {ocupado && <Loader2 size={16} className="adm-giro" aria-hidden="true" />} Entrar
        </button>
      </form>
      <p className="adm-ajuda adm-centro"><a href="/">Voltar ao site</a></p>
    </Cartao>
  );
}

export function TelaInstalar({ aoEntrar }) {
  const [campos, setCampos] = useState({ token: '', nome: '', email: '', senha: '', confirmacao: '' });
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [etapa, setEtapa] = useState(null);
  const mudar = (chave) => (e) => setCampos((c) => ({ ...c, [chave]: e.target.value }));

  const submeter = async (e) => {
    e.preventDefault();
    setErro('');
    if (!campos.token.trim()) return setErro('Informe o token de instalação.');
    if (!campos.nome.trim()) return setErro('Informe seu nome.');
    if (!emailValido(campos.email)) return setErro('Informe um e-mail válido.');
    if (campos.senha.length < 10) return setErro('A senha precisa ter pelo menos 10 caracteres.');
    if (campos.senha !== campos.confirmacao) return setErro('A confirmação da senha não confere.');
    setOcupado(true);
    const r = await enviar('instalar', {
      token: campos.token.trim(), nome: campos.nome.trim(), email: campos.email.trim(), senha: campos.senha,
    });
    setOcupado(false);
    if (r.ok) {
      if (r.dados?.etapa === 'cadastrar-totp') setEtapa(r.dados);
      else aoEntrar(r.dados?.usuario, { instalado: true });
      return undefined;
    }
    return setErro(r.status === 403
      ? `${mensagemDe(r, 'Instalação recusada.')} Confira o token (variável CMS_SETUP_TOKEN na Vercel).`
      : mensagemDe(r));
  };

  if (etapa) {
    return (
      <CadastroTotp
        etapa={etapa}
        aoEntrar={aoEntrar}
        aoExpirar={() => aoEntrar()}
      />
    );
  }

  return (
    <Cartao
      titulo="Instalação do painel"
      descricao="Ainda não há ninguém cadastrado. Crie a conta do primeiro administrador com o token de instalação."
    >
      {erro && <Mensagem tipo="erro"><p>{erro}</p></Mensagem>}
      <form className="adm-formulario" onSubmit={submeter} noValidate>
        <Entrada id="adm-token" rotulo="Token de instalação" ajuda="Valor da variável CMS_SETUP_TOKEN configurada na Vercel." type="password" autoComplete="off" value={campos.token} onChange={mudar('token')} autoFocus />
        <Entrada id="adm-nome" rotulo="Nome" autoComplete="name" value={campos.nome} onChange={mudar('nome')} />
        <Entrada id="adm-email" rotulo="E-mail" type="email" autoComplete="username" value={campos.email} onChange={mudar('email')} />
        <Entrada id="adm-senha" rotulo="Senha" ajuda="Mínimo de 10 caracteres." type="password" autoComplete="new-password" value={campos.senha} onChange={mudar('senha')} />
        <Entrada id="adm-confirmacao" rotulo="Confirmar senha" type="password" autoComplete="new-password" value={campos.confirmacao} onChange={mudar('confirmacao')} />
        <button type="submit" className="adm-botao adm-botao--primario adm-botao--bloco" disabled={ocupado}>
          {ocupado && <Loader2 size={16} className="adm-giro" aria-hidden="true" />} Criar administrador
        </button>
      </form>
    </Cartao>
  );
}

export function TelaErroCarga({ mensagem, aoTentar }) {
  return (
    <Cartao titulo="Painel indisponível" descricao={mensagem}>
      <button type="button" className="adm-botao adm-botao--primario adm-botao--bloco" onClick={aoTentar}>Tentar de novo</button>
    </Cartao>
  );
}
