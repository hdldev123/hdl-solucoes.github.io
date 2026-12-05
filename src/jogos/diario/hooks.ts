// Hooks da casca dos jogos diários (docs/jogos/diario/PLANO.md, D-11, D-13, D-16, D-19, seção 5).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CHAVE_VERIFICADO, chaveLocal, type FimDePartida, type RegrasJogoDiario, type RespostaComunidade, type RespostaDesafioDiario } from './contrato.js';
import { ErroApiJogo, carregarDesafioDoDia, classificarErroEnvio, type ClienteDiario } from './api.js';
import { gravarPartida, lerPartida, partidaNova, type EnvioLocal } from './partida-local.js';
import { reproduzirPartida } from './refazer.js';
import { codigoNaComunidade, somarProprioResultado } from './comunidade.js';
import { TEXTOS } from './textos.js';
import { gravarJson, lerJson } from '../disco-de-ouro/progresso.js';

/**
 * Leva o foco ao elemento quando a chave muda, mas só se `ativo`: na carga da página o foco fica no fluxo normal
 * (só uma troca de tela, depois de uma jogada, move o foco).
 */
export function useFocoAoMudar<T extends HTMLElement>(chave: unknown, ativo: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (ativo) ref.current?.focus();
    // Só a mudança de chave move o foco; `ativo` é lido no momento dela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return ref;
}

/** `true` só na primeira visita à chave; já grava que a pessoa viu (o "Como jogar" abre sozinho só na primeira vez). */
export function usePrimeiraVisita(chave: string): boolean {
  const [primeira] = useState(() => lerJson(chave) !== true);
  useEffect(() => {
    gravarJson(chave, true);
  }, [chave]);
  return primeira;
}

// ---------- Desafio do dia ----------

export type CargaDesafio =
  | { estado: 'carregando' }
  | { estado: 'erro'; texto: string }
  | { estado: 'pronto'; resposta: RespostaDesafioDiario; deslocamento: number };

const MARGEM_VIRADA_MS = 500;
const MAX_TEMPORIZADOR_MS = 2 ** 31 - 1;
/** Espalha as recargas da virada do dia para os aparelhos não baterem juntos no servidor (CDN vazia à meia-noite). */
const ATRASO_MAXIMO_VIRADA_MS = 30_000;

/**
 * Carrega o desafio do dia pelo relógio do aparelho, corrige o dia pelo 409 (D-13) e recarrega na virada.
 * `deslocamento` (ms) = relógio do servidor − relógio do aparelho, conhecido só depois de uma correção.
 */
export function useDesafioDiario(cliente: ClienteDiario) {
  const [carga, setCarga] = useState<CargaDesafio>({ estado: 'carregando' });
  const [tentativa, setTentativa] = useState(0);
  const deslocamentoConhecido = useRef(0);
  const recarregar = useCallback(() => setTentativa((n) => n + 1), []);

  useEffect(() => {
    let vivo = true;
    setCarga({ estado: 'carregando' });
    carregarDesafioDoDia(cliente, { deslocamento: deslocamentoConhecido.current })
      .then(({ resposta, deslocamento }) => {
        if (!vivo) return;
        deslocamentoConhecido.current = deslocamento;
        setCarga({ estado: 'pronto', resposta, deslocamento });
      })
      .catch((e: unknown) => {
        if (!vivo) return;
        const limite = e instanceof ErroApiJogo && e.status === 429;
        setCarga({ estado: 'erro', texto: limite ? TEXTOS.erros.limite : TEXTOS.erros.desafio });
      });
    return () => {
      vivo = false;
    };
  }, [cliente, tentativa]);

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

  return { carga, recarregar };
}

// ---------- Partida no aparelho ----------

/** No sucesso, `estado` e `jogadas` já são os de depois da jogada (o contexto da casca só muda no próximo render). */
export type ResultadoDaJogada =
  | { ok: true; estado: object; jogadas: unknown[]; ultimaAcao: string; fim: FimDePartida | null }
  | { ok: false; codigo: string };

type PartidaEmCurso = {
  estado: object;
  jogadas: unknown[];
  fim: FimDePartida | null;
  envio: EnvioLocal | null;
  ultimaAcao: string;
};

/**
 * A partida do dia: aplica a jogada com as regras puras (as mesmas do servidor), grava no aparelho e retoma a de hoje
 * ao reabrir (as jogadas são refeitas; partida que não confere é descartada). `jogada` é o dado bruto (JSON) que
 * `regras.lerJogada` entende: é ele que vai ao servidor.
 */
export function usePartidaLocal(regras: RegrasJogoDiario, conteudo: unknown, { sigla, dia }: { sigla: string; dia: string }) {
  const [partida, setPartida] = useState<PartidaEmCurso>(() => {
    const salva = lerPartida(sigla, dia, regras.versao);
    const refeita = salva ? reproduzirPartida(regras, conteudo, salva.jogadas) : null;
    if (salva && refeita && (refeita.fim?.codigo ?? null) === (salva.fim?.codigo ?? null)) {
      return { estado: refeita.estado, jogadas: salva.jogadas, fim: refeita.fim, envio: refeita.fim ? salva.envio : null, ultimaAcao: '' };
    }
    return { estado: regras.estadoInicial(conteudo), jogadas: [], fim: null, envio: null, ultimaAcao: '' };
  });
  const atual = useRef(partida);

  const gravar = useCallback(
    (nova: PartidaEmCurso) => {
      atual.current = nova;
      setPartida(nova);
      gravarPartida(sigla, { ...partidaNova(dia, regras.versao), jogadas: nova.jogadas, fim: nova.fim, envio: nova.envio });
    },
    [sigla, dia, regras.versao],
  );

  const jogar = useCallback(
    (bruta: unknown): ResultadoDaJogada => {
      const p = atual.current;
      if (p.fim) return { ok: false, codigo: 'partida_encerrada' };
      if (p.jogadas.length >= regras.maxJogadas) return { ok: false, codigo: 'jogadas_demais' };
      try {
        const jogada = regras.lerJogada(bruta, conteudo);
        if (!jogada) return { ok: false, codigo: 'jogada_ilegivel' };
        const r = regras.aplicar(p.estado, jogada, conteudo);
        if (!r.ok) return { ok: false, codigo: r.codigo };
        const fim = r.fim ?? null;
        const jogadas = [...p.jogadas, bruta];
        gravar({ estado: r.estado, jogadas, fim, envio: fim ? { situacao: 'pendente' } : null, ultimaAcao: r.ultimaAcao });
        return { ok: true, estado: r.estado, jogadas, ultimaAcao: r.ultimaAcao, fim };
      } catch {
        return { ok: false, codigo: 'erro_nas_regras' };
      }
    },
    [regras, conteudo, gravar],
  );

  const registrarEnvio = useCallback((envio: EnvioLocal) => gravar({ ...atual.current, envio }), [gravar]);

  return { ...partida, jogar, registrarEnvio };
}

// ---------- Envio do resultado ----------

export type FaseDoEnvio = 'ocioso' | 'enviando' | 'verificando' | 'falhou';

type DadosDoEnvio = {
  cliente: ClienteDiario;
  dia: string;
  jogadas: unknown[];
  fim: FimDePartida | null;
  envio: EnvioLocal | null;
  aoMudarEnvio: (envio: EnvioLocal) => void;
};

/**
 * Envio único do resultado, quando a partida termina (ou na próxima abertura, se ficou pendente). Manda primeiro sem token: quem já tem o
 * cookie `hdl_jogos` (deste jogo ou de outro do site) não vê o Turnstile. Só o 403 `verificacao_necessaria` (que não gasta
 * comando) abre o Turnstile (D-19), e o envio é refeito com o token. Falha de rede ou do servidor deixa o resultado pendente no aparelho.
 */
export function useEnvioResultado(dados: DadosDoEnvio) {
  const [fase, setFase] = useState<FaseDoEnvio>('ocioso');
  const [erro, setErro] = useState<string | null>(null);
  const ultimo = useRef(dados);
  ultimo.current = dados;
  const emAndamento = useRef(false);

  const enviar = useCallback(async (turnstile?: string) => {
    const { cliente, dia, jogadas, fim, envio, aoMudarEnvio } = ultimo.current;
    if (emAndamento.current || !fim || envio?.situacao === 'enviado' || envio?.situacao === 'descartado') return;
    emAndamento.current = true;
    setFase('enviando');
    setErro(null);
    try {
      const r = await cliente.enviarResultado({ dia, jogadas, ...(turnstile ? { turnstile } : {}) });
      gravarJson(CHAVE_VERIFICADO, true);
      aoMudarEnvio({ situacao: 'enviado', enviadoEm: Date.parse(r.agora) || Date.now(), registrado: r.registrado });
      setFase('ocioso');
    } catch (e) {
      const tipo = classificarErroEnvio(e);
      if (tipo === 'verificacao_necessaria') {
        // O cookie da sessão venceu: a marca do aparelho não vale mais.
        gravarJson(CHAVE_VERIFICADO, null);
        setFase('verificando');
      } else if (tipo === 'verificacao_falhou') {
        gravarJson(CHAVE_VERIFICADO, null);
        setErro(TEXTOS.erros.verificacao);
        setFase('falhou');
      } else if (tipo === 'dia' || tipo === 'invalido') {
        aoMudarEnvio({ situacao: 'descartado' });
        setErro(tipo === 'dia' ? TEXTOS.erros.diaPassou : TEXTOS.erros.invalido);
        setFase('ocioso');
      } else {
        setErro(
          tipo === 'limite' ? TEXTOS.erros.limite : tipo === 'rede' ? TEXTOS.erros.rede : tipo === 'indisponivel' ? TEXTOS.erros.indisponivel : TEXTOS.erros.generico,
        );
        setFase('falhou');
      }
    } finally {
      emAndamento.current = false;
    }
  }, []);

  // Partida terminada e resultado ainda não aceito: tenta uma vez por abertura (e de novo só a pedido da pessoa).
  const terminou = dados.fim !== null;
  const situacao = dados.envio?.situacao ?? null;
  useEffect(() => {
    if (terminou && (situacao === null || situacao === 'pendente')) void enviar();
  }, [terminou, situacao, enviar]);

  return {
    fase,
    erro,
    tentar: useCallback(() => void enviar(), [enviar]),
    aoToken: useCallback(
      (token: string) => {
        setFase('ocioso');
        void enviar(token);
      },
      [enviar],
    ),
    aoFalhaDeRede: useCallback(() => {
      setErro(TEXTOS.erros.rede);
      setFase('falhou');
    }, []),
    aoCancelar: useCallback(() => {
      setErro(null);
      setFase('falhou');
    }, []),
  };
}

// ---------- Comunidade ----------

export type CargaComunidade = { estado: 'carregando' } | { estado: 'erro' } | { estado: 'pronto'; resposta: RespostaComunidade };

/**
 * Busca a distribuição (CDN, 300 s) quando `ativo` e soma o próprio resultado se a resposta for anterior ao envio (D-16).
 * `enviadoEm` (ms, relógio do servidor) só vale quando este aparelho acabou de ser contado; muda quando o envio termina.
 */
export function useComunidade(cliente: ClienteDiario, dia: string, ativo: boolean, meuFim: FimDePartida | null, enviadoEm: number | null) {
  const [carga, setCarga] = useState<CargaComunidade>({ estado: 'carregando' });
  const [bruta, setBruta] = useState<RespostaComunidade | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!ativo) return undefined;
    let vivo = true;
    setCarga({ estado: 'carregando' });
    cliente
      .comunidade(dia)
      .then((resposta) => {
        if (!vivo) return;
        setBruta(resposta);
        setCarga({ estado: 'pronto', resposta });
      })
      .catch(() => {
        if (vivo) setCarga({ estado: 'erro' });
      });
    return () => {
      vivo = false;
    };
  }, [cliente, dia, ativo, enviadoEm !== null, tentativa]); // eslint-disable-line react-hooks/exhaustive-deps

  const exibida = useMemo(
    () => (bruta && meuFim && enviadoEm !== null ? somarProprioResultado(bruta, codigoNaComunidade(bruta.comunidade, meuFim), enviadoEm) : bruta),
    [bruta, meuFim, enviadoEm],
  );
  const recarregar = useCallback(() => setTentativa((n) => n + 1), []);
  return { carga: carga.estado === 'pronto' && exibida ? ({ estado: 'pronto', resposta: exibida } as CargaComunidade) : carga, recarregar };
}

/** Chave do "Como jogar" visto, por jogo. */
export const chaveComoJogar = (sigla: string) => chaveLocal(sigla, 'como-jogar');
