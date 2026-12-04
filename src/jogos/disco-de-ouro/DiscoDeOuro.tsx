// Disco de Ouro: carrega catálogo e sessão e alterna entre menu, ano, escolhas e rankings (PLANO §6).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, ListMusic, Swords, Trophy } from 'lucide-react';
import { carregarCatalogo } from './catalogo.js';
import { carregarEscolhas, enviarPendentes, salvarEscolhas } from './escolhas.js';
import { ErroApi, api } from './api/cliente.js';
import { anosDoCatalogo, ROTAS, type Catalogo, type Musica, type RespostaVoto } from './contrato.js';
import { embaralhar } from './embaralhar.js';
import { gravarModoRapido, gravarVolume, lerModoRapido, lerSemente, lerVolume } from './progresso.js';
import { TEXTOS } from './textos.js';
import { Aviso, Carregando, ErroComTentativa } from './ui';
import { useAudio, useFocoAoMudar } from './hooks';
import TelaAno from './telas/TelaAno';
import TelaEscolhas from './telas/TelaEscolhas';
import TelaRankings from './telas/TelaRankings';
import Verificacao from './telas/Verificacao';

type Tela = 'menu' | 'ano' | 'escolhas' | 'rankings';
type Resultado = RespostaVoto | 'local';
type Carga =
  | { estado: 'carregando' }
  | { estado: 'erro' }
  | {
      estado: 'pronto';
      catalogo: Catalogo;
      escolhas: Record<string, string>;
      verificado: boolean;
      somenteAparelho: boolean;
      pendentes: string[];
    };

export default function DiscoDeOuro() {
  const [carga, setCarga] = useState<Carga>({ estado: 'carregando' });
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let vivo = true;
    setCarga({ estado: 'carregando' });
    carregarCatalogo()
      .then(async (catalogo) => {
        const sessao = await carregarEscolhas(catalogo);
        if (vivo) setCarga({ estado: 'pronto', catalogo, ...sessao });
      })
      .catch(() => {
        if (vivo) setCarga({ estado: 'erro' });
      });
    return () => {
      vivo = false;
    };
  }, [tentativa]);

  if (carga.estado === 'carregando') return <Carregando tela />;
  if (carga.estado === 'erro') return <ErroComTentativa texto={TEXTOS.geral.erroCatalogo} aoTentar={() => setTentativa((n) => n + 1)} />;
  return (
    <Jogo
      catalogo={carga.catalogo}
      escolhasIniciais={carga.escolhas}
      verificadoInicial={carga.verificado}
      somenteAparelhoInicial={carga.somenteAparelho}
      pendentesIniciais={carga.pendentes}
    />
  );
}

type EstadoSalvo = { escolhas: Record<string, string>; pendentes: string[]; somenteAparelho: boolean };

function Jogo({ catalogo, escolhasIniciais, verificadoInicial, somenteAparelhoInicial, pendentesIniciais }: {
  catalogo: Catalogo;
  escolhasIniciais: Record<string, string>;
  verificadoInicial: boolean;
  somenteAparelhoInicial: boolean;
  pendentesIniciais: string[];
}) {
  const anos = useMemo(() => anosDoCatalogo(catalogo), [catalogo]);
  const semente = useMemo(() => lerSemente(), []);
  // Escolhas, pendentes e modo do aparelho num estado só, também num ref: depois de um await,
  // a gravação parte sempre do valor mais recente (outro voto pode ter chegado no meio).
  const [salvo, setSalvo] = useState<EstadoSalvo>({
    escolhas: escolhasIniciais,
    pendentes: pendentesIniciais,
    somenteAparelho: somenteAparelhoInicial,
  });
  const salvoRef = useRef(salvo);
  const { escolhas, pendentes, somenteAparelho } = salvo;
  const [verificado, setVerificado] = useState(verificadoInicial);
  const [tela, setTela] = useState<Tela>('menu');
  const [ano, setAno] = useState(() => anos.find((a) => !(String(a) in escolhasIniciais)) ?? anos[0]);
  const [resultados, setResultados] = useState<Record<number, Resultado>>({});
  const [verAnoResultado, setVerAnoResultado] = useState(false);
  const [pendente, setPendente] = useState<{ ano: number; id: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erroVoto, setErroVoto] = useState<string | null>(null);
  const [pularAberto, setPularAberto] = useState(false);
  const [volume, setVolumeEstado] = useState(lerVolume);
  const [modoRapido, setModoRapidoEstado] = useState(lerModoRapido);
  const audio = useAudio(volume);
  const tituloMenu = useFocoAoMudar<HTMLHeadingElement>(tela);
  const telaAtual = useRef({ tela, ano });
  telaAtual.current = { tela, ano };
  const naTelaDoAno = (a: number) => telaAtual.current.tela === 'ano' && telaAtual.current.ano === a;

  const gravar = (mudanca: (atual: EstadoSalvo) => Partial<EstadoSalvo>) => {
    const novo = { ...salvoRef.current, ...mudanca(salvoRef.current) };
    salvoRef.current = novo;
    setSalvo(novo);
    salvarEscolhas(novo.escolhas, novo.somenteAparelho, novo.pendentes);
    return novo;
  };

  const setVolume = (v: number) => {
    setVolumeEstado(v);
    gravarVolume(v);
  };
  const setModoRapido = (v: boolean) => {
    setModoRapidoEstado(v);
    gravarModoRapido(v);
  };

  const feitos = anos.filter((a) => String(a) in escolhas).length;
  const proximoSemVoto = useCallback(
    (depoisDe: number | null, lista: Record<string, string>) => {
      const i = depoisDe === null ? -1 : anos.indexOf(depoisDe);
      return anos.slice(i + 1).find((a) => !(String(a) in lista)) ?? anos.find((a) => !(String(a) in lista)) ?? null;
    },
    [anos],
  );

  const irParaAno = (a: number) => {
    // Chamado em cliques: destrava o áudio no iOS dentro do gesto da pessoa.
    audio.fonte.desbloquear();
    audio.fonte.pausar();
    setAno(a);
    setVerAnoResultado(false);
    setErroVoto(null);
    setTela('ano');
    setPularAberto(false);
  };

  const registrarLocal = (a: number, id: string) => {
    gravar((atual) => ({
      escolhas: { ...atual.escolhas, [String(a)]: id },
      pendentes: [...new Set([...atual.pendentes, String(a)])],
      somenteAparelho: true,
    }));
    setResultados((r) => ({ ...r, [a]: 'local' }));
    if (naTelaDoAno(a)) setVerAnoResultado(true);
  };

  const enviarVoto = async (a: number, id: string, token?: string) => {
    setSalvando(true);
    setErroVoto(null);
    try {
      const resposta = await api.votar(a, id, token);
      const novo = gravar((atual) => ({
        escolhas: { ...atual.escolhas, [String(a)]: id },
        pendentes: atual.pendentes.filter((x) => x !== String(a)),
        somenteAparelho: false,
      }));
      setVerificado(true);
      setResultados((r) => ({ ...r, [a]: resposta }));
      if (naTelaDoAno(a)) setVerAnoResultado(true);
      // O servidor voltou e a sessão está verificada: envia o que ficou só no aparelho.
      if (novo.pendentes.length) {
        void enviarPendentes(novo.escolhas, novo.pendentes).then((faltam) => {
          gravar((atual) => ({ pendentes: atual.pendentes.filter((x) => faltam.includes(x) || !novo.pendentes.includes(x)) }));
        });
      }
    } catch (erro) {
      const e = erro instanceof ErroApi ? erro : new ErroApi(0, 'rede', '');
      const mostrar = (texto: string) => naTelaDoAno(a) && setErroVoto(texto);
      if (e.codigo === 'verificacao_necessaria') {
        setVerificado(false);
        setPendente({ ano: a, id });
      } else if (e.codigo === 'verificacao_falhou') {
        setVerificado(false);
        mostrar(TEXTOS.verificacao.falhou);
      } else if (e.status === 429) {
        mostrar(TEXTOS.erros.limite);
      } else if (e.status === 0 || e.status >= 500 || !e.codigo) {
        // Sem servidor (ou resposta que não é da API): guarda no aparelho e reenvia depois.
        registrarLocal(a, id);
      } else {
        mostrar(e.message || TEXTOS.erros.generico);
      }
    } finally {
      setSalvando(false);
    }
  };

  const aoEscolher = (id: string) => {
    audio.fonte.pausar();
    // Sem servidor, tenta direto: o Turnstile só abre se a API voltar e pedir.
    if (!verificado && !somenteAparelho) setPendente({ ano, id });
    else void enviarVoto(ano, id);
  };

  const aoProximo = () => {
    const prox = proximoSemVoto(ano, escolhas);
    if (prox === null) {
      setTela('escolhas');
      setVerAnoResultado(false);
    } else irParaAno(prox);
  };

  const musicasDoAno = useMemo(
    () => embaralhar(catalogo.anos[String(ano)] ?? [], semente, ano) as Musica[],
    [catalogo, ano, semente],
  );

  if (tela === 'ano') {
    const i = anos.indexOf(ano);
    return (
      <>
        <TelaAno
          key={ano}
          ano={ano}
          musicas={musicasDoAno}
          escolhida={escolhas[String(ano)]}
          resultado={verAnoResultado ? resultados[ano] ?? null : null}
          modoRapido={modoRapido}
          setModoRapido={setModoRapido}
          volume={volume}
          setVolume={setVolume}
          audio={audio}
          salvando={salvando}
          erro={erroVoto}
          aoEscolher={aoEscolher}
          aoProximo={aoProximo}
          ehUltimo={proximoSemVoto(ano, { ...escolhas, [String(ano)]: 'x' }) === null}
          aoAnterior={i > 0 ? () => irParaAno(anos[i - 1]) : undefined}
          aoMenu={() => {
            audio.fonte.pausar();
            setTela('menu');
          }}
          aoPular={() => setPularAberto(true)}
        />
        {pendente && (
          <Verificacao
            aoToken={(token) => {
              const p = pendente;
              setPendente(null);
              void enviarVoto(p.ano, p.id, token);
            }}
            aoFalhaDeRede={() => {
              const p = pendente;
              setPendente(null);
              registrarLocal(p.ano, p.id);
            }}
            aoCancelar={() => setPendente(null)}
          />
        )}
        {pularAberto && <PularAno anos={anos} escolhas={escolhas} aoEscolher={irParaAno} aoFechar={() => setPularAberto(false)} />}
      </>
    );
  }

  if (tela === 'escolhas') {
    return <TelaEscolhas catalogo={catalogo} anos={anos} escolhas={escolhas} pendentes={pendentes} aoVoltar={() => setTela('menu')} aoIrAno={irParaAno} />;
  }

  if (tela === 'rankings') {
    return <TelaRankings catalogo={catalogo} anos={anos} escolhas={escolhas} aoVoltar={() => setTela('menu')} />;
  }

  const continuarEm = proximoSemVoto(null, escolhas);
  return (
    <section className="ddo-menu" aria-labelledby="ddo-menu-titulo">
      <div className="ddo-menu-cabeca">
        <span className="eyebrow">{TEXTOS.geral.jogos}</span>
        <h1 id="ddo-menu-titulo" ref={tituloMenu} tabIndex={-1}>{TEXTOS.jogo.nome}</h1>
        <p className="ddo-menu-resumo">{TEXTOS.jogo.regra}</p>
        <p className="ddo-progresso">
          <span className="ddo-progresso-barra" aria-hidden="true">
            <span style={{ width: `${(feitos / anos.length) * 100}%` }} />
          </span>
          {TEXTOS.jogo.progresso(feitos, anos.length)}
        </p>
      </div>

      {catalogo.rascunho && <Aviso tom="alerta">{TEXTOS.jogo.rascunho}</Aviso>}
      {somenteAparelho && <Aviso>{TEXTOS.jogo.somenteAparelho}</Aviso>}
      {pendentes.length > 0 && <Aviso>{TEXTOS.jogo.pendentes(pendentes.length)}</Aviso>}

      <div className="ddo-menu-acoes">
        {continuarEm !== null ? (
          <button type="button" className="button button-primary ddo-botao-grande" onClick={() => irParaAno(continuarEm)}>
            {feitos === 0 ? TEXTOS.jogo.comecar : TEXTOS.jogo.continuar} {continuarEm}
          </button>
        ) : (
          <button type="button" className="button button-primary ddo-botao-grande" onClick={() => setTela('escolhas')}>
            <Check size={18} aria-hidden="true" /> {TEXTOS.jogo.escolhas}
          </button>
        )}
        <div className="ddo-menu-grade">
          <button type="button" className="ddo-menu-item" onClick={() => setPularAberto(true)}>
            <CalendarDays size={20} aria-hidden="true" /> {TEXTOS.jogo.pular}
          </button>
          <button type="button" className="ddo-menu-item" onClick={() => setTela('escolhas')}>
            <ListMusic size={20} aria-hidden="true" /> {TEXTOS.jogo.escolhas}
          </button>
          <button type="button" className="ddo-menu-item" onClick={() => setTela('rankings')}>
            <Trophy size={20} aria-hidden="true" /> {TEXTOS.jogo.rankings}
          </button>
          {feitos >= 2 ? (
            <a className="ddo-menu-item" href={ROTAS.mataMata}>
              <Swords size={20} aria-hidden="true" /> {TEXTOS.jogo.mataMata}
            </a>
          ) : (
            <span className="ddo-menu-item ddo-menu-item-desligado" aria-disabled="true" title={TEXTOS.escolhas.precisaDois}>
              <Swords size={20} aria-hidden="true" /> {TEXTOS.jogo.mataMata}
            </span>
          )}
        </div>
        {feitos > 0 && continuarEm !== anos[0] && (
          <button type="button" className="ddo-link-discreto" onClick={() => irParaAno(anos[0])}>
            {TEXTOS.jogo.recomecar}
          </button>
        )}
      </div>

      <details className="ddo-curadoria">
        <summary>{TEXTOS.jogo.comoEscolhemos}</summary>
        <p>{TEXTOS.jogo.curadoria}</p>
      </details>

      {pularAberto && <PularAno anos={anos} escolhas={escolhas} aoEscolher={irParaAno} aoFechar={() => setPularAberto(false)} />}
    </section>
  );
}

function PularAno({ anos, escolhas, aoEscolher, aoFechar }: {
  anos: number[];
  escolhas: Record<string, string>;
  aoEscolher: (ano: number) => void;
  aoFechar: () => void;
}) {
  const titulo = useFocoAoMudar<HTMLHeadingElement>(true);
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoFechar();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [aoFechar]);
  return (
    <div className="ddo-sobreposicao" onClick={aoFechar}>
      <div className="ddo-dialogo" role="dialog" aria-modal="true" aria-labelledby="ddo-pular-titulo" onClick={(e) => e.stopPropagation()}>
        <div className="ddo-dialogo-cabeca">
          <h2 id="ddo-pular-titulo" ref={titulo} tabIndex={-1}>{TEXTOS.pular.titulo}</h2>
          <button type="button" className="ddo-fechar" onClick={aoFechar}>{TEXTOS.geral.fechar}</button>
        </div>
        <ol className="ddo-grade-anos">
          {anos.map((a) => {
            const feito = String(a) in escolhas;
            return (
              <li key={a}>
                <button type="button" className={feito ? 'ddo-ano-feito' : ''} onClick={() => aoEscolher(a)}>
                  {a}
                  {feito && (
                    <>
                      <Check size={12} aria-hidden="true" />
                      <span className="sr-only"> ({TEXTOS.pular.escolhido})</span>
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
