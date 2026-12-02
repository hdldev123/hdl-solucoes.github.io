import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { montarIndiceSugestao, normalizar, sugerirCategorias } from './sugestaoCategoria.js';

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Destaca no rótulo o trecho que casa com o texto digitado (ignorando acentos). */
function destacar(rotulo, texto) {
  const alvo = normalizar(texto);
  if (!alvo) return rotulo;
  const semAcento = [...rotulo]
    .map((ch) => {
      const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      return base.length === 1 ? base : ch.toLowerCase();
    })
    .join('');
  const inicio = semAcento.indexOf(alvo);
  if (inicio < 0) return rotulo;
  return (
    <>
      {rotulo.slice(0, inicio)}
      <mark>{rotulo.slice(inicio, inicio + alvo.length)}</mark>
      {rotulo.slice(inicio + alvo.length)}
    </>
  );
}

/**
 * Busca do Caderno com escopo de categoria e sugestões.
 * Controlado: o pai guarda `busca` e `categoria` e recebe as mudanças.
 */
export default function BuscaCategoria({
  categorias,
  posts,
  total,
  busca,
  categoria,
  aoDigitar,
  aoEscolherCategoria,
  aoAplicar,
  minimoCaracteres = 2,
  maximoSugestoes = 3,
}) {
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const formRef = useRef(null);
  const inputRef = useRef(null);
  const id = useId();
  const idLista = `${id}-sugestoes`;
  const idCategoria = `${id}-categoria`;
  const idBusca = `${id}-busca`;
  const idOpcao = (i) => `${id}-opcao-${i}`;

  const indice = useMemo(() => montarIndiceSugestao(categorias, posts), [categorias, posts]);
  const atual = categorias.find((c) => c.id === categoria) ?? null;
  const termo = busca.trim();

  const sugestoes = useMemo(() => {
    if (termo.length < minimoCaracteres) return [];
    const lista = sugerirCategorias(indice, termo, { limite: maximoSugestoes + 1 })
      .filter((s) => s.categoria.id !== categoria)
      .slice(0, maximoSugestoes)
      .map((s) => ({ tipo: s.acao, sugestao: s }));
    if (categoria) lista.push({ tipo: 'todas' });
    return lista;
  }, [indice, termo, minimoCaracteres, maximoSugestoes, categoria]);

  const visivel = aberto && sugestoes.length > 0;

  useEffect(() => setAtivo(-1), [termo, categoria]);

  useEffect(() => {
    const fora = (e) => { if (!formRef.current?.contains(e.target)) setAberto(false); };
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  }, []);

  function aplicar(proximo) {
    setAberto(false);
    setAtivo(-1);
    aoAplicar(proximo);
  }

  function escolher(item) {
    if (item.tipo === 'todas') aplicar({ busca, categoria: 'todas' });
    else if (item.tipo === 'categoria') aplicar({ busca: '', categoria: item.sugestao.categoria.id });
    else aplicar({ busca, categoria: item.sugestao.categoria.id });
    inputRef.current?.focus();
  }

  function aoTeclar(e) {
    const n = sugestoes.length;
    switch (e.key) {
      case 'ArrowDown':
        if (!n) return;
        e.preventDefault();
        if (visivel) setAtivo((i) => (i + 1) % n);
        else { setAberto(true); setAtivo(0); }
        break;
      case 'ArrowUp':
        if (!visivel) return;
        e.preventDefault();
        setAtivo((i) => (i <= 0 ? n - 1 : i - 1));
        break;
      case 'Enter':
        if (visivel && ativo >= 0) { e.preventDefault(); escolher(sugestoes[ativo]); }
        break;
      case 'Escape':
        if (visivel) { e.preventDefault(); setAberto(false); } else if (busca) { e.preventDefault(); aoDigitar(''); }
        break;
      default:
    }
  }

  function renderOpcao(item, i) {
    let texto;
    let meta = null;
    if (item.tipo === 'todas') {
      texto = <>Buscar <q>{termo}</q> em <strong>todas as categorias</strong></>;
    } else {
      const { categoria: cat, acertos } = item.sugestao;
      if (item.tipo === 'categoria') {
        texto = <>Ver categoria <strong>{destacar(cat.rotulo, termo)}</strong></>;
        if (cat.total != null) meta = plural(cat.total, 'notícia', 'notícias');
      } else {
        texto = <>Buscar <q>{termo}</q> em <strong>{destacar(cat.rotulo, termo)}</strong></>;
        if (acertos) meta = plural(acertos, 'resultado', 'resultados');
      }
    }
    const provavel = i === 0 && item.tipo !== 'todas';
    return (
      <li
        key={item.tipo === 'todas' ? '__todas' : item.sugestao.categoria.id}
        id={idOpcao(i)}
        role="option"
        aria-selected={i === ativo}
        className={`busca-sugestao${i === ativo ? ' is-ativa' : ''}`}
        onMouseDown={(e) => e.preventDefault()}
        onMouseMove={() => setAtivo(i)}
        onClick={() => escolher(item)}
      >
        <span className="busca-sugestao-texto">{texto}</span>
        <span className="busca-sugestao-meta">
          {provavel ? <span className="busca-sugestao-selo">Mais provável</span> : null}
          {meta ? <span>{meta}</span> : null}
        </span>
      </li>
    );
  }

  return (
    <form
      ref={formRef}
      role="search"
      className="busca"
      onSubmit={(e) => { e.preventDefault(); aplicar({ busca, categoria: categoria ?? 'todas' }); }}
    >
      <div className={`busca-barra${visivel ? ' is-aberta' : ''}`}>
        <label htmlFor={idCategoria} className="sr-only">Categoria</label>
        <div className={`busca-escopo${categoria ? ' is-filtrada' : ''}`}>
          <select
            id={idCategoria}
            value={categoria ?? ''}
            onChange={(e) => { aoEscolherCategoria(e.target.value || 'todas'); inputRef.current?.focus(); }}
          >
            <option value="">Todas ({total})</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.rotulo}{c.total != null ? ` (${c.total})` : ''}
              </option>
            ))}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </div>

        <div className="busca-campo">
          <Search size={18} aria-hidden="true" />
          <label htmlFor={idBusca} className="sr-only">Buscar no Caderno</label>
          <input
            ref={inputRef}
            id={idBusca}
            type="search"
            name="q"
            role="combobox"
            autoComplete="off"
            spellCheck="false"
            aria-autocomplete="list"
            aria-expanded={visivel}
            aria-controls={idLista}
            aria-activedescendant={visivel && ativo >= 0 ? idOpcao(ativo) : undefined}
            placeholder={atual ? `Buscar em ${atual.rotulo}…` : 'Buscar por título, resumo ou tag…'}
            value={busca}
            onChange={(e) => { aoDigitar(e.target.value); setAberto(true); }}
            onFocus={() => setAberto(true)}
            onKeyDown={aoTeclar}
          />
          {busca ? (
            <button
              type="button"
              className="busca-limpar"
              aria-label="Limpar busca"
              onClick={() => { aoDigitar(''); inputRef.current?.focus(); }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="busca-popover" hidden={!visivel}>
        <p className="busca-popover-titulo" aria-hidden="true">Sugestões de categoria</p>
        <ul id={idLista} role="listbox" aria-label="Sugestões de categoria" className="busca-sugestoes">
          {visivel ? sugestoes.map(renderOpcao) : null}
        </ul>
        <p className="busca-dica" aria-hidden="true">
          <kbd>↑</kbd> <kbd>↓</kbd> navegar · <kbd>Enter</kbd> aplicar · <kbd>Esc</kbd> fechar
        </p>
      </div>

      <div className="sr-only" aria-live="polite">
        {visivel ? plural(sugestoes.length, 'sugestão de categoria', 'sugestões de categoria') : ''}
      </div>
    </form>
  );
}
