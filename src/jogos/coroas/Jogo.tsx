// Coroas (docs/jogos/coroas/PLANO.md, seção 7): uma coroa por linha, coluna e região de cor, sem coroas encostadas.
// A casca comum cuida de carga, envio, comunidade, sequência e compartilhar; aqui ficam o tabuleiro, o relógio e a revelação.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Crown, Eraser, Pause, Play, Type, Undo2, X } from 'lucide-react';
import CascaDiaria, { type ContextoDoJogo } from '../diario/CascaDiaria';
import { JOGOS_DIARIOS, chaveLocal } from '../diario/contrato.js';
import { gravarJson, lerJson } from '../disco-de-ouro/progresso.js';
import { META } from './meta.js';
import { REGRAS, TEMPO_MAXIMO_MS, TEMPO_MINIMO_MS, conflitos, lerRegioes, type ConteudoCoroas } from './regras.js';
import {
  bordasDaCasa, contarCoroas, criarPonteiro, definirMarca, desfazer, empilhar, marcasDaPosicao, marcasVazias,
  posicaoResolvida, restaurarSalvo,
} from './tabuleiro.js';
import { criarRelogio, decorrido, formatarTempo, iniciar, pausar } from './relogio.js';
import { linhasDoCompartilhar } from './compartilhar.js';
import { imagemDoResultado } from './imagem.js';
import { TEXTOS, letraDaRegiao, textoDoConflito, tituloDoTabuleiro } from './textos.js';
import './coroas.css';

type Ctx = ContextoDoJogo<ConteudoCoroas>;
type Fase = 'antes' | 'jogando' | 'pausado';

const SIGLA = JOGOS_DIARIOS.coroas;
const CHAVE_TABULEIRO = chaveLocal(SIGLA, 'tabuleiro');
const CHAVE_LETRAS = chaveLocal(SIGLA, 'letras');

/** Índice da casa sob o elemento (o botão da casa tem `data-casa`), ou -1. */
function casaDe(alvo: EventTarget | null): number {
  const el = alvo instanceof Element ? alvo.closest('[data-casa]') : null;
  const i = el ? Number(el.getAttribute('data-casa')) : -1;
  return Number.isInteger(i) ? i : -1;
}

type DadosDaGrade = {
  conteudo: ConteudoCoroas;
  regioes: number[];
  marcas: string;
  emConflito: ReadonlySet<number>;
  letras: boolean;
};

/** Classes de uma casa: cor da região, bordas grossas entre regiões (cima e esquerda; direita e baixo só no limite) e conflito. */
function classesDaCasa({ conteudo, regioes, emConflito }: DadosDaGrade, i: number) {
  const { n } = conteudo;
  const b = bordasDaCasa(conteudo, i);
  return [
    'cr-casa',
    `cr-regiao-${letraDaRegiao(regioes[i]).toLowerCase()}`,
    b.cima ? 'cr-b-cima' : '',
    b.esquerda ? 'cr-b-esquerda' : '',
    b.direita && i % n === n - 1 ? 'cr-b-direita' : '',
    b.baixo && Math.floor(i / n) === n - 1 ? 'cr-b-baixo' : '',
    emConflito.has(i) ? 'cr-casa--conflito' : '',
  ].filter(Boolean).join(' ');
}

function ConteudoDaCasa({ marca, letra }: { marca: string; letra: string | null }) {
  return (
    <>
      {letra && <span className="cr-letra" aria-hidden="true">{letra}</span>}
      {marca === 'c' && <Crown className="cr-icone" aria-hidden="true" />}
      {marca === 'x' && <X className="cr-icone cr-icone--x" aria-hidden="true" />}
    </>
  );
}

/** Tabuleiro resolvido, só para ver (na revelação do fim). */
function GradeSoParaVer({ conteudo, coroas }: { conteudo: ConteudoCoroas; coroas: number[] }) {
  const regioes = useMemo(() => lerRegioes(conteudo), [conteudo]);
  const marcas = useMemo(() => marcasDaPosicao(conteudo.n, coroas), [conteudo.n, coroas]);
  const dados: DadosDaGrade = { conteudo, regioes, marcas, emConflito: new Set(), letras: true };
  return (
    <div className="cr-grade cr-grade--ver" role="img" aria-label={TEXTOS.fim.tabuleiro(conteudo.n)} style={{ '--cr-n': conteudo.n } as CSSProperties}>
      {Array.from({ length: conteudo.n }, (_, r) => (
        <div className="cr-linha" key={r} aria-hidden="true">
          {Array.from({ length: conteudo.n }, (_, c) => {
            const i = r * conteudo.n + c;
            return <div key={c} className={classesDaCasa(dados, i)}><ConteudoDaCasa marca={marcas[i]} letra={letraDaRegiao(regioes[i])} /></div>;
          })}
        </div>
      ))}
    </div>
  );
}

function Tabuleiro({ conteudo, dia, jogar, anunciar }: Ctx) {
  const { n } = conteudo;
  const regioes = useMemo(() => lerRegioes(conteudo), [conteudo]);
  const [inicial] = useState(() => restaurarSalvo(lerJson(CHAVE_TABULEIRO), dia, n));

  const [marcas, setMarcas] = useState(inicial.marcas);
  const [historico, setHistorico] = useState<string[]>([]);
  const [fase, setFase] = useState<Fase>(inicial.comecou ? 'pausado' : 'antes');
  const [ms, setMs] = useState(inicial.ms);
  const [letras, setLetras] = useState(() => lerJson(CHAVE_LETRAS) === true);
  const [confirmando, setConfirmando] = useState(false);
  const [foco, setFoco] = useState(0);

  // Valores que os ouvintes de eventos precisam ver sempre frescos.
  const marcasRef = useRef(marcas);
  const faseRef = useRef(fase);
  const relogio = useRef(criarRelogio(inicial.ms));
  const interagiu = useRef(false);
  const celulas = useRef<(HTMLButtonElement | null)[]>([]);
  const botaoContinuar = useRef<HTMLButtonElement>(null);
  const botaoCancelar = useRef<HTMLButtonElement>(null);
  const ponteiro = useMemo(() => criarPonteiro(n), [n]);

  const salvar = useCallback(() => {
    if (faseRef.current === 'antes') return;
    gravarJson(CHAVE_TABULEIRO, { dia, marcas: marcasRef.current, ms: decorrido(relogio.current, Date.now()), comecou: true });
  }, [dia]);

  const mudarFase = useCallback((nova: Fase) => {
    faseRef.current = nova;
    setFase(nova);
  }, []);

  const parar = useCallback(() => {
    relogio.current = pausar(relogio.current, Date.now());
    setMs(decorrido(relogio.current, Date.now()));
    mudarFase('pausado');
    salvar();
  }, [mudarFase, salvar]);

  const correr = useCallback(() => {
    interagiu.current = true;
    // Outra aba do mesmo dia pode ter jogado mais: fica o maior tempo, com as marcas dele.
    const salvo = restaurarSalvo(lerJson(CHAVE_TABULEIRO), dia, n);
    if (salvo.comecou && salvo.ms > decorrido(relogio.current, Date.now())) {
      relogio.current = criarRelogio(salvo.ms);
      marcasRef.current = salvo.marcas;
      setMarcas(salvo.marcas);
      setHistorico([]);
      setMs(salvo.ms);
    }
    relogio.current = iniciar(relogio.current, Date.now());
    mudarFase('jogando');
    salvar();
  }, [mudarFase, salvar, dia, n]);

  // O tempo anda de segundo em segundo (sem anunciar) e fica salvo a cada tique.
  useEffect(() => {
    if (fase !== 'jogando') return undefined;
    const id = window.setInterval(() => {
      setMs(decorrido(relogio.current, Date.now()));
      salvar();
    }, 1000);
    return () => window.clearInterval(id);
  }, [fase, salvar]);

  // Página oculta: o relógio para e o tabuleiro fica coberto (CR-09). Ao sair da página, salva.
  useEffect(() => {
    const aoMudarVisibilidade = () => {
      if (document.hidden && faseRef.current === 'jogando') parar();
    };
    const aoSair = () => {
      if (faseRef.current === 'jogando') parar();
    };
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    window.addEventListener('pagehide', aoSair);
    return () => {
      document.removeEventListener('visibilitychange', aoMudarVisibilidade);
      window.removeEventListener('pagehide', aoSair);
    };
  }, [parar]);

  // O foco acompanha a troca de tela, mas só depois de uma ação da pessoa (na carga da página fica onde está).
  useEffect(() => {
    if (!interagiu.current) return;
    if (fase === 'jogando') celulas.current[foco]?.focus();
    else if (fase === 'pausado') botaoContinuar.current?.focus();
    // Só a mudança de fase move o foco; `foco` é lido nesse momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);
  useEffect(() => {
    if (confirmando) botaoCancelar.current?.focus();
  }, [confirmando]);

  const { casas, motivos } = useMemo(() => {
    const c = conflitos(conteudo, marcas);
    return { casas: new Set(c.casas), motivos: c.motivos };
  }, [conteudo, marcas]);
  const feitas = contarCoroas(marcas);

  /** Aplica novas marcas. Com `historico`, guarda `base` para o "Desfazer". Ao fechar o tabuleiro, entrega o resultado. */
  const mudar = (novas: string, { guardar = true, base = marcasRef.current } = {}) => {
    if (novas === marcasRef.current) return;
    if (guardar) setHistorico((h) => empilhar(h, base));
    marcasRef.current = novas;
    setMarcas(novas);
    const posicao = posicaoResolvida(conteudo, novas);
    if (!posicao) {
      salvar();
      return;
    }
    relogio.current = pausar(relogio.current, Date.now());
    const medido = decorrido(relogio.current, Date.now());
    // O aparelho nunca manda um tempo abaixo do mínimo plausível, para a tela não travar num caso impossível (CR-07).
    const r = jogar({ coroas: posicao, ms: Math.min(TEMPO_MAXIMO_MS, Math.max(medido, TEMPO_MINIMO_MS[n as 7 | 8 | 9 | 10])) });
    if (r.ok) gravarJson(CHAVE_TABULEIRO, null);
    else {
      mudarFase('pausado');
      anunciar(TEXTOS.erros.conferir);
    }
  };

  const mudarFoco = (i: number) => {
    setFoco(i);
    celulas.current[i]?.focus();
  };

  const desfazerJogada = () => {
    if (historico.length === 0) return anunciar(TEXTOS.tabuleiro.nadaParaDesfazer);
    const r = desfazer(historico, marcasRef.current);
    setHistorico(r.historico);
    mudar(r.marcas, { guardar: false });
    return anunciar(TEXTOS.tabuleiro.desfez);
  };

  const limpar = () => {
    setConfirmando(false);
    mudar(marcasVazias(n));
    anunciar(TEXTOS.tabuleiro.limpou);
    celulas.current[foco]?.focus();
  };

  const alternarLetras = () => {
    gravarJson(CHAVE_LETRAS, !letras);
    setLetras(!letras);
  };

  // ---------- Ponteiro: o ciclo é do clique do botão; os eventos de ponteiro só cuidam do arrasto de X ----------

  const aoApertar = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const i = casaDe(e.target);
    if (i < 0) return;
    ponteiro.apertar(i, marcasRef.current);
    setFoco(i);
    celulas.current[i]?.focus();
    e.preventDefault();
  };

  const aoMover = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      ponteiro.soltar();
      return;
    }
    const r = ponteiro.mover(casaDe(document.elementFromPoint(e.clientX, e.clientY)), marcasRef.current);
    if (r) mudar(r.marcas, { guardar: r.guardar, base: r.base });
  };

  const aoClicar = (i: number) => {
    const novas = ponteiro.clicar(i, marcasRef.current);
    if (novas !== null) mudar(novas);
  };

  const aoTeclar = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    ponteiro.reiniciar();
    const r = Math.floor(i / n);
    const c = i % n;
    const ir = (linha: number, coluna: number) => {
      e.preventDefault();
      mudarFoco(Math.min(n - 1, Math.max(0, linha)) * n + Math.min(n - 1, Math.max(0, coluna)));
    };
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      desfazerJogada();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.key) {
      case 'ArrowUp': return ir(r - 1, c);
      case 'ArrowDown': return ir(r + 1, c);
      case 'ArrowLeft': return ir(r, c - 1);
      case 'ArrowRight': return ir(r, c + 1);
      case 'Home': return ir(r, 0);
      case 'End': return ir(r, n - 1);
      case 'x':
      case 'X':
        e.preventDefault();
        return mudar(definirMarca(marcasRef.current, i, marcasRef.current[i] === 'x' ? '.' : 'x'));
      case 'c':
      case 'C':
        e.preventDefault();
        return mudar(definirMarca(marcasRef.current, i, marcasRef.current[i] === 'c' ? '.' : 'c'));
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        return mudar(definirMarca(marcasRef.current, i, '.'));
      default: return undefined;
    }
  };

  const dados: DadosDaGrade = { conteudo, regioes, marcas, emConflito: casas, letras };
  const titulo = tituloDoTabuleiro(n, dia);
  const statusDoConflito = textoDoConflito(motivos);

  return (
    <div className="cr-tabuleiro">
      <p className="cr-titulo-tabuleiro">{titulo}</p>
      {fase !== 'jogando' ? (
        <div className="cr-cobertura">
          {fase === 'antes' ? (
            <>
              <p className="cr-cobertura-texto">{TEXTOS.antes.aviso}</p>
              <button type="button" className="button button-primary ddo-botao-grande" onClick={correr}>
                <Play size={18} aria-hidden="true" /> {TEXTOS.antes.comecar}
              </button>
            </>
          ) : (
            <>
              <p className="cr-cobertura-titulo" role="status">{TEXTOS.pausa.pausado} <span className="cr-cobertura-tempo">{formatarTempo(ms)}</span></p>
              <p className="cr-cobertura-texto">{TEXTOS.pausa.aviso}</p>
              <button type="button" ref={botaoContinuar} className="button button-primary ddo-botao-grande" onClick={correr}>
                <Play size={18} aria-hidden="true" /> {TEXTOS.pausa.continuar}
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="cr-info">
            <span className="cr-tempo" role="timer" aria-label={TEXTOS.tabuleiro.tempo}>{formatarTempo(ms)}</span>
            <span>{TEXTOS.tabuleiro.coroas(feitas, n)}</span>
          </div>
          <div
            className="cr-grade"
            role="grid"
            aria-label={TEXTOS.tabuleiro.grade(n)}
            style={{ '--cr-n': n } as CSSProperties}
            onPointerDown={aoApertar}
            onPointerMove={aoMover}
            onPointerUp={ponteiro.soltar}
            onPointerCancel={ponteiro.cancelar}
          >
            {Array.from({ length: n }, (_, r) => (
              <div className="cr-linha" role="row" key={r}>
                {Array.from({ length: n }, (_, c) => {
                  const i = r * n + c;
                  const marca = marcas[i];
                  return (
                    <button
                      key={c}
                      type="button"
                      role="gridcell"
                      data-casa={i}
                      ref={(el) => { celulas.current[i] = el; }}
                      tabIndex={i === foco ? 0 : -1}
                      className={classesDaCasa(dados, i)}
                      aria-label={TEXTOS.casa(r, c, regioes[i], TEXTOS.estadoDaCasa[marca as '.' | 'x' | 'c']) + (casas.has(i) ? TEXTOS.emConflito : '')}
                      onFocus={() => setFoco(i)}
                      onClick={() => aoClicar(i)}
                      onKeyDown={(e) => aoTeclar(e, i)}
                    >
                      <ConteudoDaCasa marca={marca} letra={letras ? letraDaRegiao(regioes[i]) : null} />
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <p className={`cr-status${statusDoConflito ? ' cr-status--conflito' : ''}`} role="status" aria-live="polite">{statusDoConflito}</p>
          <div className="cr-acoes">
            <button type="button" className="button ddo-botao-secundario" onClick={desfazerJogada} disabled={historico.length === 0}>
              <Undo2 size={16} aria-hidden="true" /> {TEXTOS.tabuleiro.desfazer}
            </button>
            <button type="button" className="button ddo-botao-secundario" onClick={() => setConfirmando(true)} disabled={marcas === marcasVazias(n)}>
              <Eraser size={16} aria-hidden="true" /> {TEXTOS.tabuleiro.limpar}
            </button>
            <button type="button" className="button ddo-botao-secundario" aria-pressed={letras} onClick={alternarLetras}>
              <Type size={16} aria-hidden="true" /> {TEXTOS.tabuleiro.mostrarLetras}
            </button>
            <button type="button" className="button ddo-botao-secundario" onClick={parar}>
              <Pause size={16} aria-hidden="true" /> {TEXTOS.pausa.pausar}
            </button>
          </div>
          {confirmando && (
            <div className="cr-confirma" role="group" aria-label={TEXTOS.tabuleiro.limparPergunta}>
              <p>{TEXTOS.tabuleiro.limparPergunta}</p>
              <div className="cr-acoes">
                <button type="button" className="button ddo-botao-secundario" ref={botaoCancelar} onClick={() => setConfirmando(false)}>
                  {TEXTOS.tabuleiro.limparNao}
                </button>
                <button type="button" className="button button-primary" onClick={limpar}>{TEXTOS.tabuleiro.limparSim}</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Revelacao({ conteudo, estado, dia }: Ctx) {
  const { coroas, ms } = estado as { coroas: number[]; ms: number };
  return (
    <>
      <h2>{TEXTOS.fim.resolvido(ms)}</h2>
      <p>{TEXTOS.fim.sobre(conteudo.n, dia)}</p>
      <GradeSoParaVer conteudo={conteudo} coroas={coroas} />
    </>
  );
}

export default function Jogo() {
  return (
    <CascaDiaria<ConteudoCoroas>
      slug="coroas"
      titulo={META.titulo}
      regras={REGRAS}
      comoJogar={TEXTOS.comoJogar}
      ehVitoria={() => true}
      linhasCompartilhar={({ conteudo, fim }) => linhasDoCompartilhar(conteudo, fim)}
      imagemCompartilhar={imagemDoResultado}
      textoDaAcao={(acao, ctx) => (acao === 'resolveu' ? TEXTOS.fim.resolvido((ctx.estado as { ms: number }).ms) : '')}
      rotuloDaFatia={(codigo) => TEXTOS.fatia(codigo)}
      creditos={<p className="ddo-dica">{TEXTOS.creditos}</p>}
      fim={(ctx) => <Revelacao {...ctx} />}
    >
      {(ctx) => <Tabuleiro {...ctx} />}
    </CascaDiaria>
  );
}
