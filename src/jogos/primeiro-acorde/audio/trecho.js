// @ts-check
// Tocador de trechos do Primeiro Acorde (PLANO, seção 4.6, PA-D11): um único <audio>, sem Web Audio API e sem fetch.
// O corte é medido pelo relógio da mídia (currentTime), não por um temporizador solto: se a rede engasgar, o trecho
// não encurta. A conferência roda a cada quadro, a cada timeupdate e num temporizador de segurança (aba em segundo plano).

/** Para um pouco antes do fim, para compensar a latência do pause(). */
export const ANTECIPACAO_S = 0.02;
/** Sem `playing` nesse tempo depois do tocar, o trecho vira erro de rede. */
export const LIMITE_CARREGAR_MS = 10000;
const FOLGA_SEGURANCA_MS = 50;
const TOLERANCIA_INICIO_S = 0.1;

/**
 * @typedef {'ocioso'|'carregando'|'pronto'|'tocando'|'bloqueado'|'erro'} EstadoTrecho
 * @typedef {{ tipo: EstadoTrecho, codigo?: 'midia'|'rede', segundos?: number }} EventoTrecho
 * @typedef {Object} TocadorTrecho
 * @property {(url: string, inicio: number) => void} carregar
 * @property {() => void} desbloquear
 * @property {(segundos: number) => Promise<void>} tocar
 * @property {() => void} parar
 * @property {() => number} progresso
 * @property {(volume: number) => void} definirVolume
 * @property {(ouvinte: (e: EventoTrecho) => void) => () => void} aoEvento
 * @property {() => void} destruir
 */

/**
 * @param {{
 *   criarAudio?: () => HTMLAudioElement,
 *   agendarQuadro?: (f: FrameRequestCallback) => number,
 *   cancelarQuadro?: (id: number) => void,
 *   agendar?: typeof setTimeout,
 *   cancelar?: typeof clearTimeout,
 * }} [deps]
 * @returns {TocadorTrecho}
 */
export function criarTocadorTrecho(deps = {}) {
  const criarAudio = deps.criarAudio ?? (() => new Audio());
  const agendarQuadro = deps.agendarQuadro ?? ((f) => globalThis.requestAnimationFrame(f));
  const cancelarQuadro = deps.cancelarQuadro ?? ((id) => globalThis.cancelAnimationFrame(id));
  const agendar = deps.agendar ?? setTimeout;
  const cancelar = deps.cancelar ?? clearTimeout;

  const audio = criarAudio();
  audio.preload = 'auto';

  /** @type {Set<(e: EventoTrecho) => void>} */
  const ouvintes = new Set();
  let inicio = 0;
  let temFonte = false;
  let prontoEmitido = false;
  let destravado = false;
  /** Cada tocar()/parar() abre uma nova geração; respostas de gerações antigas são ignoradas. */
  let geracao = 0;
  /** Trecho em curso (do tocar até o corte, o erro ou o parar). */
  let ativo = false;
  /** O `playing` do trecho em curso já chegou (a mídia está de fato rodando). */
  let rodando = false;
  let segundosAtual = 0;
  let fim = 0;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timerSeguranca = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timerCarga = null;
  /** @type {number | null} */
  let quadro = null;

  /** @param {EventoTrecho} e */
  const emitir = (e) => {
    for (const f of [...ouvintes]) f(e);
  };

  function limparTimers() {
    if (timerSeguranca !== null) cancelar(timerSeguranca);
    if (timerCarga !== null) cancelar(timerCarga);
    timerSeguranca = null;
    timerCarga = null;
    if (quadro !== null) cancelarQuadro(quadro);
    quadro = null;
  }

  function posicionarNoInicio() {
    try {
      audio.currentTime = inicio;
    } catch {
      // Sem metadados ainda: vale o #t= da fonte.
    }
  }

  /** Encerra o trecho em curso sem emitir nada. */
  function encerrar() {
    geracao++;
    ativo = false;
    rodando = false;
    limparTimers();
    audio.pause();
    posicionarNoInicio();
  }

  /** Fim normal do trecho: volta ao início e avisa que está pronto para repetir. */
  function terminar() {
    encerrar();
    emitir({ tipo: 'pronto' });
  }

  /** @param {'midia'|'rede'} codigo */
  function falhar(codigo) {
    encerrar();
    emitir({ tipo: 'erro', codigo });
  }

  /** Confere o relógio da mídia. Devolve true se o trecho acabou de ser cortado (ou já não está ativo). */
  function conferir() {
    if (!ativo || !rodando) return !ativo;
    if (audio.currentTime >= fim - ANTECIPACAO_S) {
      terminar();
      return true;
    }
    return false;
  }

  function armarQuadro() {
    quadro = agendarQuadro(() => {
      quadro = null;
      if (!ativo || conferir()) return;
      armarQuadro();
    });
  }

  function armarSeguranca() {
    if (timerSeguranca !== null) cancelar(timerSeguranca);
    const minha = geracao;
    const falta = Math.max(0, fim - audio.currentTime) * 1000;
    timerSeguranca = agendar(() => {
      timerSeguranca = null;
      if (minha !== geracao) return;
      // A mídia engasgou e ainda falta trecho: espera mais.
      if (!conferir()) armarSeguranca();
    }, falta + FOLGA_SEGURANCA_MS);
  }

  audio.addEventListener('canplay', () => {
    if (ativo || prontoEmitido || !temFonte) return;
    prontoEmitido = true;
    emitir({ tipo: 'pronto' });
  });
  audio.addEventListener('error', () => {
    if (!temFonte) return;
    if (ativo) falhar('midia');
    else emitir({ tipo: 'erro', codigo: 'midia' });
  });
  audio.addEventListener('playing', () => {
    if (!ativo || rodando) return;
    rodando = true;
    // O navegador pode ter ignorado o #t=: posiciona no início antes de medir o corte.
    if (audio.currentTime < inicio - TOLERANCIA_INICIO_S) posicionarNoInicio();
    if (timerCarga !== null) cancelar(timerCarga);
    timerCarga = null;
    emitir({ tipo: 'tocando', segundos: segundosAtual });
    if (conferir()) return;
    armarSeguranca();
    armarQuadro();
  });
  audio.addEventListener('timeupdate', () => {
    conferir();
  });
  audio.addEventListener('ended', () => {
    if (ativo) terminar();
  });

  return {
    carregar(url, novoInicio) {
      if (ativo) encerrar();
      inicio = Math.max(0, novoInicio);
      temFonte = true;
      prontoEmitido = false;
      // Pré-carregar não é "carregando": o botão só mostra o carregamento depois do toque (tocar()).
      emitir({ tipo: 'ocioso' });
      // O #t= posiciona o Safari antes dos metadados.
      audio.src = `${url.split('#')[0]}#t=${inicio}`;
      audio.load?.();
    },

    desbloquear() {
      // Só destrava uma vez e nunca troca o src: usa o que já está carregado, mudo, no mesmo toque.
      if (destravado || ativo || !temFonte) return;
      destravado = true;
      try {
        audio.muted = true;
        const p = audio.play();
        const volta = () => {
          // Se um tocar() começou no meio, o som real não pode ser cortado nem ficar mudo.
          if (ativo) return;
          audio.pause();
          audio.muted = false;
          posicionarNoInicio();
        };
        if (p && typeof p.then === 'function') {
          p.then(volta, () => {
            destravado = false;
            if (!ativo) audio.muted = false;
          });
        }
      } catch {
        destravado = false;
        audio.muted = false;
      }
    },

    async tocar(segundos) {
      if (ativo) encerrar();
      const minha = ++geracao;
      ativo = true;
      rodando = false;
      segundosAtual = Math.max(0, segundos);
      fim = inicio + segundosAtual;
      audio.muted = false;
      if (audio.readyState >= 1) posicionarNoInicio();
      timerCarga = agendar(() => {
        timerCarga = null;
        if (minha === geracao && ativo && !rodando) falhar('rede');
      }, LIMITE_CARREGAR_MS);
      // play() é chamado de forma síncrona, dentro do gesto da pessoa (iOS).
      /** @type {Promise<void>} */
      let tentativa;
      try {
        tentativa = Promise.resolve(audio.play());
      } catch (erro) {
        tentativa = Promise.reject(erro);
      }
      // Pedido feito e o som ainda não chegou: a interface mostra o carregamento.
      if (minha === geracao && ativo && !rodando) emitir({ tipo: 'carregando' });
      try {
        await tentativa;
      } catch (erro) {
        if (minha !== geracao) return;
        if (erro instanceof Error && erro.name === 'NotAllowedError') {
          encerrar();
          emitir({ tipo: 'bloqueado' });
        } else {
          falhar('midia');
        }
      }
    },

    parar() {
      const tinha = ativo;
      encerrar();
      if (tinha && temFonte) emitir({ tipo: 'pronto' });
    },

    progresso() {
      if (!ativo || !rodando || segundosAtual <= 0) return 0;
      return Math.min(1, Math.max(0, (audio.currentTime - inicio) / segundosAtual));
    },

    definirVolume(volume) {
      audio.volume = Math.min(100, Math.max(0, volume)) / 100;
    },

    aoEvento(ouvinte) {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },

    destruir() {
      encerrar();
      temFonte = false;
      ouvintes.clear();
      audio.removeAttribute('src');
      audio.load?.();
    },
  };
}
