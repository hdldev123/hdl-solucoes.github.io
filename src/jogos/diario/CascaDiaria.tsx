// Casca de todo jogo diário (docs/jogos/diario/PLANO.md, D-21): carga com correção de dia, partida no aparelho, fim, envio
// único do resultado, Turnstile no fim, comunidade, sequência, compartilhar e contagem até a virada.
// O jogo só desenha o tabuleiro (`children`) e a revelação (`fim`) e escreve as regras puras.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Copy, RotateCcw, Share2 } from 'lucide-react';
import {
  CHAVE_VERIFICADO,
  JOGOS_DIARIOS,
  type CorpoResultado,
  type Comunidade,
  type DesafioDoDia,
  type Ensaio,
  type FimDePartida,
  type RegrasJogoDiario,
  type SemDesafioDiario,
  linkDoJogo,
} from './contrato.js';
import { criarClienteDiario, type ClienteDiario } from './api.js';
import { montarTextoCompartilhar, compartilharTexto } from './compartilhar.js';
import { codigoNaComunidade, percentilParaMostrar } from './comunidade.js';
import { reenviarPendenteAnterior, rotacionarPartida } from './partida-local.js';
import { calcularSequencia, gravarHistorico, lerHistorico, registrarResultado } from './sequencia.js';
import { TEXTOS } from './textos.js';
import { useComunidade, useDesafioDiario, useEnvioResultado, useFocoAoMudar, usePartidaLocal, type ResultadoDaJogada } from './hooks';
import {
  Aviso,
  AvisoPrivacidadeDiario,
  Carregando,
  ComoJogar,
  ContagemProximo,
  ErroComTentativa,
  GraficoComunidade,
  PainelSequencia,
  SeloEnsaio,
  type RotuloDaFatia,
} from './ui';
import { lerJson } from '../disco-de-ouro/progresso.js';
import Verificacao from '../disco-de-ouro/telas/Verificacao';
import FolhaCompartilhar from '../compartilhar/FolhaCompartilhar';
import type { ExtrasDaImagem } from '../compartilhar/cartaz-diario.js';
import './diario.css';

/** O que a casca entrega ao tabuleiro (`children`) e à revelação (`fim`). */
export type ContextoDoJogo<C = any> = { // eslint-disable-line @typescript-eslint/no-explicit-any
  conteudo: C;
  dia: string;
  numero: number;
  ensaio: Ensaio | null;
  /** Estado das regras (`regras.estadoInicial` e `aplicar`); só leitura. */
  estado: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  jogadas: unknown[];
  fim: FimDePartida | null;
  ultimaAcao: string;
  /** Aplica uma jogada (dado bruto em JSON, o mesmo que vai ao servidor). `ok: false` não muda nada. */
  jogar: (jogada: unknown) => ResultadoDaJogada;
  /** Texto para o leitor de tela (aria-live="polite"). */
  anunciar: (texto: string) => void;
  /** Já houve uma jogada nesta página: só então o foco vai ao resultado. */
  focar: boolean;
};

export type PropsCasca<C = any> = { // eslint-disable-line @typescript-eslint/no-explicit-any
  /** Chave de JOGOS_DIARIOS. */
  slug: string;
  titulo: string;
  regras: RegrasJogoDiario;
  /** Itens do "Como jogar" (aberto na primeira visita). */
  comoJogar: readonly string[];
  /** O que conta como vitória para a sequência. */
  ehVitoria: (fim: FimDePartida) => boolean;
  /** Linhas do texto de compartilhar, sem spoiler. A casca põe o título, o número e o link do jogo. */
  linhasCompartilhar: (ctx: ContextoDoJogo<C>) => string[];
  /**
   * Imagem 9:16 do resultado, sem spoiler. Com ela, "Compartilhar resultado" abre a folha com a prévia (como no Primeiro
   * Acorde) e o texto vira a legenda; sem ela (ou com null), compartilha só o texto. Chamada no toque, com os dados do momento.
   */
  imagemCompartilhar?: (ctx: ContextoDoJogo<C> & { fim: FimDePartida }, extras: ExtrasDaImagem) => ImagemDoResultado | null;
  /** Tabuleiro: mostrado enquanto a partida não terminou. */
  children: (ctx: ContextoDoJogo<C>) => ReactNode;
  /** Revelação: mostrada depois do fim, antes da comunidade. */
  fim: (ctx: ContextoDoJogo<C>) => ReactNode;
  /** Texto anunciado depois de cada jogada boa. */
  textoDaAcao?: (ultimaAcao: string, ctx: ContextoDoJogo<C>) => string;
  /** Rótulo de cada fatia do gráfico da comunidade. */
  rotuloDaFatia?: RotuloDaFatia;
  /** Créditos do jogo (fontes, licenças); o aviso de privacidade comum já vem na casca (D-24). */
  creditos?: ReactNode;
  /** Cliente da API; só para testes e para a página de teste. */
  cliente?: ClienteDiario;
  /** Sigla de armazenamento local no lugar da de `JOGOS_DIARIOS[slug]`; só para a página de teste (não toca nas chaves do jogo real). */
  siglaDeTeste?: string;
};

/** O gerador da imagem e o texto alternativo da prévia. */
export type ImagemDoResultado = { gerar: () => Promise<Blob>; alt: string };

/** AAAA-MM-DD → DD/MM/AAAA. */
function dataLonga(dia: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : dia;
}

/** AAAA-MM-DD → DD/MM. */
function dataCurta(dia: string | null) {
  const m = dia ? /^\d{4}-(\d{2})-(\d{2})$/.exec(dia) : null;
  return m ? `${m[2]}/${m[1]}` : null;
}

export default function CascaDiaria<C = any>(props: PropsCasca<C>) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const { slug } = props;
  const cliente = useMemo(() => props.cliente ?? criarClienteDiario(slug), [props.cliente, slug]);
  const { carga, recarregar } = useDesafioDiario(cliente);

  if (carga.estado === 'carregando') return <Carregando tela texto={TEXTOS.geral.carregando} />;
  if (carga.estado === 'erro') return <ErroComTentativa texto={carga.texto} aoTentar={recarregar} />;
  const { resposta, deslocamento } = carga;
  if (resposta.status === 'sem_desafio') return <TelaSemDesafio {...props} resposta={resposta} aoTentar={recarregar} />;
  return <Partida key={resposta.dia} {...props} cliente={cliente} desafio={resposta} deslocamento={deslocamento} />;
}

function TelaSemDesafio<C>({ titulo, resposta, aoTentar }: PropsCasca<C> & { resposta: SemDesafioDiario; aoTentar: () => void }) {
  const texto =
    resposta.motivo === 'antes_do_inicio'
      ? TEXTOS.semDesafio.antesDoInicio(dataCurta(resposta.comecaEm))
      : resposta.motivo === 'fila_encerrada'
        ? TEXTOS.semDesafio.filaEncerrada
        : resposta.motivo === 'pausado'
          ? TEXTOS.semDesafio.pausado
          : TEXTOS.semDesafio.indisponivel;
  return (
    <section className="jd-jogo jd-sem-desafio" aria-labelledby="jd-titulo">
      <header className="ddo-secao-cabeca">
        <span className="eyebrow">{TEXTOS.geral.eyebrow}</span>
        <h1 id="jd-titulo">{titulo}</h1>
        <p role="status">{texto}</p>
      </header>
      {resposta.ensaio && <SeloEnsaio ensaio={resposta.ensaio} />}
      <div className="ddo-acoes">
        {resposta.motivo === 'indisponivel' && (
          <button type="button" className="button ddo-botao-secundario" onClick={aoTentar}>
            <RotateCcw size={16} aria-hidden="true" /> {TEXTOS.geral.tentarDeNovo}
          </button>
        )}
        <a className="button button-primary" href="/jogos/">
          {TEXTOS.geral.verJogos} <ArrowRight size={18} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}

type PropsPartida<C> = PropsCasca<C> & { cliente: ClienteDiario; desafio: DesafioDoDia; deslocamento: number };

function Partida<C>(props: PropsPartida<C>) {
  const { slug, titulo, regras, comoJogar, ehVitoria, linhasCompartilhar, cliente, desafio, deslocamento } = props;
  const sigla = props.siglaDeTeste ?? JOGOS_DIARIOS[slug as keyof typeof JOGOS_DIARIOS];
  const { dia, numero, ensaio } = desafio;
  const conteudo = desafio.conteudo as C;
  // Antes de ler a partida de hoje: a de ontem sem envio vai para a fila de pendentes (a de anteontem é apagada).
  useState(() => rotacionarPartida(sigla, dia));
  const local = usePartidaLocal(regras, conteudo, { sigla, dia });
  const [status, setStatus] = useState('');
  const [aviso, setAviso] = useState('');
  const interagiu = useRef(false);
  const [historico, setHistorico] = useState(() => lerHistorico(sigla));
  // Imagem aberta na folha: guardada no toque, para a prévia não ser gerada de novo a cada render.
  const [folha, setFolha] = useState<ImagemDoResultado | null>(null);
  const fecharFolha = useCallback(() => setFolha(null), []);

  const envio = useEnvioResultado({
    cliente,
    dia,
    jogadas: local.jogadas,
    fim: local.fim,
    envio: local.envio,
    aoMudarEnvio: local.registrarEnvio,
  });

  // Contexto sempre fresco para os callbacks do jogo.
  const contexto: ContextoDoJogo<C> = {
    conteudo,
    dia,
    numero,
    ensaio,
    estado: local.estado,
    jogadas: local.jogadas,
    fim: local.fim,
    ultimaAcao: local.ultimaAcao,
    jogar: (jogada) => {
      const r = local.jogar(jogada);
      if (r.ok) {
        interagiu.current = true;
        const texto = props.textoDaAcao?.(r.ultimaAcao, { ...contexto, estado: r.estado, jogadas: r.jogadas, fim: r.fim, ultimaAcao: r.ultimaAcao });
        if (texto) setStatus(texto);
      }
      return r;
    },
    anunciar: setStatus,
    focar: interagiu.current,
  };

  // Reenvia, sem avisar, o resultado de ontem que ficou pendente (só com o aparelho já verificado: sem Turnstile aqui).
  useEffect(() => {
    if (lerJson(CHAVE_VERIFICADO) === true) void reenviarPendenteAnterior(sigla, dia, (corpo) => cliente.enviarResultado(corpo as CorpoResultado));
  }, [sigla, dia, cliente]);

  // Ao fim, guarda o resultado para a sequência (o primeiro resultado do dia vale).
  const fim = local.fim;
  useEffect(() => {
    if (!fim) return;
    const novo = registrarResultado(lerHistorico(sigla), dia, { numero, codigo: fim.codigo, vitoria: ehVitoria(fim) });
    gravarHistorico(sigla, novo);
    setHistorico(novo);
    // `ehVitoria` é do jogo e não muda dentro do dia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fim?.codigo, sigla, dia, numero]);
  const sequencia = useMemo(() => calcularSequencia(historico, dia), [historico, dia]);

  // Comunidade: depois que o envio se resolveu (ou falhou), para o gráfico poder somar o próprio resultado.
  const resolvido = local.envio !== null && local.envio.situacao !== 'pendente';
  const comunidadeAtiva = fim !== null && (resolvido || envio.fase === 'falhou');
  const enviadoEm = local.envio?.situacao === 'enviado' && local.envio.registrado ? local.envio.enviadoEm : null;
  const comunidade = useComunidade(cliente, dia, comunidadeAtiva, fim, enviadoEm);

  const focoFim = useFocoAoMudar<HTMLDivElement>(fim?.codigo ?? null, interagiu.current);

  const cabeca = (
    <header className="ddo-secao-cabeca jd-cabeca">
      <span className="eyebrow">{TEXTOS.geral.eyebrow}</span>
      <h1 id="jd-titulo">{TEXTOS.geral.titulo(titulo, numero)}</h1>
      <p className="jd-data">{dataLonga(dia)}</p>
    </header>
  );
  const anuncio = <p className="sr-only" role="status" aria-live="polite">{status}</p>;

  if (!fim) {
    return (
      <section className="jd-jogo" aria-labelledby="jd-titulo">
        {cabeca}
        {ensaio && <SeloEnsaio ensaio={ensaio} />}
        <ComoJogar sigla={sigla} itens={comoJogar} />
        {props.children(contexto)}
        {anuncio}
        <BlocoDeEnvio envio={envio} situacao={null} />
        {envio.fase === 'verificando' && <DialogoDeVerificacao envio={envio} />}
      </section>
    );
  }

  const textoCompartilhado = montarTextoCompartilhar({ titulo, numero, linhas: linhasCompartilhar({ ...contexto, fim }), slug });
  const compartilhar = async (copiar: boolean) => {
    const r = await compartilharTexto(textoCompartilhado, copiar ? { clipboard: navigator.clipboard } : undefined);
    setAviso(
      r === 'compartilhado' ? TEXTOS.fim.compartilhado : r === 'copiado' ? TEXTOS.fim.copiado : r === 'falhou' ? TEXTOS.fim.compartilharFalhou : '',
    );
  };
  const resposta = comunidade.carga.estado === 'pronto' ? comunidade.carga.resposta : null;
  // Percentil só para quem venceu: "melhor que N%" não se diz a quem perdeu.
  const percentil = resposta ? percentilParaMostrar(resposta.comunidade as Comunidade, fim, ehVitoria(fim)) : null;
  const abrirCompartilhar = () => {
    let imagem: ImagemDoResultado | null = null;
    try {
      imagem = props.imagemCompartilhar?.(
        { ...contexto, fim },
        { sequencia: { atual: sequencia.atual, melhor: sequencia.melhor }, comunidade: resposta ? (resposta.comunidade as Comunidade) : null, percentil },
      ) ?? null;
    } catch {
      // Dado inesperado da partida: compartilha só o texto, que sempre funcionou.
      imagem = null;
    }
    if (imagem) setFolha(imagem);
    else void compartilhar(false);
  };

  return (
    <section className="jd-jogo jd-fim" aria-labelledby="jd-titulo">
      {cabeca}
      {ensaio && <SeloEnsaio ensaio={ensaio} />}
      <div ref={focoFim} tabIndex={-1} aria-live="polite" className="jd-revelacao">
        {props.fim({ ...contexto, fim })}
      </div>
      {anuncio}
      <BlocoDeEnvio envio={envio} situacao={local.envio?.situacao ?? null} registrado={local.envio?.situacao === 'enviado' ? local.envio.registrado : null} />
      {resposta ? (
        <GraficoComunidade comunidade={resposta.comunidade as Comunidade} meuCodigo={codigoNaComunidade(resposta.comunidade as Comunidade, fim)} percentil={percentil} rotulo={props.rotuloDaFatia} />
      ) : (
        <p className="ddo-dica" role="status">
          {!comunidadeAtiva ? TEXTOS.fim.aguardandoEnvio : comunidade.carga.estado === 'erro' ? TEXTOS.erros.comunidade : TEXTOS.fim.carregandoComunidade}
        </p>
      )}
      {comunidade.carga.estado === 'erro' && (
        <div className="ddo-acoes">
          <button type="button" className="button ddo-botao-secundario" onClick={comunidade.recarregar}>
            <RotateCcw size={16} aria-hidden="true" /> {TEXTOS.geral.tentarDeNovo}
          </button>
        </div>
      )}
      <PainelSequencia sequencia={sequencia} />
      <div className="jd-compartilhar">
        <div className="ddo-acoes">
          <button type="button" className="button button-primary" onClick={abrirCompartilhar}>
            <Share2 size={18} aria-hidden="true" /> {TEXTOS.fim.compartilhar}
          </button>
          <button type="button" className="button ddo-botao-secundario" onClick={() => void compartilhar(true)}>
            <Copy size={18} aria-hidden="true" /> {TEXTOS.fim.copiar}
          </button>
        </div>
        <p className="ddo-dica" role="status">{aviso}</p>
      </div>
      <ContagemProximo proximoEm={desafio.proximoEm} deslocamento={deslocamento} />
      <div className="ddo-acoes">
        <a className="button ddo-botao-secundario" href="/jogos/">
          {TEXTOS.geral.verJogos} <ArrowRight size={18} aria-hidden="true" />
        </a>
      </div>
      <div className="jd-creditos">
        {props.creditos}
        <AvisoPrivacidadeDiario />
      </div>
      {envio.fase === 'verificando' && <DialogoDeVerificacao envio={envio} />}
      {folha && (
        <FolhaCompartilhar
          gerar={folha.gerar}
          nomeArquivo={`${slug}-${numero}.png`}
          alt={folha.alt}
          texto={textoCompartilhado}
          tituloCompartilhamento={titulo}
          link={linkDoJogo(slug)}
          aoFechar={fecharFolha}
        />
      )}
    </section>
  );
}

type Envio = ReturnType<typeof useEnvioResultado>;

function DialogoDeVerificacao({ envio }: { envio: Envio }) {
  return (
    <Verificacao
      titulo={TEXTOS.verificacao.titulo}
      texto={TEXTOS.verificacao.texto}
      aoToken={envio.aoToken}
      aoFalhaDeRede={envio.aoFalhaDeRede}
      aoCancelar={envio.aoCancelar}
    />
  );
}

/** Estado do envio do resultado: enviando, enviado, pendente (com "Enviar agora") ou descartado. */
function BlocoDeEnvio({ envio, situacao, registrado = null }: { envio: Envio; situacao: 'pendente' | 'enviado' | 'descartado' | null; registrado?: boolean | null }) {
  if (envio.fase === 'enviando') return <Aviso>{TEXTOS.envio.enviando}</Aviso>;
  if (envio.fase === 'falhou' || (situacao === 'pendente' && envio.fase === 'ocioso' && envio.erro)) {
    return (
      <div className="jd-erro" role="alert">
        {envio.erro && <p>{envio.erro}</p>}
        <p>{TEXTOS.envio.pendente}</p>
        <button type="button" className="button ddo-botao-secundario" onClick={envio.tentar}>
          <RotateCcw size={16} aria-hidden="true" /> {TEXTOS.envio.enviarAgora}
        </button>
      </div>
    );
  }
  if (envio.erro) return <Aviso tom="alerta">{envio.erro}</Aviso>;
  if (situacao === 'enviado') return <Aviso>{registrado === false ? TEXTOS.envio.repetido : TEXTOS.envio.enviado}</Aviso>;
  return null;
}
