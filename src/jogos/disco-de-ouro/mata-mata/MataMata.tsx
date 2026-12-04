// Mata-mata (PLANO §6, C5): confrontos dois a dois até sobrar a campeã.
import { useEffect, useMemo, useState, type RefObject } from 'react';
import { ArrowLeft, RotateCcw, Share2, Undo2 } from 'lucide-react';
import { api, ErroApi } from '../api/cliente.js';
import { carregarCatalogo } from '../catalogo.js';
import { CHAVES_LOCAIS, ROTAS, indexarCatalogo, type Catalogo, type EstadoMataMata, type Faixa, type Musica, type Participante, type RespostaCampeas } from '../contrato.js';
import { carregarEscolhas } from '../escolhas.js';
import { gravarJson, lerJson, lerVolume } from '../progresso.js';
import { TEXTOS } from '../textos.js';
import Compartilhar from '../compartilhar/Compartilhar';
import { Aviso, BotaoTocar, Capa, Carregando, ErroComTentativa, LinkDeezer, NomeMusica, type EstadoDoPlay } from '../ui';
import { useAudio, useFocoAoMudar, type EstadoAudio } from '../hooks';
import { criarMataMata, desfazer, escolher, montarChave, validarEstado } from './logica.js';

type Carga =
  | { estado: 'carregando' }
  | { estado: 'erro' }
  | { estado: 'pronto'; catalogo: Catalogo; escolhas: Record<string, string> };

export default function MataMata() {
  const [carga, setCarga] = useState<Carga>({ estado: 'carregando' });
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let vivo = true;
    setCarga({ estado: 'carregando' });
    carregarCatalogo()
      .then(async (catalogo) => {
        const { escolhas } = await carregarEscolhas(catalogo);
        if (vivo) setCarga({ estado: 'pronto', catalogo, escolhas });
      })
      .catch(() => vivo && setCarga({ estado: 'erro' }));
    return () => {
      vivo = false;
    };
  }, [tentativa]);
  if (carga.estado === 'carregando') return <Carregando tela />;
  if (carga.estado === 'erro') return <ErroComTentativa texto={TEXTOS.geral.erroCatalogo} aoTentar={() => setTentativa((n) => n + 1)} />;
  return <Torneio catalogo={carga.catalogo} escolhas={carga.escolhas} />;
}

function lerEstado(indice: Map<string, unknown>): EstadoMataMata | null {
  const e = validarEstado(lerJson(CHAVES_LOCAIS.mataMata));
  return e && e.order.every((p) => indice.has(p.id)) ? e : null;
}

function Torneio({ catalogo, escolhas }: { catalogo: Catalogo; escolhas: Record<string, string> }) {
  const indice = useMemo(() => indexarCatalogo(catalogo), [catalogo]);
  const [estado, setEstado] = useState<EstadoMataMata | null>(() => lerEstado(indice));
  const [aviso, setAviso] = useState<string | null>(null);
  const audio = useAudio(lerVolume());
  const titulo = useFocoAoMudar<HTMLHeadingElement>(estado ? `${estado.id}-${estado.choices.length}` : 'inicio');

  const salvar = (e: EstadoMataMata | null) => {
    audio.fonte.pausar();
    setEstado(e);
    gravarJson(CHAVES_LOCAIS.mataMata, e);
  };

  useEffect(() => {
    const aoMudar = (ev: StorageEvent) => {
      if (ev.key !== CHAVES_LOCAIS.mataMata) return;
      setEstado(lerEstado(indice));
      setAviso(TEXTOS.mataMata.outraAba);
    };
    window.addEventListener('storage', aoMudar);
    return () => window.removeEventListener('storage', aoMudar);
  }, [indice]);

  // Pré-carrega as duas prévias do confronto aberto: o play começa quase na hora.
  const faixasDoConfronto = useMemo(() => {
    const atual = estado ? montarChave(estado).confrontoAtual : null;
    return (atual ?? []).map((p) => (indice.get(p.id)?.musica as Musica | undefined)?.audio ?? null).filter((f): f is Faixa => f !== null);
  }, [estado, indice]);
  useEffect(() => {
    if (faixasDoConfronto.length > 0) void audio.fonte.preparar(faixasDoConfronto);
  }, [audio.fonte, faixasDoConfronto]);

  const quantas = Object.keys(escolhas).length;
  const musicaDe = (p: Participante) => indice.get(p.id)?.musica as Musica;
  const escolhasMudaram = Boolean(
    estado && (estado.order.length !== quantas || estado.order.some((p) => escolhas[String(p.ano)] !== p.id)),
  );
  const novo = () => salvar(criarMataMata(escolhas));

  if (!estado) {
    return (
      <section className="ddo-mata" aria-labelledby="ddo-mata-titulo">
        <BarraVoltar />
        <header className="ddo-secao-cabeca">
          <h1 id="ddo-mata-titulo" ref={titulo} tabIndex={-1}>{TEXTOS.mataMata.titulo}</h1>
          <p>{TEXTOS.mataMata.regra}</p>
        </header>
        {quantas >= 2 ? (
          <button type="button" className="button button-primary ddo-botao-grande" onClick={novo}>{TEXTOS.mataMata.comecar}</button>
        ) : (
          <Aviso>{TEXTOS.mataMata.precisaDois}</Aviso>
        )}
      </section>
    );
  }

  const chave = montarChave(estado);
  return (
    <section className="ddo-mata" aria-labelledby="ddo-mata-titulo">
      <BarraVoltar />
      {aviso && <Aviso>{aviso}</Aviso>}
      {audio.bloqueado && <Aviso>{TEXTOS.ano.toqueParaOuvir}</Aviso>}
      {escolhasMudaram && quantas >= 2 && (
        <Aviso>
          {TEXTOS.mataMata.escolhasMudaram}{' '}
          <button type="button" className="ddo-link-discreto" onClick={novo}>{TEXTOS.mataMata.recomecar}</button>
        </Aviso>
      )}
      {chave.campea ? (
        <Vencedora estado={estado} campea={chave.campea} musica={musicaDe(chave.campea)} indice={indice} titulo={titulo} aoNovo={novo} />
      ) : chave.confrontoAtual ? (
        <>
          <header className="ddo-secao-cabeca">
            <h1 id="ddo-mata-titulo" ref={titulo} tabIndex={-1}>{TEXTOS.mataMata.pergunta}</h1>
            <p aria-live="polite">{TEXTOS.mataMata.rodada(chave.rodadaAtual, chave.totalRodadas, chave.restantes)}</p>
          </header>
          <div className="ddo-confronto">
            {chave.confrontoAtual.map((p, i) => (
              <LadoDoConfronto
                key={p.key}
                participante={p}
                musica={musicaDe(p)}
                audio={audio}
                aoFicar={() => salvar(escolher(estado, p.key))}
                separador={i === 0}
              />
            ))}
          </div>
          <div className="ddo-acoes">
            <button type="button" className="ddo-botao-icone" disabled={estado.choices.length === 0} onClick={() => salvar(desfazer(estado))}>
              <Undo2 size={18} aria-hidden="true" /> <span>{TEXTOS.mataMata.voltarUm}</span>
            </button>
            <button
              type="button"
              className="ddo-botao-icone"
              onClick={() => {
                if (window.confirm(TEXTOS.mataMata.confirmarLimpar)) novo();
              }}
            >
              <RotateCcw size={18} aria-hidden="true" /> <span>{TEXTOS.mataMata.limpar}</span>
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}

function BarraVoltar() {
  return (
    <div className="ddo-barra">
      <a className="ddo-botao-icone" href={ROTAS.jogo}>
        <ArrowLeft size={18} aria-hidden="true" /> <span>{TEXTOS.mataMata.voltarAoJogo}</span>
      </a>
    </div>
  );
}

function LadoDoConfronto({ participante, musica, audio, aoFicar, separador }: {
  participante: Participante;
  musica: Musica;
  audio: EstadoAudio;
  aoFicar: () => void;
  separador: boolean;
}) {
  const tocando = Boolean(musica.audio && audio.tocando === musica.audio.deezerId);
  const carregando = Boolean(musica.audio && audio.carregando === musica.audio.deezerId);
  const play: EstadoDoPlay = tocando ? 'tocando' : carregando ? 'carregando' : 'parado';
  const semPrevia = !musica.audio || audio.indisponiveis.has(musica.audio.deezerId);
  return (
    <>
      <article className={`ddo-lado${tocando ? ' ddo-carta-tocando' : ''}`}>
        <span className="ddo-lado-ano">{participante.ano}</span>
        <div className="ddo-carta-capa">
          <Capa musica={musica} ano={participante.ano} grande />
          {!semPrevia && musica.audio && (
            <BotaoTocar
              estado={play}
              titulo={musica.titulo}
              tamanho={22}
              aoClicar={() => {
                // Tocando ou ainda carregando: o clique para (não recomeça o carregamento).
                if (tocando || carregando) audio.fonte.pausar();
                else if (musica.audio) {
                  audio.fonte.desbloquear();
                  void audio.fonte.tocar(musica.audio);
                }
              }}
            />
          )}
        </div>
        <NomeMusica musica={musica} comoTitulo />
        {semPrevia && <span className="ddo-sem-previa">{TEXTOS.ano.previaIndisponivel}</span>}
        <button type="button" className="button button-primary ddo-escolher" onClick={aoFicar} aria-label={`${TEXTOS.mataMata.estaFica}: ${musica.titulo}`}>
          {TEXTOS.mataMata.estaFica}
        </button>
        <LinkDeezer musica={musica} />
      </article>
      {separador && <span className="ddo-vs" aria-hidden="true">×</span>}
    </>
  );
}

function Vencedora({ estado, campea, musica, indice, titulo, aoNovo }: {
  estado: EstadoMataMata;
  campea: Participante;
  musica: Musica;
  indice: ReturnType<typeof indexarCatalogo>;
  titulo: RefObject<HTMLHeadingElement>;
  aoNovo: () => void;
}) {
  const [situacao, setSituacao] = useState<'enviando' | 'registrada' | 'ja' | 'nao' | 'falhou'>('enviando');
  const [tentativa, setTentativa] = useState(0);
  const [ranking, setRanking] = useState<RespostaCampeas | null>(null);
  const [compartilhar, setCompartilhar] = useState(false);
  const itens = useMemo(() => [{ ano: campea.ano, musica }], [campea.ano, musica]);

  // Envia a campeã uma vez por mata-mata. O servidor conta uma campeã por sessão (a última);
  // 422 (voto da campeã ainda não está no servidor) não marca como enviado: tenta de novo na próxima visita.
  useEffect(() => {
    let vivo = true;
    const lidos = lerJson(CHAVES_LOCAIS.mmEnviados);
    const enviados: string[] = Array.isArray(lidos) ? lidos : [];
    const chave = `${estado.id}:${campea.id}`;
    const marcar = () => gravarJson(CHAVES_LOCAIS.mmEnviados, [...enviados.filter((x) => x !== chave), chave].slice(-50));
    const depois = () => api.campeas(10).then((r) => vivo && setRanking(r), () => undefined);
    setSituacao('enviando');
    if (enviados.includes(chave)) {
      setSituacao('registrada');
      void depois();
    } else {
      api.registrarCampea(estado.id, campea.id, estado.order.length).then(
        () => {
          marcar();
          // registrado=false (já era a campeã da sessão) também conta como registrada para a pessoa.
          if (vivo) setSituacao('registrada');
          void depois();
        },
        (erro: unknown) => {
          if (vivo) setSituacao(erro instanceof ErroApi && erro.status === 422 ? 'nao' : 'falhou');
          void depois();
        },
      );
    }
    return () => {
      vivo = false;
    };
  }, [estado.id, campea.id, estado.order.length, tentativa]);

  const textoSituacao = {
    enviando: TEXTOS.mataMata.registrando,
    registrada: TEXTOS.mataMata.registrada,
    ja: TEXTOS.mataMata.jaRegistrada,
    nao: TEXTOS.mataMata.naoRegistrada,
    falhou: TEXTOS.mataMata.falhouRegistro,
  }[situacao];

  return (
    <div className="ddo-vencedora">
      <span className="eyebrow">{TEXTOS.mataMata.campea}</span>
      <h1 id="ddo-mata-titulo" ref={titulo} tabIndex={-1} translate="no" lang="pt-BR">{musica.titulo}</h1>
      <p className="ddo-vencedora-artista" translate="no" lang="pt-BR">{musica.artista} · {campea.ano}</p>
      <Capa musica={musica} ano={campea.ano} grande />
      <p className="ddo-dica" role="status">
        {textoSituacao}{' '}
        {situacao === 'falhou' && (
          <button type="button" className="ddo-link-discreto" onClick={() => setTentativa((n) => n + 1)}>
            {TEXTOS.geral.tentarDeNovo}
          </button>
        )}
      </p>
      <div className="ddo-acoes">
        <button type="button" className="button button-primary" onClick={() => setCompartilhar(true)}>
          <Share2 size={18} aria-hidden="true" /> {TEXTOS.escolhas.compartilhar}
        </button>
        <LinkDeezer musica={musica} />
        <button type="button" className="ddo-botao-icone" onClick={aoNovo}>
          <RotateCcw size={18} aria-hidden="true" /> <span>{TEXTOS.mataMata.novo}</span>
        </button>
      </div>

      {ranking && ranking.itens.length > 0 && <RankingCampeas ranking={ranking} indice={indice} campeaId={campea.id} />}
      {compartilhar && <Compartilhar tipo="campea" itens={itens} aoFechar={() => setCompartilhar(false)} />}
    </div>
  );
}

function RankingCampeas({ ranking, indice, campeaId }: {
  ranking: RespostaCampeas;
  indice: ReturnType<typeof indexarCatalogo>;
  campeaId: string;
}) {
  return (
    <div className="ddo-ranking-campeas">
      <h2 className="ddo-subtitulo">{TEXTOS.mataMata.rankingCampeas}</h2>
      <p className="ddo-dica">{TEXTOS.mataMata.mataMatasConcluidos(ranking.total)}</p>
      <ol className="ddo-barras">
        {ranking.itens.map((o) => {
          const item = indice.get(o.id);
          if (!item) return null;
          return (
            <li key={o.id} className={o.id === campeaId ? 'ddo-barra-minha' : ''}>
              <span className="ddo-barra-nome">
                <span translate="no" lang="pt-BR">{item.musica.titulo}</span>
                <span className="ddo-dica" translate="no" lang="pt-BR"> · {item.musica.artista} ({item.ano})</span>
              </span>
              <span className="ddo-percentual-barra" aria-hidden="true"><span style={{ width: `${o.percentual}%` }} /></span>
              <strong>{TEXTOS.mataMata.vitorias(o.vitorias)}</strong>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
