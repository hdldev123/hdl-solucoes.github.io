// @ts-check
// AudioSource "deezer" (C4): toca trechos das prévias de 30 s direto do servidor do Deezer, com <audio>.
// Nada é baixado para o site nem guardado; o link da prévia expira, então é buscado na hora e renovado uma vez se falhar.
//
// Troca de música sem travar:
// - um só <audio> toca (no iOS, só o elemento destravado no toque pode tocar);
// - ao preparar um ano, cada prévia é pré-carregada num <audio> mudo que nunca toca, o que aquece o cache do
//   navegador: quando o player recebe o mesmo link, começa quase na hora;
// - "carregando" sai no mesmo instante do clique, para a tela mostrar a troca antes do som chegar.
import { buscarPrevia as buscarPreviaPadrao } from './previa.js';

const VALIDADE_LINK_MS = 10 * 60 * 1000;
// Sem resposta do play() nesse tempo (rede travada), a faixa vira erro de rede e a revelação segue.
const LIMITE_CARREGAR_MS = 10 * 1000;
// WAV silencioso de 44 bytes: tocado no toque da pessoa, destrava o <audio> no iOS para os próximos play().
const SILENCIO = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

function economizaDados() {
  try {
    // @ts-ignore: navigator.connection não está em todos os navegadores.
    return Boolean(globalThis.navigator?.connection?.saveData);
  } catch {
    return false;
  }
}

/**
 * @typedef {import('../contrato.js').Faixa} Faixa
 * @typedef {import('../contrato.js').EventoAudio} EventoAudio
 * @param {{
 *   buscarPrevia?: (id: number) => Promise<{ preview: string, readable: boolean } | null>,
 *   criarAudio?: () => HTMLAudioElement,
 *   agora?: () => number,
 *   preCarregar?: boolean,
 * }} [opcoes]
 * @returns {import('../contrato.js').AudioSource}
 */
export function criarAudioDeezer({
  buscarPrevia = buscarPreviaPadrao,
  criarAudio = () => new Audio(),
  agora = () => Date.now(),
  preCarregar = !economizaDados(),
} = {}) {
  const audio = criarAudio();
  audio.preload = 'auto';
  /** Só guarda o que o Deezer respondeu de fato (url ou "sem prévia"); falha de rede não entra. @type {Map<number, { url: string | null, em: number }>} */
  const links = new Map();
  /** @type {Map<number, Promise<{ url: string | null, falhou: boolean }>>} */
  const buscando = new Map();
  /** Pré-carga do ano aberto: deezerId → <audio> mudo. @type {Map<number, HTMLAudioElement>} */
  const preCarga = new Map();
  /** @type {Set<(e: EventoAudio) => void>} */
  const ouvintes = new Set();
  let geracao = 0;
  // Cada preparar() tem a sua geração: links que chegam depois de outro preparar() ou do destruir() não pré-carregam.
  let geracaoPreparo = 0;
  let destravado = false;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timer = null;
  /** @type {Faixa | null} */
  let atual = null;
  /** Faixa carregando agora (para um segundo clique não recomeçar o carregamento). @type {number | null} */
  let carregando = null;

  /** @param {EventoAudio} e */
  const emitir = (e) => {
    for (const f of [...ouvintes]) f(e);
  };
  const limparTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  /**
   * @param {Faixa} faixa @param {boolean} renovar
   * @returns {Promise<{ url: string | null, falhou: boolean }>}
   */
  async function obterLink(faixa, renovar) {
    const id = faixa.deezerId;
    const guardado = links.get(id);
    if (!renovar && guardado && agora() - guardado.em < VALIDADE_LINK_MS) return { url: guardado.url, falhou: false };
    // O play e a pré-carga do mesmo id dividem a mesma busca (a 1ª carta do ano pede as duas juntas).
    const emAndamento = buscando.get(id);
    if (!renovar && emAndamento) return emAndamento;
    const busca = (async () => {
      let r = null;
      try {
        r = await buscarPrevia(id);
      } catch {
        r = null;
      }
      if (!r) return { url: null, falhou: true };
      const url = r.readable !== false && r.preview ? r.preview : null;
      links.set(id, { url, em: agora() });
      return { url, falhou: false };
    })();
    buscando.set(id, busca);
    try {
      return await busca;
    } finally {
      if (buscando.get(id) === busca) buscando.delete(id);
    }
  }

  /** @param {number} deezerId @param {string} url */
  function preCarregarLink(deezerId, url) {
    if (!preCarregar || preCarga.has(deezerId)) return;
    try {
      const a = criarAudio();
      a.muted = true;
      a.preload = 'auto';
      a.src = url;
      preCarga.set(deezerId, a);
    } catch {
      // Pré-carga é só otimização.
    }
  }

  /** Libera a pré-carga, menos as faixas em `manter` (as que continuam na tela). @param {Set<number>} [manter] */
  function liberarPreCarga(manter = new Set()) {
    for (const [id, a] of [...preCarga]) {
      if (manter.has(id)) continue;
      try {
        a.removeAttribute('src');
        a.load?.();
      } catch {
        // nada
      }
      preCarga.delete(id);
    }
  }

  /** Para o que estiver tocando e avisa a tela (o botão da faixa anterior volta a "ouvir"). */
  function pararAtual() {
    limparTimer();
    audio.pause();
    if (atual) emitir({ tipo: 'pausado', faixa: atual });
    atual = null;
  }

  /** @param {Faixa} faixa @param {number} segundos @param {number} tentativa */
  async function tocarTrecho(faixa, segundos, tentativa) {
    const minha = ++geracao;
    pararAtual();
    carregando = faixa.deezerId;
    if (tentativa === 0) emitir({ tipo: 'carregando', faixa });
    const { url, falhou } = await obterLink(faixa, tentativa > 0);
    if (minha !== geracao) return;
    if (!url) {
      if (falhou && tentativa === 0) return tocarTrecho(faixa, segundos, 1);
      carregando = null;
      emitir({ tipo: 'erro', faixa, codigo: falhou ? 'rede' : 'indisponivel' });
      return;
    }
    // #t= indica o início ao navegador antes dos metadados (o Safari ignora currentTime cedo demais).
    audio.src = faixa.inicio > 0 ? `${url}#t=${faixa.inicio}` : url;
    try {
      audio.currentTime = faixa.inicio;
    } catch {
      // Sem metadados ainda: vale o #t=.
    }
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let espera;
    try {
      await Promise.race([
        audio.play(),
        new Promise((_, rejeitar) => {
          espera = setTimeout(() => {
            const e = new Error('tempo esgotado');
            e.name = 'TempoEsgotado';
            rejeitar(e);
          }, LIMITE_CARREGAR_MS);
        }),
      ]);
    } catch (erro) {
      if (minha !== geracao) return;
      if (erro instanceof Error && erro.name === 'TempoEsgotado') {
        audio.pause();
        carregando = null;
        emitir({ tipo: 'erro', faixa, codigo: 'rede' });
        return;
      }
      if (erro instanceof Error && erro.name === 'NotAllowedError') {
        carregando = null;
        emitir({ tipo: 'bloqueado', faixa });
        return;
      }
      // Link vencido ou falha de mídia: busca um link novo uma vez.
      if (tentativa === 0) return tocarTrecho(faixa, segundos, 1);
      carregando = null;
      emitir({ tipo: 'erro', faixa, codigo: 'expirada' });
      return;
    } finally {
      clearTimeout(espera);
    }
    if (minha !== geracao) return;
    carregando = null;
    atual = faixa;
    emitir({ tipo: 'tocando', faixa });
    timer = setTimeout(() => {
      if (minha !== geracao) return;
      audio.pause();
      atual = null;
      emitir({ tipo: 'terminou', faixa });
    }, Math.max(0, segundos) * 1000);
  }

  return {
    tipo: 'deezer',
    desbloquear() {
      if (destravado) return;
      destravado = true;
      try {
        audio.src = SILENCIO;
        const p = audio.play();
        if (p && typeof p.then === 'function') p.then(() => audio.pause(), () => { destravado = false; });
      } catch {
        destravado = false;
      }
    },
    async preparar(faixas) {
      // Tela nova (ano ou confronto): sai a pré-carga das faixas que não estão nela; as que continuam ficam.
      const minha = ++geracaoPreparo;
      const validas = faixas.filter(Boolean);
      liberarPreCarga(new Set(validas.map((f) => f.deezerId)));
      await Promise.allSettled(
        validas.map(async (f) => {
          const { url } = await obterLink(f, false);
          // Link que chegou depois de outro preparar() ou do destruir(): não pré-carrega.
          if (!url || minha !== geracaoPreparo) return;
          // A faixa que já está tocando ou carregando no player não é baixada de novo em paralelo.
          if (f.deezerId === carregando || f.deezerId === atual?.deezerId) return;
          preCarregarLink(f.deezerId, url);
        }),
      );
    },
    tocar(faixa, opcoes = {}) {
      // Segundo clique na faixa que ainda está carregando: não recomeça (é o que "travava").
      if (carregando === faixa.deezerId && atual === null) return Promise.resolve();
      return tocarTrecho(faixa, opcoes.segundos ?? faixa.duracao, 0);
    },
    pausar() {
      geracao++;
      const faixaCarregando = carregando;
      carregando = null;
      pararAtual();
      if (faixaCarregando !== null && !atual) emitir({ tipo: 'pausado', faixa: { fonte: 'deezer', deezerId: faixaCarregando, inicio: 0, duracao: 0 } });
    },
    definirVolume(volume) {
      audio.volume = Math.min(100, Math.max(0, volume)) / 100;
    },
    aoEvento(ouvinte) {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },
    disponivel(faixa) {
      if (!faixa) return false;
      const guardado = links.get(faixa.deezerId);
      return !guardado || guardado.url !== null;
    },
    destruir() {
      geracao++;
      geracaoPreparo++;
      carregando = null;
      limparTimer();
      audio.pause();
      audio.removeAttribute('src');
      liberarPreCarga();
      ouvintes.clear();
    },
  };
}
