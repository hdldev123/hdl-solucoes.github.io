import { createContext, useContext, useEffect, useState } from 'react';
import {
  ArrowDown, ArrowUp, ImageIcon, Plus, Trash2,
  Smartphone, Wind, Map as IconeMapa, Utensils, Code2, Briefcase, BookOpen, Mail, Globe, Shield, Database,
  Cpu, Rocket, Users, Layers, Zap, Heart, Cloud, BarChart3, ShoppingCart, Truck, Stethoscope,
  GraduationCap, Leaf,
} from 'lucide-react';
import { itemVazio } from '../cms/esquema.js';
import {
  atualizarItem, caminhoCampo, caminhoItem, chaveItem, errosSob, herdarChave, idDoCampo,
  moverItem, removerItem, tituloDoItem,
} from './logica.js';

const ICONES = {
  Map: IconeMapa,
  Smartphone, Wind, Utensils, Code2, Briefcase, BookOpen, Mail, Globe, Shield, Database,
  Cpu, Rocket, Users, Layers, Zap, Heart, Cloud, BarChart3, ShoppingCart, Truck, Stethoscope,
  GraduationCap, Leaf,
};

// erros: [{ caminho, mensagem }] (cliente + servidor); abrirBiblioteca(callback) ou null.
const CampoContext = createContext({ erros: [], abrirBiblioteca: null });
export const CampoProvider = CampoContext.Provider;

function Obrigatorio() {
  return (
    <>
      <span className="adm-obrig" aria-hidden="true"> *</span>
      <span className="adm-sr"> (obrigatório)</span>
    </>
  );
}

function Contador({ n, max }) {
  if (!max) return null;
  const classe = n > max ? 'adm-contador adm-contador--excedeu' : n > max * 0.9 ? 'adm-contador adm-contador--perto' : 'adm-contador';
  return <span className={classe} aria-hidden="true">{n}/{max}</span>;
}

function Mensagens({ id, mensagens }) {
  if (!mensagens.length) return null;
  return (
    <p className="adm-campo-erro" id={id} role="alert">
      {mensagens.map((m, i) => <span key={i}>{m}</span>)}
    </p>
  );
}

function useErrosDe(caminho) {
  const { erros } = useContext(CampoContext);
  return erros.filter((e) => e.caminho === caminho).map((e) => e.mensagem);
}

function descreve(...ids) {
  const v = ids.filter(Boolean).join(' ');
  return v || undefined;
}

const DICAS_LINK = 'Formatos aceitos: #âncora, /caminho, https://…, mailto: ou tel:. Use {email} para o e-mail de contato do site.';

/** Renderiza um campo do esquema (recursivo para listas). */
export default function FormularioCampo({ campo, valor, onChange, caminho }) {
  switch (campo.tipo) {
    case 'lista': return <CampoLista campo={campo} valor={valor} onChange={onChange} caminho={caminho} />;
    case 'listaTexto': return <CampoListaTexto campo={campo} valor={valor} onChange={onChange} caminho={caminho} />;
    case 'booleano': return <CampoBooleano campo={campo} valor={valor} onChange={onChange} caminho={caminho} />;
    case 'selecao': return <CampoSelecao campo={campo} valor={valor} onChange={onChange} caminho={caminho} />;
    case 'imagem': return <CampoImagem campo={campo} valor={valor} onChange={onChange} caminho={caminho} />;
    default: return <CampoTexto campo={campo} valor={valor} onChange={onChange} caminho={caminho} />;
  }
}

function RotuloCampo({ campo, id, extra }) {
  return (
    <div className="adm-rotulo-linha">
      <label htmlFor={id} className="adm-rotulo">
        {campo.rotulo}
        {campo.obrigatorio && <Obrigatorio />}
      </label>
      {extra}
    </div>
  );
}

function Ajuda({ id, texto }) {
  return texto ? <p className="adm-ajuda" id={id}>{texto}</p> : null;
}

function CampoTexto({ campo, valor, onChange, caminho }) {
  const id = idDoCampo(caminho);
  const erros = useErrosDe(caminho);
  const texto = typeof valor === 'string' ? valor : '';
  const longo = campo.tipo === 'textoLongo';
  const ajuda = campo.ajuda || (campo.tipo === 'link' ? DICAS_LINK : '');
  const comum = {
    id,
    value: texto,
    onChange: (e) => onChange(e.target.value),
    'aria-invalid': erros.length ? true : undefined,
    'aria-required': campo.obrigatorio || undefined,
    'aria-describedby': descreve(ajuda && `${id}-ajuda`, erros.length && `${id}-erro`),
    className: 'adm-entrada',
    spellCheck: campo.tipo === 'email' || campo.tipo === 'link' ? false : undefined,
  };
  return (
    <div className="adm-campo">
      <RotuloCampo campo={campo} id={id} extra={<Contador n={texto.length} max={campo.max} />} />
      {longo ? (
        <textarea {...comum} rows={Math.min(8, Math.max(3, Math.ceil((campo.max || 200) / 100)))} />
      ) : (
        <input
          {...comum}
          type={campo.tipo === 'email' ? 'email' : 'text'}
          inputMode={campo.tipo === 'link' ? 'url' : undefined}
          autoComplete="off"
        />
      )}
      <Ajuda id={`${id}-ajuda`} texto={ajuda} />
      <Mensagens id={`${id}-erro`} mensagens={erros} />
    </div>
  );
}

function CampoBooleano({ campo, valor, onChange, caminho }) {
  const id = idDoCampo(caminho);
  const erros = useErrosDe(caminho);
  return (
    <div className="adm-campo adm-campo--check">
      <label className="adm-check" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          checked={Boolean(valor)}
          onChange={(e) => onChange(e.target.checked)}
          aria-describedby={descreve(campo.ajuda && `${id}-ajuda`, erros.length && `${id}-erro`)}
        />
        <span className="adm-check-caixa" aria-hidden="true" />
        <span>{campo.rotulo}</span>
      </label>
      <Ajuda id={`${id}-ajuda`} texto={campo.ajuda} />
      <Mensagens id={`${id}-erro`} mensagens={erros} />
    </div>
  );
}

function CampoSelecao({ campo, valor, onChange, caminho }) {
  const id = idDoCampo(caminho);
  const erros = useErrosDe(caminho);
  const Icone = campo.chave === 'icone' ? ICONES[valor] : null;
  return (
    <div className="adm-campo">
      <RotuloCampo campo={campo} id={id} />
      <div className="adm-selecao-linha">
        {campo.chave === 'icone' && (
          <span className="adm-icone-previa" aria-hidden="true">{Icone ? <Icone size={20} /> : null}</span>
        )}
        <select
          id={id}
          className="adm-entrada"
          value={valor ?? ''}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={erros.length ? true : undefined}
          aria-describedby={descreve(campo.ajuda && `${id}-ajuda`, erros.length && `${id}-erro`)}
        >
          {!(campo.opcoes || []).some((o) => o.valor === valor) && <option value={valor ?? ''}>Selecione…</option>}
          {(campo.opcoes || []).map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
        </select>
      </div>
      <Ajuda id={`${id}-ajuda`} texto={campo.ajuda} />
      <Mensagens id={`${id}-erro`} mensagens={erros} />
    </div>
  );
}

function CampoImagem({ campo, valor, onChange, caminho }) {
  const id = idDoCampo(caminho);
  const erros = useErrosDe(caminho);
  const { abrirBiblioteca } = useContext(CampoContext);
  const [falhou, setFalhou] = useState(false);
  const url = typeof valor === 'string' ? valor : '';
  const ajuda = campo.ajuda || 'URL https:// ou /caminho de uma imagem. Vazio = usar a imagem padrão.';
  return (
    <div className="adm-campo">
      <RotuloCampo campo={campo} id={id} />
      <div className="adm-imagem-linha">
        <div className="adm-miniatura" aria-hidden={url && !falhou ? undefined : true}>
          {url && !falhou
            ? <img src={url} alt="Pré-visualização da imagem" loading="lazy" onError={() => setFalhou(true)} />
            : <ImageIcon size={22} aria-hidden="true" />}
        </div>
        <div className="adm-imagem-controles">
          <input
            id={id}
            className="adm-entrada"
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            value={url}
            onChange={(e) => { setFalhou(false); onChange(e.target.value); }}
            aria-invalid={erros.length ? true : undefined}
            aria-describedby={descreve(`${id}-ajuda`, erros.length && `${id}-erro`)}
          />
          {abrirBiblioteca && (
            <button
              type="button"
              className="adm-botao adm-botao--secundario"
              onClick={() => abrirBiblioteca((novaUrl) => { setFalhou(false); onChange(novaUrl); })}
            >
              <ImageIcon size={16} aria-hidden="true" /> Escolher da biblioteca
            </button>
          )}
        </div>
      </div>
      <Ajuda id={`${id}-ajuda`} texto={ajuda} />
      <Mensagens id={`${id}-erro`} mensagens={erros} />
    </div>
  );
}

function CampoListaTexto({ campo, valor, onChange, caminho }) {
  const id = idDoCampo(caminho);
  const erros = useErrosDe(caminho);
  const { erros: todos } = useContext(CampoContext);
  const itens = Array.isArray(valor) ? valor : [];
  const cheio = campo.maxItens && itens.length >= campo.maxItens;
  const trocar = (i, v) => onChange(itens.map((x, k) => (k === i ? v : x)));
  return (
    <fieldset className="adm-grupo" aria-describedby={descreve(campo.ajuda && `${id}-ajuda`, erros.length && `${id}-erro`)}>
      <legend className="adm-rotulo">
        {campo.rotulo}
        {campo.maxItens ? <span className="adm-contador"> ({itens.length}/{campo.maxItens})</span> : null}
      </legend>
      <Ajuda id={`${id}-ajuda`} texto={campo.ajuda} />
      <Mensagens id={`${id}-erro`} mensagens={erros} />
      <ol className="adm-lista-texto">
        {itens.map((item, i) => {
          const cam = caminhoItem(caminho, i);
          const idItem = idDoCampo(cam);
          const errosItem = todos.filter((e) => e.caminho === cam).map((e) => e.mensagem);
          const props = {
            id: idItem,
            className: 'adm-entrada',
            value: item,
            onChange: (e) => trocar(i, e.target.value),
            'aria-invalid': errosItem.length ? true : undefined,
            'aria-describedby': errosItem.length ? `${idItem}-erro` : undefined,
          };
          return (
            <li key={i} className="adm-lista-texto-item">
              <div className="adm-lista-texto-campo">
                <label htmlFor={idItem} className="adm-sr">{`${campo.rotulo}, item ${i + 1}`}</label>
                {campo.multilinha ? <textarea {...props} rows={4} /> : <input {...props} type="text" autoComplete="off" />}
                <div className="adm-rodape-campo">
                  <Mensagens id={`${idItem}-erro`} mensagens={errosItem} />
                  <Contador n={item.length} max={campo.max} />
                </div>
              </div>
              <div className="adm-acoes-item" role="group" aria-label={`Ações do item ${i + 1}`}>
                <button type="button" className="adm-icone-botao" disabled={i === 0} onClick={() => onChange(moverItem(itens, i, i - 1))} aria-label="Mover para cima" title="Mover para cima"><ArrowUp size={16} aria-hidden="true" /></button>
                <button type="button" className="adm-icone-botao" disabled={i === itens.length - 1} onClick={() => onChange(moverItem(itens, i, i + 1))} aria-label="Mover para baixo" title="Mover para baixo"><ArrowDown size={16} aria-hidden="true" /></button>
                <button type="button" className="adm-icone-botao adm-icone-botao--perigo" onClick={() => onChange(removerItem(itens, i))} aria-label={`Remover item ${i + 1}`} title="Remover"><Trash2 size={16} aria-hidden="true" /></button>
              </div>
            </li>
          );
        })}
      </ol>
      <button type="button" className="adm-botao adm-botao--secundario" disabled={Boolean(cheio)} onClick={() => onChange([...itens, ''])}>
        <Plus size={16} aria-hidden="true" /> Adicionar item
      </button>
      {cheio ? <p className="adm-ajuda">Limite de {campo.maxItens} itens atingido.</p> : null}
    </fieldset>
  );
}

function DetalheItem({ titulo, comErro, iniciarAberto, children }) {
  const [aberto, setAberto] = useState(iniciarAberto);
  // Abre o item quando surge um erro dentro dele (para o campo inválido ficar visível).
  useEffect(() => { if (comErro) setAberto(true); }, [comErro]);
  return (
    <details
      className={comErro ? 'adm-item adm-item--erro' : 'adm-item'}
      open={aberto}
      onToggle={(e) => setAberto(e.currentTarget.open)}
    >
      <summary className="adm-item-titulo">
        <span>{titulo}</span>
        {comErro && <span className="adm-selo adm-selo--erro">Revisar</span>}
      </summary>
      <div className="adm-item-corpo">{children}</div>
    </details>
  );
}

function CampoLista({ campo, valor, onChange, caminho }) {
  const id = idDoCampo(caminho);
  const { erros: todos } = useContext(CampoContext);
  const erros = useErrosDe(caminho);
  const itens = Array.isArray(valor) ? valor : [];
  const [recente, setRecente] = useState(null);
  const cheio = campo.maxItens && itens.length >= campo.maxItens;
  const rotuloItem = campo.rotuloItem || 'Item';

  const adicionar = () => {
    const novo = itemVazio(campo);
    setRecente(chaveItem(novo));
    onChange([...itens, novo]);
  };
  const remover = (i) => {
    const titulo = tituloDoItem(campo, itens[i], i);
    if (window.confirm(`Remover "${titulo}"? A remoção só vale depois de salvar o rascunho.`)) onChange(removerItem(itens, i));
  };

  return (
    <fieldset className="adm-grupo adm-grupo--lista" aria-describedby={descreve(campo.ajuda && `${id}-ajuda`, erros.length && `${id}-erro`)}>
      <legend className="adm-rotulo">
        {campo.rotulo}
        <span className="adm-contador"> ({itens.length}{campo.maxItens ? `/${campo.maxItens}` : ''})</span>
      </legend>
      <Ajuda id={`${id}-ajuda`} texto={campo.ajuda} />
      <Mensagens id={`${id}-erro`} mensagens={erros} />
      {itens.length === 0 && <p className="adm-vazio-inline">Nenhum item ainda.</p>}
      <div className="adm-itens">
        {itens.map((item, i) => {
          const cam = caminhoItem(caminho, i);
          return (
            <DetalheItem
              key={chaveItem(item)}
              titulo={`${i + 1}. ${tituloDoItem(campo, item, i)}`}
              comErro={errosSob(todos, cam).length > 0}
              iniciarAberto={chaveItem(item) === recente}
            >
              {(campo.campos || []).map((sub) => (
                <FormularioCampo
                  key={sub.chave}
                  campo={sub}
                  caminho={caminhoCampo(cam, sub.chave)}
                  valor={item?.[sub.chave]}
                  onChange={(v) => onChange(atualizarItem(itens, i, herdarChave({ ...item, [sub.chave]: v }, item)))}
                />
              ))}
              <div className="adm-acoes-item adm-acoes-item--linha" role="group" aria-label={`Ações de ${rotuloItem} ${i + 1}`}>
                <button type="button" className="adm-botao adm-botao--pequeno adm-botao--secundario" disabled={i === 0} onClick={() => onChange(moverItem(itens, i, i - 1))}><ArrowUp size={16} aria-hidden="true" /> Subir</button>
                <button type="button" className="adm-botao adm-botao--pequeno adm-botao--secundario" disabled={i === itens.length - 1} onClick={() => onChange(moverItem(itens, i, i + 1))}><ArrowDown size={16} aria-hidden="true" /> Descer</button>
                <button type="button" className="adm-botao adm-botao--pequeno adm-botao--perigo-contorno" disabled={Boolean(campo.minItens && itens.length <= campo.minItens)} onClick={() => remover(i)}><Trash2 size={16} aria-hidden="true" /> Remover</button>
              </div>
            </DetalheItem>
          );
        })}
      </div>
      <button type="button" className="adm-botao adm-botao--secundario" disabled={Boolean(cheio)} onClick={adicionar}>
        <Plus size={16} aria-hidden="true" /> Adicionar {rotuloItem.toLowerCase()}
      </button>
      {cheio ? <p className="adm-ajuda">Limite de {campo.maxItens} itens atingido.</p> : null}
    </fieldset>
  );
}
