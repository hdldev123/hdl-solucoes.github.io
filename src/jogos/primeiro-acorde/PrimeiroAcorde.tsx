// Primeiro Acorde: carrega o desafio do dia e alterna entre jogo, fim e "sem desafio".
// O servidor decide tudo (PLANO PA-D3, PA-D4); o aparelho só mostra o estado devolvido.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DURACAO_PREVIA,
  segundosDaEtapa,
  type Acao,
  type CorpoPalpite,
  type DesafioAtivo,
  type EstadoPartida,
  type IdOpcao,
  type UltimaAcao,
} from './contrato.js';
import { ErroApiPA, api } from './api.js';
import { ordenarParaAparelho, lerSementePA } from './embaralhar-opcoes.js';
import { calcularSequencia, gravarHistorico, lerHistorico, registrarResultado } from './sequencia.js';
import { TEXTOS } from './textos.js';
import { deslocamentoDoRelogio, useTrecho, useVolume } from './hooks';
import { Carregando, ErroComTentativa } from './ui';
import TelaJogo from './telas/TelaJogo';
import TelaFim from './telas/TelaFim';
import SemDesafio from './telas/SemDesafio';
import Verificacao from '../disco-de-ouro/telas/Verificacao';
import './primeiro-acorde.css';

type Carga =
  | { estado: 'carregando' }
  | { estado: 'erro'; texto: string }
  | { estado: 'pronto'; resposta: Awaited<ReturnType<typeof api.desafio>>; deslocamento: number };

type Jogada = { acao: Acao; opcao?: IdOpcao };
type ErroJogada = { texto: string; podeTentar: boolean; /** O "Tentar de novo" reabre a verificação em vez de reenviar. */ reverificar?: boolean };

const MARGEM_VIRADA_MS = 500;
const MAX_TEMPORIZADOR_MS = 2 ** 31 - 1;
const ANTECEDENCIA_URL_MS = 60_000;
/** Espalha as recargas da virada do dia para os aparelhos não baterem juntos no servidor. */
const ATRASO_MAXIMO_VIRADA_MS = 30_000;

export default function PrimeiroAcorde() {
  const [carga, setCarga] = useState<Carga>({ estado: 'carregando' });
  const [tentativa, setTentativa] = useState(0);
  const [avisoRecarga, setAvisoRecarga] = useState('');
  const recarregar = useCallback(() => setTentativa((n) => n + 1), []);
  const recarregarComAviso = useCallback((texto: string) => {
    setAvisoRecarga(texto);
    setTentativa((n) => n + 1);
  }, []);

  useEffect(() => {
    let vivo = true;
    setCarga({ estado: 'carregando' });
    api
      .desafio()
      .then((resposta) => {
        if (!vivo) return;
        setAvisoRecarga('');
        setCarga({ estado: 'pronto', resposta, deslocamento: deslocamentoDoRelogio(resposta.agora) });
      })
      .catch((e: unknown) => {
        const limite = e instanceof ErroApiPA && e.status === 429;
        if (!vivo) return;
        setAvisoRecarga('');
        setCarga({ estado: 'erro', texto: limite ? TEXTOS.erros.limite : TEXTOS.erros.desafio });
      });
    return () => {
      vivo = false;
    };
  }, [tentativa]);

  // Na virada do dia (horário de Brasília), pega o desafio novo.
  const proximoEm = carga.estado === 'pronto' ? carga.resposta.proximoEm : null;
  const deslocamento = carga.estado === 'pronto' ? carga.deslocamento : 0;
  useEffect(() => {
    if (!proximoEm) return undefined;
    const falta = Date.parse(proximoEm) - (Date.now() + deslocamento);
    if (!Number.isFinite(falta)) return undefined;
    const atraso = Math.random() * ATRASO_MAXIMO_VIRADA_MS;
    const id = setTimeout(recarregar, Math.min(MAX_TEMPORIZADOR_MS, Math.max(0, falta) + MARGEM_VIRADA_MS + atraso));
    return () => clearTimeout(id);
  }, [proximoEm, deslocamento, recarregar]);

  if (carga.estado === 'carregando') return <Carregando tela texto={avisoRecarga || undefined} />;
  if (carga.estado === 'erro') return <ErroComTentativa texto={carga.texto} aoTentar={recarregar} />;
  const { resposta } = carga;
  if (resposta.status === 'sem_desafio') {
    return <SemDesafio resposta={resposta} sequencia={calcularSequencia(lerHistorico(), resposta.dia)} aoTentar={recarregar} />;
  }
  return <Partida key={`${resposta.dia}-${tentativa}`} inicial={resposta} deslocamento={carga.deslocamento} aoRecarregar={recarregarComAviso} />;
}

function Partida({ inicial, deslocamento, aoRecarregar }: { inicial: DesafioAtivo; deslocamento: number; aoRecarregar: (aviso: string) => void }) {
  const [desafio, setDesafio] = useState(inicial);
  const [volume, setVolume] = useVolume();
  const [enviando, setEnviando] = useState(false);
  const [status, setStatus] = useState('');
  const [erro, setErro] = useState<ErroJogada | null>(null);
  const [erroAudio, setErroAudio] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const [historico, setHistorico] = useState(() => lerHistorico());
  const semente = useMemo(() => lerSementePA(), []);
  const opcoes = useMemo(() => ordenarParaAparelho(desafio.opcoes, semente, desafio.numero), [desafio.opcoes, desafio.numero, semente]);
  const trecho = useTrecho(desafio.audio?.url ?? null, desafio.audio?.inicio ?? 0, volume);

  // Tudo que os callbacks assíncronos (token do Turnstile, resposta do servidor) precisam ler fresco.
  const desafioRef = useRef(desafio);
  desafioRef.current = desafio;
  const enviandoRef = useRef(false);
  const pendente = useRef<Jogada | null>(null);
  const ultimaJogada = useRef<Jogada | null>(null);
  const errosDeMidia = useRef(0);
  const jaTocou = useRef(false);
  const interagiu = useRef(false);
  const renovando = useRef(false);
  /** Segundos a tocar assim que a URL renovada for carregada (o toque em "Ouvir" não se perde). */
  const tocarDepois = useRef<number | null>(null);
  const trechoRef = useRef(trecho);
  trechoRef.current = trecho;

  // Ao ver o fim (GET ou POST), guarda o resultado para a sequência. O primeiro resultado do dia vale (PA-D16).
  const { status: situacao, dia, numero, partida } = desafio;
  useEffect(() => {
    if (situacao !== 'fim' || !partida.resultado) return;
    const novo = registrarResultado(lerHistorico(), dia, { numero, resultado: partida.resultado, historico: partida.historico.join('') });
    gravarHistorico(novo);
    setHistorico(novo);
  }, [situacao, dia, numero, partida]);
  const sequencia = useMemo(() => calcularSequencia(historico, dia), [historico, dia]);

  const aplicar = useCallback((estado: EstadoPartida) => {
    setDesafio((d) => ({
      ...d,
      status: estado.status,
      dia: estado.dia,
      numero: estado.numero,
      partida: estado.partida,
      revelacao: estado.revelacao,
      comunidade: estado.comunidade,
    }));
  }, []);

  // Pede o desafio de novo para trocar a URL da prévia (vence em ~15 min); a partida fica como está.
  // O servidor pode devolver a mesma URL (cache) ou falhar: nesses casos recarrega a URL atual, que é o que
  // tira o <audio> do estado de erro. Só mostra o aviso quando nem isso é possível (sem prévia).
  const renovarAudio = useCallback(async (tocarSegundos?: number) => {
    renovando.current = true;
    setErroAudio(false);
    setStatus(TEXTOS.audio.atualizando);
    let urlNova = false;
    try {
      const nova = await api.desafio();
      const atual = desafioRef.current;
      if (nova.dia !== atual.dia) {
        renovando.current = false;
        setStatus('');
        aoRecarregar(TEXTOS.status.desafioMudou);
        return;
      }
      if (nova.status !== 'sem_desafio' && nova.audio && nova.audio.url !== atual.audio?.url) {
        const audio = nova.audio;
        if (tocarSegundos !== undefined) tocarDepois.current = tocarSegundos;
        setDesafio((d) => ({ ...d, audio }));
        urlNova = true;
      }
    } catch {
      // Segue para a URL atual.
    }
    renovando.current = false;
    setStatus('');
    if (urlNova) return;
    if (!desafioRef.current.audio) {
      setErroAudio(true);
      return;
    }
    trechoRef.current.recarregar();
    if (tocarSegundos !== undefined) trechoRef.current.tocar(tocarSegundos);
  }, [aoRecarregar]);

  // Com a URL renovada já carregada pelo hook (efeito acima, na ordem de declaração), toca o que a pessoa pediu.
  const urlAudio = desafio.audio?.url;
  useEffect(() => {
    const segundos = tocarDepois.current;
    if (segundos === null) return;
    tocarDepois.current = null;
    trechoRef.current.tocar(segundos);
  }, [urlAudio]);

  // Trecho que chegou a tocar: a mídia está saudável, zera a conta de erros.
  useEffect(() => {
    if (trecho.estado === 'tocando') errosDeMidia.current = 0;
  }, [trecho.estado]);

  // 1º erro de mídia: URL nova. 2º erro: aviso com "Tentar de novo".
  useEffect(() => {
    if (!trecho.erro) return;
    errosDeMidia.current += 1;
    if (errosDeMidia.current === 1) void renovarAudio();
    else setErroAudio(true);
  }, [trecho.erro, renovarAudio]);

  const jogar = async (jogada: Jogada, turnstile?: string) => {
    if (enviandoRef.current) return;
    enviandoRef.current = true;
    setEnviando(true);
    setErro(null);
    ultimaJogada.current = jogada;
    const atual = desafioRef.current;
    const corpo: CorpoPalpite = {
      dia: atual.dia,
      etapa: atual.partida.etapa,
      acao: jogada.acao,
      ...(jogada.acao === 'palpite' && jogada.opcao ? { opcao: jogada.opcao } : {}),
      ...(turnstile ? { turnstile } : {}),
    };
    try {
      const { ultimaAcao, ...estado } = await api.jogar(corpo);
      interagiu.current = true;
      aplicar(estado);
      setDesafio((d) => ({ ...d, verificado: true }));
      setStatus(mensagemDaJogada(ultimaAcao, estado));
      if (estado.status === 'jogando') trechoRef.current.tocar(segundosDaEtapa(estado.partida.etapa));
      else trechoRef.current.parar();
    } catch (e) {
      tratarErro(e, jogada);
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  };

  const tratarErro = (e: unknown, jogada: Jogada) => {
    const err = e instanceof ErroApiPA ? e : null;
    if (!err || err.status === 0) {
      setErro({ texto: TEXTOS.erros.rede, podeTentar: true });
    } else if (err.codigo === 'verificacao_necessaria') {
      // Reserva: o cookie da sessão venceu depois de a página abrir.
      setDesafio((d) => ({ ...d, verificado: false }));
      pendente.current = jogada;
      setVerificando(true);
    } else if (err.codigo === 'verificacao_falhou') {
      setDesafio((d) => ({ ...d, verificado: false }));
      setErro({ texto: TEXTOS.erros.verificacao, podeTentar: true, reverificar: true });
    } else if (err.codigo === 'dia_encerrado') {
      aoRecarregar(TEXTOS.status.desafioMudou);
    } else if ((err.codigo === 'etapa_desatualizada' || err.codigo === 'partida_encerrada') && err.corpo?.estado) {
      aplicar(err.corpo.estado);
      setStatus(TEXTOS.status.atualizada);
    } else if (err.status === 429) {
      setErro({ texto: TEXTOS.erros.limite, podeTentar: false });
    } else if (err.status === 503) {
      setErro({ texto: TEXTOS.erros.indisponivel, podeTentar: true });
    } else {
      setErro({ texto: TEXTOS.erros.generico, podeTentar: true });
    }
  };

  // O token do Turnstile chega num callback criado na abertura do diálogo: sempre chama a versão mais nova.
  const jogarRef = useRef(jogar);
  jogarRef.current = jogar;

  const aoToken = (token: string) => {
    setVerificando(false);
    const jogada = pendente.current;
    pendente.current = null;
    if (jogada) void jogarRef.current(jogada, token);
  };
  const aoFalhaDeRede = () => {
    setVerificando(false);
    pendente.current = null;
    setErro({ texto: TEXTOS.erros.rede, podeTentar: true });
  };
  const aoCancelar = () => {
    setVerificando(false);
    pendente.current = null;
  };

  // Perto de vencer a URL, o toque libera o áudio (iOS), renova a URL e toca sozinho depois do carregamento.
  const tocarTrecho = (segundos: number) => {
    const audio = desafioRef.current.audio;
    if (!jaTocou.current && audio && Date.parse(audio.expiraEm) - (Date.now() + deslocamento) < ANTECEDENCIA_URL_MS) {
      jaTocou.current = true;
      trecho.desbloquear();
      void renovarAudio(segundos);
      return;
    }
    jaTocou.current = true;
    trecho.tocar(segundos);
  };

  // Tocando ou carregando depois do toque: o toque seguinte cancela, não reinicia.
  const emAndamento = trecho.tocando || trecho.estado === 'carregando';

  const ouvir = () => {
    if (renovando.current) return;
    if (emAndamento) {
      trecho.parar();
      return;
    }
    tocarTrecho(segundosDaEtapa(desafio.partida.etapa));
  };

  const ouvirDeNovo = () => {
    if (renovando.current) return;
    if (emAndamento) {
      trecho.parar();
      return;
    }
    tocarTrecho(DURACAO_PREVIA - (desafio.audio?.inicio ?? 0));
  };

  // O toque da pessoa libera o áudio (iOS) antes de esperar o servidor ou a verificação.
  // Sem verificação feita (GET desafio.verificado), abre o Turnstile direto, sem mandar a jogada sem token.
  const iniciarJogada = (jogada: Jogada) => {
    if (enviandoRef.current) return;
    trecho.desbloquear();
    if (!desafioRef.current.verificado) {
      ultimaJogada.current = jogada;
      pendente.current = jogada;
      setErro(null);
      setVerificando(true);
      return;
    }
    void jogar(jogada);
  };
  const escolher = (id: IdOpcao) => iniciarJogada({ acao: 'palpite', opcao: id });
  const pular = () => iniciarJogada({ acao: 'pular' });

  const tentarDeNovo = () => {
    const jogada = ultimaJogada.current;
    const reverificar = erro?.reverificar;
    setErro(null);
    if (!jogada) return;
    if (reverificar) {
      pendente.current = jogada;
      setVerificando(true);
      return;
    }
    void jogar(jogada);
  };

  // "Tentar de novo" do áudio sempre carrega de novo (URL nova ou a atual); se falhar outra vez, volta o aviso.
  const tentarAudio = () => {
    errosDeMidia.current = 1;
    void renovarAudio();
  };

  if (desafio.status === 'fim') {
    return (
      <>
        <TelaFim
          desafio={desafio}
          sequencia={sequencia}
          trecho={trecho}
          deslocamento={deslocamento}
          focar={interagiu.current}
          aoOuvirDeNovo={ouvirDeNovo}
        />
        {desafio.audio && erroAudio && <ErroComTentativa texto={TEXTOS.audio.falhou} aoTentar={tentarAudio} />}
        {erro && <ErroComTentativa texto={erro.texto} aoTentar={tentarDeNovo} />}
      </>
    );
  }

  return (
    <>
      {!desafio.audio || erroAudio ? (
        <ErroComTentativa
          texto={!desafio.audio ? TEXTOS.audio.semPrevia : TEXTOS.audio.falhou}
          aoTentar={tentarAudio}
        />
      ) : (
        <TelaJogo
          desafio={desafio}
          opcoes={opcoes}
          trecho={trecho}
          enviando={enviando}
          focar={interagiu.current}
          status={status}
          volume={volume}
          aoMudarVolume={setVolume}
          aoOuvir={ouvir}
          aoEscolher={escolher}
          aoPular={pular}
        />
      )}
      {erro && (
        <div className="pa-erro" role="alert">
          <p>{erro.texto}</p>
          {erro.podeTentar && (
            <button type="button" className="button ddo-botao-secundario" onClick={tentarDeNovo}>
              {TEXTOS.geral.tentarDeNovo}
            </button>
          )}
        </div>
      )}
      {verificando && (
        <Verificacao
          titulo={TEXTOS.verificacao.titulo}
          texto={TEXTOS.verificacao.texto}
          aoToken={aoToken}
          aoFalhaDeRede={aoFalhaDeRede}
          aoCancelar={aoCancelar}
        />
      )}
    </>
  );
}

function mensagemDaJogada(ultima: UltimaAcao, estado: EstadoPartida): string {
  const fim = estado.status === 'fim';
  const segundos = segundosDaEtapa(estado.partida.etapa);
  if (ultima === 'acertou') return TEXTOS.status.acertou;
  if (ultima === 'desistiu') return TEXTOS.status.desistiu;
  if (ultima === 'errou') return fim ? TEXTOS.status.errouFim : TEXTOS.status.errou(segundos);
  return TEXTOS.status.pulou(segundos);
}
