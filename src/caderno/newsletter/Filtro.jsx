import { useEffect, useId, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { carregarIndice } from '../dados.js';
import { ASSUNTOS, IDS_ASSUNTOS, ZONAS, diaBRT, notaRelevancia, passaNoFiltro, zonaDe } from '../relevancia.js';

/* ---------- Dados da última semana ---------- */

/** Posts do índice de notícias (vazio se não carregar: a prévia some e o cadastro segue). */
export function usePostsIndice() {
  const [posts, setPosts] = useState([]);
  useEffect(() => {
    let cancelado = false;
    carregarIndice()
      .then((indice) => { if (!cancelado) setPosts(indice.posts || []); })
      .catch(() => { /* sem índice: sem prévia */ });
    return () => { cancelado = true; };
  }, []);
  return posts;
}

const fmtDia = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const fmtSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });

const noMeioDia = (dia) => new Date(`${dia}T12:00:00Z`);
const limpar = (s) => s.replace(/\./g, '');

/** Últimos 7 dias (BRT, terminando hoje) com as notícias de cada um. */
function ultimaSemana(posts, agora = new Date()) {
  const fim = noMeioDia(diaBRT(agora)).getTime();
  const dias = [];
  for (let i = 6; i >= 0; i--) dias.push({ dia: new Date(fim - i * 86400000).toISOString().slice(0, 10), posts: [] });
  const porDia = new Map(dias.map((d) => [d.dia, d]));
  for (const p of posts) porDia.get(diaBRT(p.publicadoEm))?.posts.push(p);
  return dias;
}

export function resumoSemana(posts, prefs) {
  const dias = ultimaSemana(posts).map((d) => {
    const passaram = d.posts.filter((p) => passaNoFiltro(p, prefs)).sort((a, b) => notaRelevancia(b) - notaRelevancia(a));
    const todos = [...d.posts].sort((a, b) => notaRelevancia(b) - notaRelevancia(a));
    return { dia: d.dia, total: d.posts.length, passaram, principal: todos[0] || null };
  });
  return { dias, emails: dias.filter((d) => d.passaram.length > 0).length, temDados: dias.some((d) => d.total > 0) };
}

/* ---------- Barra de nível ---------- */

export function BarraNivel({ nivel, onChange }) {
  const id = useId();
  const zona = zonaDe(nivel);
  return (
    <div className="nl-nivel">
      <label className="nl-nivel-rotulo" htmlFor={id}>Só me mande quando for…</label>
      <input
        id={id}
        className="nl-range"
        type="range"
        min={0}
        max={100}
        step={1}
        value={nivel}
        style={{ '--pct': `${nivel}%` }}
        aria-valuetext={`${zona.nome}, nota mínima ${nivel} de 100`}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <div className="nl-nivel-escala" aria-hidden="true">
        {ZONAS.map((z) => <span key={z.id} className={z.id === zona.id ? 'nl-ativa' : ''}>{z.nome}</span>)}
      </div>
      <p className="nl-nivel-valor">
        <strong>{zona.nome}</strong> <span>· nota ≥&nbsp;{nivel}</span>
      </p>
    </div>
  );
}

/* ---------- Mapa da semana ---------- */

function nivelCor(n, max) {
  if (!n) return 0;
  return Math.min(4, Math.max(1, Math.ceil((n / max) * 4)));
}

export function MapaSemana({ posts, prefs }) {
  const resumo = useMemo(() => resumoSemana(posts, prefs), [posts, prefs]);
  const [escolhido, setEscolhido] = useState(null);
  if (!resumo.temDados) return null;

  const { dias, emails } = resumo;
  const max = Math.max(1, ...dias.map((d) => d.passaram.length));
  const padrao = [...dias].reverse().find((d) => d.passaram.length) || dias[dias.length - 1];
  const atual = dias.find((d) => d.dia === escolhido) || padrao;
  const rotulo = limpar(fmtDia.format(noMeioDia(atual.dia)));
  const n = atual.passaram.length;
  const fora = atual.total - n;

  let detalhe;
  if (n > 0) {
    detalhe = (
      <>
        <strong>{rotulo} · chegaria no seu e-mail</strong>
        <span>{atual.passaram[0].titulo}{n > 1 ? ` (+${n - 1})` : ''}</span>
      </>
    );
  } else if (atual.total > 0) {
    detalhe = (
      <>
        <strong>{rotulo} · nenhum e-mail</strong>
        <span>{fora === 1 ? '1 notícia ficou de fora' : `${fora} notícias ficaram de fora`}: {atual.principal?.titulo}</span>
      </>
    );
  } else {
    detalhe = <strong>{rotulo} · sem notícias publicadas</strong>;
  }

  return (
    <div className="nl-mapa">
      <div className="nl-mapa-topo">
        <p className="nl-mapa-total" aria-live="polite">
          <span className="nl-mapa-num">{emails}</span>
          <span>{emails === 1 ? ' e-mail' : ' e-mails'}</span>
        </p>
        <p className="nl-mapa-legenda">na última semana<br />máx. 1 por dia</p>
      </div>
      <div className="nl-dias" role="group" aria-label="Última semana: quais dias teriam e-mail">
        {dias.map((d) => {
          const q = d.passaram.length;
          const ativo = d.dia === atual.dia;
          return (
            <button
              key={d.dia}
              type="button"
              className="nl-dia"
              data-nivel={nivelCor(q, max)}
              aria-pressed={ativo}
              aria-label={`${limpar(fmtDia.format(noMeioDia(d.dia)))}: ${q ? `${q} ${q === 1 ? 'notícia passa' : 'notícias passam'} no filtro` : 'nenhum e-mail'}`}
              onClick={() => setEscolhido(d.dia)}
            >
              <span className="nl-dia-sem" aria-hidden="true">{limpar(fmtSemana.format(noMeioDia(d.dia)))}</span>
              <span className="nl-dia-qtd" aria-hidden="true">{q || '–'}</span>
            </button>
          );
        })}
      </div>
      <p className="nl-mapa-detalhe" aria-live="polite">{detalhe}</p>
    </div>
  );
}

/** Aviso e botão do resumo mensal quando o filtro é muito restrito. */
export function AvisoRestrito({ posts, prefs, mensal, onMensal }) {
  const resumo = useMemo(() => resumoSemana(posts, prefs), [posts, prefs]);
  if (!resumo.temDados || resumo.emails > 1) return null;
  return (
    <div className="nl-aviso">
      <p>
        {mensal
          ? 'Filtro bem restrito: ativamos um resumo mensal com os destaques.'
          : 'Filtro bem restrito: o resumo mensal com os destaques está desligado.'}
      </p>
      <button type="button" className="nl-link-botao" onClick={() => onMensal(!mensal)}>
        {mensal ? 'Desligar' : 'Ligar'}
      </button>
    </div>
  );
}

/* ---------- Assuntos ---------- */

export function SeletorAssuntos({ assuntos, onChange }) {
  const alternar = (id) => {
    const marcado = assuntos.includes(id);
    if (marcado && assuntos.length === 1) return; // sempre fica um assunto
    onChange(IDS_ASSUNTOS.filter((a) => (a === id ? !marcado : assuntos.includes(a))));
  };
  return (
    <div className="nl-chips" role="group" aria-label="Assuntos">
      {IDS_ASSUNTOS.map((id) => {
        const on = assuntos.includes(id);
        return (
          <button
            key={id}
            type="button"
            className="nl-chip"
            aria-pressed={on}
            aria-disabled={on && assuntos.length === 1 ? 'true' : undefined}
            onClick={() => alternar(id)}
          >
            {on ? <Check size={14} aria-hidden="true" /> : null}
            <span>{ASSUNTOS[id]}</span>
          </button>
        );
      })}
    </div>
  );
}
