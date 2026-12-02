import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { montarFila, urlAudio } from './filaLeitura.js';

export { montarFila };

// Modo 'navegador': nomes que indicam vozes naturais/online (sobem no ranking)...
const NATURAIS = ['natural', 'online', 'neural', 'enhanced', 'premium', 'aprimorad'];
const BOAS = ['google', 'siri', 'luciana', 'francisca', 'thalita', 'antonio', 'antônio'];
// ...e vozes robóticas conhecidas (descem no ranking).
const ROBOTICAS = ['maria', 'daniel', 'helena', 'heloisa', 'desktop', 'espeak', 'compact', 'joana'];

export const VELOCIDADES = [0.75, 1, 1.25, 1.5, 1.75, 2];

export function suportaVoz() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

function suportaAudio() {
  return typeof window !== 'undefined' && typeof window.Audio === 'function';
}

function pontuar(voz) {
  const nome = voz.name.toLowerCase();
  const lang = voz.lang?.toLowerCase().replace('_', '-') || '';
  let pontos = 0;
  if (NATURAIS.some((p) => nome.includes(p))) pontos += 12;
  if (BOAS.some((p) => nome.includes(p))) pontos += 6;
  if (ROBOTICAS.some((p) => nome.includes(p))) pontos -= 15;
  if (voz.localService === false) pontos += 2;
  if (lang === 'pt-br') pontos += 3;
  return pontos;
}

export function useLeitorVoz(post) {
  const fila = useMemo(() => (post ? montarFila(post) : []), [post]);
  const slug = post?.slug || '';
  const neuralDisponivel = Boolean(slug) && suportaAudio();
  const suportado = neuralDisponivel || suportaVoz();

  const [estado, setEstado] = useState('parado'); // parado | falando | pausado
  const [indice, setIndice] = useState(0);
  const [velocidade, setVelocidade] = useState(1);
  const [vozes, setVozes] = useState([]);
  const [vozUri, setVozUri] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [caiuNoNavegador, setCaiuNoNavegador] = useState(false);

  const modo = neuralDisponivel && !caiuNoNavegador ? 'neural' : 'navegador';

  const idRef = useRef(0); // invalida callbacks de falas antigas
  const filaRef = useRef(fila);
  const slugRef = useRef(slug);
  const velRef = useRef(velocidade);
  const vozRef = useRef(null);
  const indiceRef = useRef(0);
  const estadoRef = useRef('parado');
  const modoRef = useRef(modo);
  const audioRef = useRef(null);
  const trocandoRef = useRef(false); // true entre trocar o src e o primeiro "playing"
  const aoFimRef = useRef(() => {});
  const aoFalharRef = useRef(() => {});
  const aoPausarForaRef = useRef(() => {});
  const acoesRef = useRef({});

  useEffect(() => { filaRef.current = fila; }, [fila]);
  useEffect(() => { slugRef.current = slug; }, [slug]);
  useEffect(() => { velRef.current = velocidade; }, [velocidade]);
  useEffect(() => { modoRef.current = modo; }, [modo]);
  useEffect(() => { estadoRef.current = estado; }, [estado]);

  // carrega vozes pt-BR (podem chegar depois, via voiceschanged); usadas no modo navegador
  useEffect(() => {
    if (!suportaVoz()) return undefined;
    const synth = window.speechSynthesis;
    const carregar = () => {
      const todas = synth.getVoices();
      const pt = todas.filter((v) => v.lang?.toLowerCase().startsWith('pt'));
      pt.sort((a, b) => pontuar(b) - pontuar(a));
      setVozes(pt);
      setVozUri((atual) => (atual && pt.some((v) => v.voiceURI === atual) ? atual : pt[0]?.voiceURI || ''));
    };
    carregar();
    synth.addEventListener('voiceschanged', carregar);
    return () => synth.removeEventListener('voiceschanged', carregar);
  }, []);

  useEffect(() => {
    vozRef.current = vozes.find((v) => v.voiceURI === vozUri) || null;
  }, [vozes, vozUri]);

  const concluir = useCallback(() => {
    setEstado('parado');
    estadoRef.current = 'parado';
    setIndice(0);
    indiceRef.current = 0;
    setCarregando(false);
  }, []);

  // ---------- Modo navegador (speechSynthesis) ----------

  const falarNavegador = useCallback((i) => {
    if (!suportaVoz()) { concluir(); return; }
    const synth = window.speechSynthesis;
    const itens = filaRef.current;
    idRef.current += 1;
    const meuId = idRef.current;
    synth.cancel();

    if (i >= itens.length) { concluir(); return; }

    indiceRef.current = i;
    setIndice(i);
    setEstado('falando');
    estadoRef.current = 'falando';
    setCarregando(false);

    const u = new SpeechSynthesisUtterance(itens[i].texto);
    u.lang = vozRef.current?.lang || 'pt-BR';
    if (vozRef.current) u.voice = vozRef.current;
    u.rate = velRef.current;
    u.onend = () => {
      if (idRef.current !== meuId) return;
      falarNavegador(i + 1);
    };
    u.onerror = (e) => {
      if (idRef.current !== meuId) return;
      if (e.error === 'interrupted' || e.error === 'canceled') return;
      setEstado('parado');
      estadoRef.current = 'parado';
    };
    // pequeno atraso: evita bug do Chrome em cancel() seguido de speak()
    setTimeout(() => {
      if (idRef.current === meuId) synth.speak(u);
    }, 30);
  }, [concluir]);

  // ---------- Modo neural (MP3 gerado pela API, tocado por um <audio>) ----------

  // Criado de forma preguiçosa dentro do clique (iOS exige gesto) e reaproveitado
  // para todos os trechos: depois do primeiro gesto o iOS deixa trocar o src e tocar.
  const obterAudio = useCallback(() => {
    if (audioRef.current) return audioRef.current;
    const audio = new window.Audio();
    audio.preload = 'auto';
    audio.preservesPitch = true;
    audio.addEventListener('ended', () => aoFimRef.current());
    audio.addEventListener('error', () => {
      if (!audio.getAttribute('src')) return; // erro de src vazio ao limpar
      aoFalharRef.current();
    });
    audio.addEventListener('waiting', () => setCarregando(true));
    audio.addEventListener('loadstart', () => setCarregando(true));
    audio.addEventListener('playing', () => {
      trocandoRef.current = false;
      setCarregando(false);
    });
    audio.addEventListener('pause', () => {
      // pausa vinda de fora (ligação, fone, sistema) enquanto lemos
      if (trocandoRef.current || audio.ended) return;
      aoPausarForaRef.current();
    });
    audioRef.current = audio;
    return audio;
  }, []);

  const limparAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    trocandoRef.current = true;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }, []);

  // Pré-carrega o próximo trecho: aquece o cache HTTP/CDN (resposta imutável).
  const precarregar = useCallback((i) => {
    const item = filaRef.current[i];
    if (!item || typeof fetch !== 'function') return;
    fetch(urlAudio(slugRef.current, i, item.texto), { priority: 'low' })
      .then((r) => r.arrayBuffer())
      .catch(() => {});
  }, []);

  const falarNeural = useCallback((i) => {
    const itens = filaRef.current;
    idRef.current += 1;
    const meuId = idRef.current;
    if (suportaVoz()) window.speechSynthesis.cancel();

    if (i >= itens.length) {
      limparAudio();
      concluir();
      return;
    }

    indiceRef.current = i;
    setIndice(i);
    setEstado('falando');
    estadoRef.current = 'falando';
    setCarregando(true);

    const audio = obterAudio();
    trocandoRef.current = true;
    audio.src = urlAudio(slugRef.current, i, itens[i].texto);
    // load() (troca de src) restaura a velocidade padrão: define as duas
    audio.defaultPlaybackRate = velRef.current;
    audio.playbackRate = velRef.current;
    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch((e) => {
        if (idRef.current !== meuId) return;
        if (e?.name === 'AbortError') return;
        if (e?.name === 'NotAllowedError') {
          // o sistema barrou a reprodução automática: fica pausado, o usuário retoma
          setEstado('pausado');
          estadoRef.current = 'pausado';
          setCarregando(false);
          return;
        }
        aoFalharRef.current();
      });
    }
    precarregar(i + 1);
  }, [concluir, limparAudio, obterAudio, precarregar]);

  // Cai para a voz do navegador a partir do mesmo trecho (servidor sem chave, limite,
  // erro de rede, dev do Vite sem /api...).
  const cairNoNavegador = useCallback(() => {
    if (modoRef.current !== 'neural') return;
    modoRef.current = 'navegador';
    setCaiuNoNavegador(true);
    limparAudio();
    setCarregando(false);
    if (estadoRef.current === 'parado') return;
    falarNavegador(indiceRef.current);
  }, [falarNavegador, limparAudio]);

  useEffect(() => {
    aoFimRef.current = () => falarNeural(indiceRef.current + 1);
    aoFalharRef.current = cairNoNavegador;
    aoPausarForaRef.current = () => {
      if (estadoRef.current === 'falando') {
        setEstado('pausado');
        estadoRef.current = 'pausado';
        setCarregando(false);
      }
    };
  }, [falarNeural, cairNoNavegador]);

  // ---------- Controles (mesma interface nos dois modos) ----------

  const falar = useCallback((i) => {
    if (modoRef.current === 'neural') falarNeural(i);
    else falarNavegador(i);
  }, [falarNeural, falarNavegador]);

  const tocar = useCallback(() => {
    if (!suportado) return;
    if (estado === 'pausado') {
      if (modoRef.current === 'neural' && audioRef.current?.getAttribute('src')) {
        setEstado('falando');
        estadoRef.current = 'falando';
        audioRef.current.play().catch(() => {
          setEstado('pausado');
          estadoRef.current = 'pausado';
        });
      } else if (modoRef.current === 'navegador') {
        window.speechSynthesis.resume();
        setEstado('falando');
        estadoRef.current = 'falando';
      } else {
        falar(indiceRef.current);
      }
      return;
    }
    falar(estado === 'parado' ? 0 : indiceRef.current);
  }, [suportado, estado, falar]);

  const pausar = useCallback(() => {
    if (!suportado) return;
    if (modoRef.current === 'neural') audioRef.current?.pause();
    else if (suportaVoz()) window.speechSynthesis.pause();
    setEstado('pausado');
    estadoRef.current = 'pausado';
    setCarregando(false);
  }, [suportado]);

  const parar = useCallback(() => {
    if (!suportado) return;
    idRef.current += 1;
    if (suportaVoz()) window.speechSynthesis.cancel();
    limparAudio();
    concluir();
  }, [suportado, limparAudio, concluir]);

  const ir = useCallback((i) => {
    const alvo = Math.max(0, Math.min(filaRef.current.length - 1, i));
    falar(alvo);
  }, [falar]);

  const alterarVelocidade = useCallback((v) => {
    setVelocidade(v);
    velRef.current = v;
    if (modoRef.current === 'neural') {
      if (audioRef.current) {
        audioRef.current.defaultPlaybackRate = v;
        audioRef.current.playbackRate = v;
      }
    } else if (estado === 'falando') {
      falarNavegador(indiceRef.current);
    }
  }, [estado, falarNavegador]);

  const alterarVoz = useCallback((uri) => {
    setVozUri(uri);
    vozRef.current = vozes.find((v) => v.voiceURI === uri) || null;
    if (modoRef.current === 'navegador' && estado === 'falando') falarNavegador(indiceRef.current);
  }, [estado, vozes, falarNavegador]);

  // ---------- Media Session: controles na tela de bloqueio e áudio com a tela apagada ----------

  useEffect(() => {
    acoesRef.current = {
      tocar,
      pausar,
      parar,
      anterior: () => ir(indiceRef.current - 1),
      proximo: () => ir(indiceRef.current + 1),
    };
  });

  useEffect(() => {
    if (modo !== 'neural' || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return undefined;
    const ms = navigator.mediaSession;
    const registrar = (acao, fn) => {
      try { ms.setActionHandler(acao, fn); } catch { /* ação não suportada */ }
    };
    registrar('play', () => acoesRef.current.tocar?.());
    registrar('pause', () => acoesRef.current.pausar?.());
    registrar('previoustrack', () => acoesRef.current.anterior?.());
    registrar('nexttrack', () => acoesRef.current.proximo?.());
    registrar('stop', () => acoesRef.current.parar?.());
    return () => {
      ['play', 'pause', 'previoustrack', 'nexttrack', 'stop'].forEach((a) => registrar(a, null));
      try { ms.playbackState = 'none'; ms.metadata = null; } catch { /* ignora */ }
    };
  }, [modo]);

  useEffect(() => {
    if (modo !== 'neural' || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      if (estado === 'parado') {
        ms.playbackState = 'none';
        return;
      }
      if (typeof window.MediaMetadata === 'function') {
        ms.metadata = new window.MediaMetadata({ title: post?.titulo || 'Caderno HDL', artist: 'Caderno HDL' });
      }
      ms.playbackState = estado === 'falando' ? 'playing' : 'paused';
    } catch { /* ignora */ }
  }, [modo, estado, post?.titulo]);

  // para e limpa ao desmontar / sair da página
  useEffect(() => {
    const sair = () => {
      if (suportaVoz()) window.speechSynthesis.cancel();
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
    };
    window.addEventListener('pagehide', sair);
    window.addEventListener('beforeunload', sair);
    return () => {
      window.removeEventListener('pagehide', sair);
      window.removeEventListener('beforeunload', sair);
      idRef.current += 1;
      sair();
      audioRef.current = null;
    };
  }, []);

  const itemAtual = estado === 'parado' ? null : fila[indice] || null;

  return {
    suportado,
    estado,
    indice,
    total: fila.length,
    itemAtual,
    velocidade,
    vozes,
    vozUri,
    carregando,
    modo,
    caiuNoNavegador,
    tocar,
    pausar,
    parar,
    anterior: () => ir(indiceRef.current - 1),
    proximo: () => ir(indiceRef.current + 1),
    alterarVelocidade,
    alterarVoz,
  };
}
