// Hooks do Primeiro Acorde.
import { useCallback, useEffect, useRef, useState } from 'react';
import { criarTocadorTrecho, type EstadoTrecho, type TocadorTrecho } from './audio/trecho.js';
import { CHAVES_LOCAIS } from './contrato.js';
import { gravarJson, lerJson } from '../disco-de-ouro/progresso.js';

/**
 * Leva o foco ao elemento quando a chave muda, mas só se `ativo`: na carga da página o foco fica no fluxo normal
 * (só uma troca de etapa ou de tela, depois de uma jogada, move o foco).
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

export type TrechoUsavel = {
  estado: EstadoTrecho;
  /** 'midia' ou 'rede' quando o estado é 'erro'; muda a cada erro novo. */
  erro: { codigo: string; n: number } | null;
  tocando: boolean;
  tocar: (segundos: number) => void;
  parar: () => void;
  desbloquear: () => void;
  /** Carrega de novo a URL atual (o `<audio>` em erro só volta com um novo load). */
  recarregar: () => void;
  /** 0 a 1 do trecho atual; a barra lê a cada quadro. */
  progresso: () => number;
};

/** Um tocador de trechos por tela de jogo (PLANO 4.6), com o estado que a interface precisa. */
export function useTrecho(url: string | null, inicio: number, volume: number): TrechoUsavel {
  const tocador = useRef<TocadorTrecho | null>(null);
  const [estado, setEstado] = useState<EstadoTrecho>('ocioso');
  const [erro, setErro] = useState<{ codigo: string; n: number } | null>(null);
  const fonte = useRef({ url, inicio });
  fonte.current = { url, inicio };
  const volumeAtual = useRef(volume);
  volumeAtual.current = volume;

  useEffect(() => {
    const t = criarTocadorTrecho();
    tocador.current = t;
    t.definirVolume(volumeAtual.current);
    const cancelar = t.aoEvento((e) => {
      setEstado(e.tipo);
      if (e.tipo === 'erro') setErro((antes) => ({ codigo: e.codigo ?? 'midia', n: (antes?.n ?? 0) + 1 }));
    });
    return () => {
      cancelar();
      t.destruir();
      tocador.current = null;
    };
  }, []);

  useEffect(() => {
    if (url) tocador.current?.carregar(url, inicio);
  }, [url, inicio]);

  useEffect(() => {
    tocador.current?.definirVolume(volume);
  }, [volume]);

  const tocar = useCallback((segundos: number) => {
    tocador.current?.tocar(segundos).catch(() => {});
  }, []);
  const recarregar = useCallback(() => {
    const { url: atual, inicio: ini } = fonte.current;
    if (atual) tocador.current?.carregar(atual, ini);
  }, []);
  const parar = useCallback(() => tocador.current?.parar(), []);
  const desbloquear = useCallback(() => tocador.current?.desbloquear(), []);
  const progresso = useCallback(() => tocador.current?.progresso() ?? 0, []);

  return { estado, erro, tocando: estado === 'tocando', tocar, parar, desbloquear, recarregar, progresso };
}

/** Volume (0 a 100) guardado no aparelho. */
export function useVolume(): [number, (v: number) => void] {
  const [volume, setVolume] = useState<number>(() => {
    const v = lerJson(CHAVES_LOCAIS.volume);
    return Number.isFinite(v) && v >= 0 && v <= 100 ? v : 80;
  });
  const mudar = useCallback((v: number) => {
    const limpo = Math.round(Math.min(100, Math.max(0, v)));
    setVolume(limpo);
    gravarJson(CHAVES_LOCAIS.volume, limpo);
  }, []);
  return [volume, mudar];
}

/** `true` só na primeira visita; já grava que a pessoa viu o "Como jogar". */
export function usePrimeiraVisita(): boolean {
  const [primeira] = useState(() => lerJson(CHAVES_LOCAIS.comoJogar) !== true);
  useEffect(() => {
    gravarJson(CHAVES_LOCAIS.comoJogar, true);
  }, []);
  return primeira;
}

/** Diferença entre o relógio do servidor e o do aparelho (PLANO 5, "Relógio"). */
export function deslocamentoDoRelogio(agoraServidor: string): number {
  const ms = Date.parse(agoraServidor);
  return Number.isFinite(ms) ? ms - Date.now() : 0;
}
