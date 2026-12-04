// Hooks compartilhados pelo Disco de Ouro.
import { useEffect, useRef, useState } from 'react';
import { type AudioSource } from './contrato.js';
import { criarAudioSource } from './audio/index.js';

/** Leva o foco ao título quando a tela muda (leitor de tela anuncia a tela nova). */
export function useFocoAoMudar<T extends HTMLElement>(chave: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [chave]);
  return ref;
}

export type EstadoAudio = {
  fonte: AudioSource;
  tocando: number | null;
  /** Faixa pedida que ainda não começou a tocar (o botão mostra o carregamento). */
  carregando: number | null;
  bloqueado: boolean;
  indisponiveis: ReadonlySet<number>;
};

/** Uma AudioSource por tela de jogo, com o estado que a interface precisa. */
export function useAudio(volume: number): EstadoAudio {
  const fonteRef = useRef<AudioSource | null>(null);
  if (!fonteRef.current) fonteRef.current = criarAudioSource('deezer');
  const fonte = fonteRef.current;
  const [tocando, setTocando] = useState<number | null>(null);
  const [carregando, setCarregando] = useState<number | null>(null);
  const [bloqueado, setBloqueado] = useState(false);
  const [indisponiveis, setIndisponiveis] = useState<ReadonlySet<number>>(() => new Set());

  useEffect(() => {
    const parar = fonte.aoEvento((e) => {
      const id = e.faixa?.deezerId ?? null;
      if (e.tipo === 'carregando') {
        setCarregando(id);
        return;
      }
      // Qualquer outro evento da faixa que carregava encerra o carregamento.
      if (e.tipo !== 'pronto') setCarregando((atual) => (atual === id || e.tipo === 'tocando' ? null : atual));
      if (e.tipo === 'tocando') {
        setTocando(id);
        setBloqueado(false);
        if (id !== null) {
          setIndisponiveis((s) => {
            if (!s.has(id)) return s;
            const novo = new Set(s);
            novo.delete(id);
            return novo;
          });
        }
      } else if (e.tipo === 'bloqueado') {
        setTocando(null);
        setBloqueado(true);
      } else if (e.tipo === 'erro') {
        setTocando(null);
        // Só "sem prévia" esconde o botão; falha de rede ou link vencido pode dar certo na próxima tentativa.
        if (id !== null && e.codigo === 'indisponivel') setIndisponiveis((s) => new Set(s).add(id));
      } else if (e.tipo === 'terminou' || e.tipo === 'pausado') {
        setTocando((atual) => (atual === id ? null : atual));
      }
    });
    return () => {
      parar();
      fonte.pausar();
    };
  }, [fonte]);

  useEffect(() => {
    fonte.definirVolume(volume);
  }, [fonte, volume]);

  useEffect(() => () => fonte.destruir(), [fonte]);

  return { fonte, tocando, carregando, bloqueado, indisponiveis };
}
