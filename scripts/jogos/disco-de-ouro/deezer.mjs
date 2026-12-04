// Cliente da API pública do Deezer para o pipeline do catálogo (sem chave, sem login).
// Só lê metadados: id da faixa, álbum, capa e se há prévia. Nunca baixa áudio.
import { RE_CAPA, slugificar, URL_API_DEEZER } from '../../../src/jogos/disco-de-ouro/contrato.js';

const INTERVALO_MS = 130; // no máximo ~8 chamadas por segundo
const TENTATIVAS = 4;
const MAX_CANDIDATOS = 8;

// Palavras de álbum que costumam indicar coletânea, ao vivo ou reedição (comparadas em slug).
const RE_ALBUM_SUSPEITO = new RegExp(
  `(?:^|-)(?:${[
    'ao-vivo', 'live', 'coletanea', 'colecao', 'greatest-hits', 'the-best', 'best-of', 'o-melhor', 'melhores',
    'as-melhores', 'seculo', 'acervo', 'trilha', 'soundtrack', 'som-livre', 'nova-bis', 'para-sempre', 'raridades',
    'sucessos', 'remaster', 'remastered', 'remasterizado', 'acustico', 'unplugged', 'essential', 'essencial',
    'grandes', 'antologia', 'anthology', 'mtv', 'hits', 'deluxe', 'edicao-especial', 'serie', 'bis', 'focus',
    'perfil', 'gold', 'millennium', 'raizes', 'meus-momentos', 'perolas', 'selecao', 'maxximum', 'talento',
    'novelas', 'trilha-sonora', 'som-livre-apresenta', 'definitivo', 'collection', 'retrospectiva', 'box',
    'remix', 'remixes', 'remixed', 'remixado', 'mix', 'club-mix', 'projeto-paralelo',
  ].join('|')})(?:-|$)`,
);
// Sufixos de título que não mudam a música: "(Remasterizado)", " - Ao Vivo", "[2004 Remaster]".
const RE_SUFIXO_TITULO = /\s*(?:[([][^)\]]*[)\]]|\s-\s.*)$/;

/** @param {string} titulo */
export function tituloBase(titulo) {
  let t = String(titulo);
  for (let i = 0; i < 3; i++) {
    const s = t.replace(RE_SUFIXO_TITULO, '');
    if (s === t || s.trim() === '') break;
    t = s;
  }
  return slugificar(t);
}

// Remix nunca é a gravação original; perde até para a gravação ao vivo (que no sertanejo recente costuma ser a original).
const RE_REMIX = /(?:^|-)(?:remix|remixes|remixed|remixado|mix|club-mix)(?:-|$)/;

/** @param {{ title?: string, album?: { title?: string } }} faixa */
export function faixaRemix(faixa) {
  return RE_REMIX.test(slugificar(faixa?.title || '')) || RE_REMIX.test(slugificar(faixa?.album?.title || ''));
}

/** @param {string} album */
export function albumSuspeito(album) {
  return RE_ALBUM_SUSPEITO.test(slugificar(album));
}

/** Sufixo do título da faixa que indica ao vivo, remaster etc.: "Detalhes (Ao Vivo)", "Sina - Remastered". */
export function faixaSuspeita(titulo) {
  const base = String(titulo);
  const sufixos = base.match(/[([][^)\]]*[)\]]|\s-\s.*$/g) || [];
  return sufixos.some((s) => RE_ALBUM_SUSPEITO.test(slugificar(s)));
}

/**
 * Pontua um candidato da busca contra a linha do CSV.
 * @param {{ titulo: string, artista: string }} linha
 * @param {any} faixa resultado do Deezer (search ou track)
 */
export function pontuar(linha, faixa) {
  const tl = tituloBase(linha.titulo);
  const tf = tituloBase(faixa.title || '');
  const al = slugificar(linha.artista);
  const af = slugificar(faixa.artist?.name || '');
  const compacto = (s) => s.replace(/-/g, '');
  const titulo = tf === tl || (tf && compacto(tf) === compacto(tl)) ? 100
    : tf && tl && (tf.includes(tl) || tl.includes(tf) || compacto(tf).includes(compacto(tl))) ? 60 : 0;
  const artista = af === al ? 50 : af && al && (af.includes(al) || al.includes(af)) ? 30 : 0;
  const previa = temPrevia(faixa) ? 20 : 0;
  const suspeito = albumSuspeito(faixa.album?.title || '') || faixaSuspeita(faixa.title || '') ? -25 : 0;
  return { total: titulo + artista + previa + suspeito, titulo, artista, previa: previa > 0, suspeito: suspeito < 0 };
}

/**
 * Letra explícita segundo o Deezer: explicit_lyrics, ou explicit_content_lyrics 1 (explícita) ou 4 (em parte).
 * A versão editada (3) e a sem aviso (0, 2, 6) passam. Decisão do dev em 2026-12-03: versão limpa ou nada.
 * @param {any} faixa
 */
export function faixaExplicita(faixa) {
  return faixa?.explicit_lyrics === true || [1, 4].includes(Number(faixa?.explicit_content_lyrics));
}

/** @param {any} faixa */
export function temPrevia(faixa) {
  return typeof faixa?.preview === 'string' && faixa.preview.startsWith('https://') && faixa.readable !== false;
}

/** @param {any} album */
export function capaDoAlbum(album) {
  const url = album?.cover_medium;
  return typeof url === 'string' && RE_CAPA.test(url) ? url : null;
}

/** @param {string | undefined} data "1970-05-01" */
function anoDaData(data) {
  const m = /^(\d{4})-\d{2}-\d{2}$/.exec(String(data || ''));
  return m && m[1] !== '0000' ? Number(m[1]) : null;
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {{ fetchFn?: typeof fetch, intervaloMs?: number, esperarFn?: (ms: number) => Promise<void> }} [opcoes]
 */
export function criarClienteDeezer({ fetchFn = fetch, intervaloMs = INTERVALO_MS, esperarFn = esperar } = {}) {
  let ultima = 0;
  let chamadas = 0;

  /** @param {string} caminho @returns {Promise<any>} */
  async function get(caminho) {
    for (let tentativa = 1; ; tentativa++) {
      const agora = Date.now();
      const falta = ultima + intervaloMs - agora;
      if (falta > 0) await esperarFn(falta);
      ultima = Date.now();
      chamadas++;
      let corpo;
      try {
        const resposta = await fetchFn(`${URL_API_DEEZER}${caminho}`);
        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
        corpo = await resposta.json();
      } catch (erro) {
        if (tentativa >= TENTATIVAS) throw new Error(`Deezer ${caminho}: ${erro.message}`);
        await esperarFn(500 * tentativa);
        continue;
      }
      // Código 4 = cota excedida: espera e tenta de novo.
      if (corpo?.error?.code === 4 && tentativa < TENTATIVAS) {
        await esperarFn(2000 * tentativa);
        continue;
      }
      return corpo;
    }
  }

  /** @param {number} id */
  async function faixa(id) {
    const corpo = await get(`/track/${id}`);
    return corpo?.error ? null : corpo;
  }

  /** @param {number} id */
  async function album(id) {
    const corpo = await get(`/album/${id}`);
    return corpo?.error ? null : corpo;
  }

  /** @param {{ titulo: string, artista: string }} linha */
  async function buscar(linha) {
    const q = `artist:"${linha.artista.replace(/"/g, '')}" track:"${linha.titulo.replace(/"/g, '')}"`;
    let corpo = await get(`/search?q=${encodeURIComponent(q)}&limit=25`);
    if (!corpo?.data?.length) {
      corpo = await get(`/search?q=${encodeURIComponent(`${linha.titulo} ${linha.artista}`)}&limit=25`);
    }
    return Array.isArray(corpo?.data) ? corpo.data : [];
  }

  /**
   * Resolve uma linha do CSV: faixa fixada (deezerId) ou a melhor da busca.
   * Entre as versões que batem título e artista, prefere a de álbum com ano mais próximo do ano do catálogo.
   * @param {{ ano: number, titulo: string, artista: string, deezerId: number | null }} linha
   */
  async function resolver(linha) {
    /** @type {string[]} */
    const avisos = [];
    let escolhida = null;
    let outras = 0;

    if (linha.deezerId) {
      escolhida = await faixa(linha.deezerId);
      if (!escolhida) return { situacao: 'nao_encontrada', avisos: [`deezer_id ${linha.deezerId} não existe no Deezer`] };
      const p = pontuar(linha, escolhida);
      if (!p.titulo) avisos.push(`título no Deezer: "${escolhida.title}"`);
      if (!p.artista) avisos.push(`artista no Deezer: "${escolhida.artist?.name}"`);
    } else {
      const candidatos = (await buscar(linha))
        .map((f) => ({ f, p: pontuar(linha, f) }))
        .filter(({ p }) => p.titulo > 0 && p.artista > 0)
        // A versão limpa entra no corte antes das explícitas, mesmo com pontuação igual (D28).
        .sort((a, b) => Number(faixaExplicita(a.f)) - Number(faixaExplicita(b.f)) || b.p.total - a.p.total)
        .slice(0, MAX_CANDIDATOS);
      if (!candidatos.length) return { situacao: 'nao_encontrada', avisos: ['nenhuma faixa com esse título e artista'] };
      outras = candidatos.length - 1;
      // Ano do álbum de cada candidato, para achar a gravação original.
      let melhor = null;
      for (const c of candidatos) {
        const alb = await album(c.f.album.id);
        const anoAlbum = anoDaData(alb?.release_date);
        const distancia = anoAlbum === null ? 99 : Math.abs(anoAlbum - linha.ano) + (anoAlbum < linha.ano ? 0.5 : 0);
        // Letra explícita perde sempre (vale a versão limpa, se houver); depois, coletânea, trilha, ao vivo ou
        // remaster perde para a gravação de estúdio; depois vale o ano mais próximo.
        const suspeita = c.p.suspeito || alb?.record_type === 'compile' || albumSuspeito(alb?.title || '');
        const nivel = faixaRemix(c.f) ? 2 : suspeita ? 1 : 0;
        const chave = [faixaExplicita(c.f) ? 1 : 0, nivel, distancia, c.p.previa ? 0 : 1, -c.p.total];
        if (!melhor || compararChaves(chave, melhor.chave) < 0) melhor = { c, alb, anoAlbum, chave };
      }
      escolhida = { ...melhor.c.f, album: { ...melhor.c.f.album, ...(melhor.alb || {}) } };
      if (melhor.c.p.titulo < 100) avisos.push(`título no Deezer: "${escolhida.title}"`);
      if (melhor.c.p.artista < 50) avisos.push(`artista no Deezer: "${escolhida.artist?.name}"`);
    }

    const alb = escolhida.album?.release_date ? escolhida.album : await album(escolhida.album?.id);
    const anoAlbum = anoDaData(alb?.release_date);
    const tituloAlbum = alb?.title || escolhida.album?.title || '';
    if (albumSuspeito(tituloAlbum) || alb?.record_type === 'compile') avisos.push(`álbum "${tituloAlbum}" parece coletânea, ao vivo ou reedição`);
    if (faixaSuspeita(escolhida.title || '')) avisos.push(`a faixa "${escolhida.title}" parece ao vivo, remix ou remaster`);
    if (anoAlbum !== null && anoAlbum > linha.ano) avisos.push(`álbum de ${anoAlbum}, depois de ${linha.ano}: pode ser reedição`);
    if (anoAlbum !== null && anoAlbum < linha.ano) avisos.push(`álbum de ${anoAlbum}, antes de ${linha.ano}: confira o ano`);
    if (outras > 0 && !linha.deezerId) avisos.push(`${outras} outra(s) versão(ões) no Deezer`);
    const explicita = faixaExplicita(escolhida);
    // Faixa explícita não toca nem no rascunho: sem versão limpa no Deezer, a música tem de ser trocada.
    const previa = temPrevia(escolhida) && !explicita;
    if (explicita) avisos.push(linha.deezerId ? 'a faixa fixada tem letra explícita: use a versão limpa' : 'letra explícita e sem versão limpa no Deezer: troque a música');
    else if (!previa) avisos.push('sem prévia no Deezer');

    return {
      situacao: explicita ? 'explicita' : previa ? 'ok' : 'sem_previa',
      deezerId: Number(escolhida.id),
      tituloDeezer: String(escolhida.title || ''),
      artistaDeezer: String(escolhida.artist?.name || ''),
      album: tituloAlbum,
      anoAlbum,
      capa: capaDoAlbum(alb) || capaDoAlbum(escolhida.album),
      previa,
      avisos,
    };
  }

  return { get, faixa, album, buscar, resolver, get chamadas() { return chamadas; } };
}

/** @param {number[]} a @param {number[]} b */
function compararChaves(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}
