// Tela do Rumo Certo sobre a casca dos jogos diários (docs/jogos/rumo-certo/PLANO.md, seção 9).
// A tabela de municípios (pública, do IBGE) vem de um pedaço JS próprio, carregado só aqui, por import() com texto literal.
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Check, Equal, RotateCcw, Target, X } from 'lucide-react';
import CascaDiaria, { type ContextoDoJogo, type PropsCasca } from '../diario/CascaDiaria';
import { MAX_PALPITES, REGRAS } from './regras.js';
import { montarIndice, rotuloDoMunicipio, type Indice, type Municipio } from './tabela.js';
import { buscar } from './busca.js';
import { pistasDoPalpite, type Pistas } from './pistas.js';
import { linhasDoCompartilhar } from './compartilhar.js';
import { imagemDoResultado } from './imagem.js';
import { TEXTOS, anuncioDoPalpite, direcaoPorExtenso, formatarKm, formatarPopulacao } from './textos.js';
import './rumo-certo.css';

type Conteudo = { resposta: number };
type Estado = { palpites: number[] };
type Ctx = ContextoDoJogo<Conteudo>;
type Carga = { estado: 'carregando' } | { estado: 'erro' } | { estado: 'pronto'; indice: Indice };

// A tabela só é baixada quando o tabuleiro ou o fim aparecem (não na tela "sem desafio"), e uma vez por visita.
let indiceEmCache: Indice | null = null;
let promessaDoIndice: Promise<Indice> | null = null;
function carregarIndice(): Promise<Indice> {
  if (indiceEmCache) return Promise.resolve(indiceEmCache);
  if (!promessaDoIndice) {
    promessaDoIndice = import('./municipios.gerado.js').then(
      (modulo) => { indiceEmCache = montarIndice(modulo.default); return indiceEmCache; },
      (erro) => { promessaDoIndice = null; throw erro; },
    );
  }
  return promessaDoIndice;
}

/** Entrega o índice da tabela; `tentar` repete depois de uma falha. */
function useIndice() {
  const [carga, setCarga] = useState<Carga>(indiceEmCache ? { estado: 'pronto', indice: indiceEmCache } : { estado: 'carregando' });
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    if (indiceEmCache) return undefined;
    let vivo = true;
    setCarga({ estado: 'carregando' });
    carregarIndice().then(
      (indice) => { if (vivo) setCarga({ estado: 'pronto', indice }); },
      () => { if (vivo) setCarga({ estado: 'erro' }); },
    );
    return () => { vivo = false; };
  }, [tentativa]);
  return { carga, tentar: () => setTentativa((n) => n + 1) };
}

/** Mostra o estado da tabela (carregando, falha, resposta fora dela) ou entrega o índice e a cidade do dia. */
function ComTabela({ conteudo, filho }: {
  conteudo: Conteudo;
  filho: (indice: Indice, alvo: Municipio) => ReactNode;
}) {
  const { carga, tentar } = useIndice();
  if (carga.estado === 'carregando') return <p className="rc-aviso" role="status">{TEXTOS.carregandoTabela}</p>;
  if (carga.estado === 'erro') {
    return (
      <div className="rc-aviso" role="alert">
        <p>{TEXTOS.falhaTabela}</p>
        <button type="button" className="button ddo-botao-secundario" onClick={tentar}>
          <RotateCcw size={16} aria-hidden="true" /> {TEXTOS.tentarDeNovo}
        </button>
      </div>
    );
  }
  const alvo = carga.indice.porCodigo.get(conteudo.resposta);
  if (!alvo) return <p className="rc-aviso" role="alert">{TEXTOS.respostaForaDaTabela}</p>;
  return <>{filho(carga.indice, alvo)}</>;
}

/** Uma marca das pistas: ícone e texto, nunca só cor. */
function Marca({ ok, rotulo, valor, extra }: { ok: boolean; rotulo: string; valor: string; extra?: ReactNode }) {
  const Icone = ok ? Check : X;
  return (
    <li className={`rc-marca ${ok ? 'rc-marca-ok' : 'rc-marca-nao'}`}>
      <span className="rc-marca-rotulo">{rotulo}:</span> <span className="rc-marca-valor">{valor}</span>
      {extra}
      <Icone size={16} aria-hidden="true" />
      <span className="sr-only">{ok ? TEXTOS.marcas.igual : TEXTOS.marcas.diferente}</span>
    </li>
  );
}

function Cartao({ palpite, pistas }: { palpite: Municipio; pistas: Pistas }) {
  const m = TEXTOS.marcas;
  const rotuloPop = pistas.populacao === 'mais' ? m.maior : pistas.populacao === 'menos' ? m.menor : m.igual;
  const IconePop = pistas.populacao === 'menos' ? ArrowDown : pistas.populacao === 'mais' ? ArrowUp : Equal;
  const explicacaoPop = pistas.populacao === 'mais' ? m.maiorExplicacao : pistas.populacao === 'menos' ? m.menorExplicacao : '';
  return (
    <li className={`rc-cartao${pistas.acertou ? ' rc-cartao-acerto' : ''}`}>
      <div className="rc-topo">
        <span className="rc-nome">{rotuloDoMunicipio(palpite)}</span>
        {pistas.acertou ? (
          <span className="rc-mosca"><Target size={18} aria-hidden="true" /> {TEXTOS.naMosca}</span>
        ) : (
          <span className="rc-rumo">
            <span className="rc-km">{formatarKm(pistas.distancia)}</span>
            <ArrowUp className="rc-seta" size={18} style={{ transform: `rotate(${pistas.setor * 45}deg)` }} aria-hidden="true" />
            <span className="rc-direcao">{direcaoPorExtenso(pistas.setor)}</span>
          </span>
        )}
      </div>
      {!pistas.acertou && (
        <ul className="rc-marcas" aria-label={`Pistas de ${rotuloDoMunicipio(palpite)}`}>
          <Marca ok={pistas.mesmoEstado} rotulo={m.estado} valor={palpite.uf} />
          <Marca ok={pistas.mesmaRegiao} rotulo={m.regiao} valor={palpite.regiao} />
          <li className="rc-marca rc-marca-pop">
            <span className="rc-marca-rotulo">{m.populacao}:</span>{' '}
            <span className="rc-marca-valor">{rotuloPop}</span>
            <IconePop size={16} aria-hidden="true" />
            {explicacaoPop && <span className="sr-only">({explicacaoPop})</span>}
          </li>
          <Marca ok={pistas.mesmoLitoral} rotulo={m.litoral} valor={pistas.litoral ? m.sim : m.nao} />
        </ul>
      )}
    </li>
  );
}

/** Os palpites, o mais recente em cima. */
function ListaDePalpites({ codigos, indice, alvo }: { codigos: number[]; indice: Indice; alvo: Municipio }) {
  const itens = [...codigos].reverse().flatMap((c) => {
    const m = indice.porCodigo.get(c);
    return m ? [{ m, pistas: pistasDoPalpite(m, alvo) }] : [];
  });
  if (itens.length === 0) return null;
  return (
    <ol className="rc-palpites" aria-label={TEXTOS.campo.palpites}>
      {itens.map(({ m, pistas }) => <Cartao key={m.codigo} palpite={m} pistas={pistas} />)}
    </ol>
  );
}

/** Campo de busca no padrão combobox da ARIA 1.2: só vale um item escolhido na lista. */
function Tabuleiro({ ctx, indice, alvo }: { ctx: Ctx; indice: Indice; alvo: Municipio }) {
  const { jogar, focar } = ctx;
  const palpites = (ctx.estado as Estado).palpites;
  const idBase = useId();
  const idCampo = `${idBase}-campo`;
  const idLista = `${idBase}-lista`;
  const idErro = `${idBase}-erro`;
  const [texto, setTexto] = useState('');
  const [escolhido, setEscolhido] = useState<Municipio | null>(null);
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const [erro, setErro] = useState('');
  const campo = useRef<HTMLInputElement>(null);

  const sugestoes = useMemo(() => (aberto && !escolhido ? buscar(indice.lista, texto, 8) : []), [aberto, escolhido, indice, texto]);
  const semResultado = aberto && !escolhido && texto.trim() !== '' && sugestoes.length === 0;
  const listaVisivel = sugestoes.length > 0;

  // O foco volta ao campo depois de cada palpite, mas só depois da primeira jogada desta visita.
  useEffect(() => {
    if (focar) campo.current?.focus();
  }, [palpites.length, focar]);

  const escolher = (m: Municipio) => {
    setEscolhido(m);
    setTexto(rotuloDoMunicipio(m));
    setAberto(false);
    setAtivo(-1);
    setErro('');
  };

  const aoDigitar = (valor: string) => {
    setTexto(valor);
    setEscolhido(null);
    setAberto(true);
    setAtivo(-1);
    if (erro) setErro('');
  };

  const aoTeclar = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!aberto) setAberto(true);
      else if (sugestoes.length > 0) setAtivo((a) => (a + 1) % sugestoes.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (sugestoes.length > 0) setAtivo((a) => (a <= 0 ? sugestoes.length - 1 : a - 1));
    } else if (e.key === 'Enter') {
      if (listaVisivel && ativo >= 0) {
        e.preventDefault();
        escolher(sugestoes[ativo]);
      }
    } else if (e.key === 'Escape') {
      if (aberto) {
        e.preventDefault();
        setAberto(false);
        setAtivo(-1);
      }
    }
  };

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!escolhido) return setErro(semResultado ? TEXTOS.erros.nenhum : TEXTOS.erros.escolher);
    const r = jogar({ codigo: escolhido.codigo });
    if (!r.ok) return setErro(r.codigo === 'repetido' ? TEXTOS.erros.repetido : TEXTOS.erros.generico);
    setErro('');
    setTexto('');
    setEscolhido(null);
    setAberto(false);
    setAtivo(-1);
    return undefined;
  };

  const mensagem = erro || (semResultado ? TEXTOS.erros.nenhum : '');
  return (
    <div className="rc-tabuleiro">
      <form className="rc-form" onSubmit={enviar} noValidate>
        <label htmlFor={idCampo} className="rc-rotulo">{TEXTOS.campo.rotulo}</label>
        <div className="rc-linha">
          <div className="rc-combo">
            <input
              id={idCampo}
              ref={campo}
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={listaVisivel}
              aria-controls={idLista}
              aria-activedescendant={listaVisivel && ativo >= 0 ? `${idLista}-${ativo}` : undefined}
              aria-invalid={erro ? true : undefined}
              aria-describedby={mensagem ? idErro : undefined}
              enterKeyHint="send"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder={TEXTOS.campo.exemplo}
              value={texto}
              onChange={(e) => aoDigitar(e.target.value)}
              onKeyDown={aoTeclar}
              onFocus={() => { if (texto.trim() !== '' && !escolhido) setAberto(true); }}
              onBlur={() => { setAberto(false); setAtivo(-1); }}
            />
            <ul id={idLista} className="rc-sugestoes" role="listbox" aria-label={TEXTOS.campo.lista} hidden={!listaVisivel}>
              {sugestoes.map((m, i) => (
                <li
                  key={m.codigo}
                  id={`${idLista}-${i}`}
                  role="option"
                  aria-selected={i === ativo}
                  className={`rc-opcao${i === ativo ? ' rc-opcao-ativa' : ''}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { escolher(m); campo.current?.focus(); }}
                >
                  {rotuloDoMunicipio(m)}
                </li>
              ))}
            </ul>
          </div>
          <button type="submit" className="button button-primary rc-botao">{TEXTOS.campo.botao}</button>
        </div>
        <p id={idErro} className="rc-erro" role="status">{mensagem}</p>
        <p className="sr-only" role="status">{listaVisivel ? TEXTOS.campo.sugestoes(sugestoes.length) : ''}</p>
      </form>
      <p className="rc-restantes">{TEXTOS.campo.restantes(palpites.length, MAX_PALPITES)} · {TEXTOS.dados}</p>
      <ListaDePalpites codigos={palpites} indice={indice} alvo={alvo} />
    </div>
  );
}

function Revelacao({ ctx, indice, alvo }: { ctx: Ctx; indice: Indice; alvo: Municipio }) {
  const palpites = (ctx.estado as Estado).palpites;
  const acertou = ctx.fim !== null && ctx.fim.codigo !== 'x';
  const t = TEXTOS.fim;
  return (
    <div className="rc-fim">
      <h2 className={acertou ? 'rc-resultado rc-resultado-bom' : 'rc-resultado'}>{acertou ? t.acertou(palpites.length) : t.errou}</h2>
      <div className="rc-resposta">
        <p className="rc-resposta-linha">{t.eraA} <strong>{rotuloDoMunicipio(alvo)}</strong></p>
        <p className="rc-detalhes">
          {alvo.regiao} · {formatarPopulacao(alvo.pop)} habitantes ({alvo.estimada ? t.estimativa : t.censo}) · {alvo.litoral ? t.litoralSim : t.litoralNao}
        </p>
      </div>
      <ListaDePalpites codigos={palpites} indice={indice} alvo={alvo} />
    </div>
  );
}

/** `cliente` e `siglaDeTeste` só servem à página de teste local; no site, a tela não recebe nada. */
export default function Jogo({ cliente, siglaDeTeste }: Pick<PropsCasca, 'cliente' | 'siglaDeTeste'> = {}) {
  return (
    <CascaDiaria<Conteudo>
      cliente={cliente}
      siglaDeTeste={siglaDeTeste}
      slug="rumo-certo"
      titulo="Rumo Certo"
      regras={REGRAS}
      comoJogar={TEXTOS.comoJogar}
      ehVitoria={(fim) => fim.codigo !== 'x'}
      linhasCompartilhar={(ctx) => {
        const indice = indiceEmCache;
        const alvo = indice?.porCodigo.get(ctx.conteudo.resposta);
        const palpites = (ctx.estado as Estado).palpites.flatMap((c) => {
          const m = indice?.porCodigo.get(c);
          return m && alvo ? [pistasDoPalpite(m, alvo)] : [];
        });
        return linhasDoCompartilhar({ palpites, fim: ctx.fim });
      }}
      imagemCompartilhar={(ctx, extras) => {
        // Sem a tabela de municípios em memória não há pista para desenhar: fica só o texto.
        const indice = indiceEmCache;
        const alvo = indice?.porCodigo.get(ctx.conteudo.resposta);
        if (!indice || !alvo) return null;
        const pistas = (ctx.estado as Estado).palpites.flatMap((c) => {
          const m = indice.porCodigo.get(c);
          return m ? [pistasDoPalpite(m, alvo)] : [];
        });
        return imagemDoResultado({ numero: ctx.numero, fim: ctx.fim, pistas }, extras);
      }}
      textoDaAcao={(_acao, ctx) => {
        if (!indiceEmCache) return '';
        const palpites = (ctx.estado as Estado).palpites;
        const palpite = indiceEmCache.porCodigo.get(palpites[palpites.length - 1]);
        const alvo = indiceEmCache.porCodigo.get(ctx.conteudo.resposta);
        return palpite && alvo ? anuncioDoPalpite(palpite, pistasDoPalpite(palpite, alvo)) : '';
      }}
      rotuloDaFatia={TEXTOS.fatia}
      creditos={<p className="ddo-dica">{TEXTOS.creditos}</p>}
      fim={(ctx) => <ComTabela conteudo={ctx.conteudo} filho={(indice, alvo) => <Revelacao ctx={ctx} indice={indice} alvo={alvo} />} />}
    >
      {(ctx) => <ComTabela conteudo={ctx.conteudo} filho={(indice, alvo) => <Tabuleiro ctx={ctx} indice={indice} alvo={alvo} />} />}
    </CascaDiaria>
  );
}
