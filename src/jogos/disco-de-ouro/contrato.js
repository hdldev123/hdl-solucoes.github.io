// @ts-check
// Contratos do Disco de Ouro (docs/jogos/PLANO.md §5, C1 a C7).
// Arquivo compartilhado pelas telas, pela API (api/_lib/jogos) e pelo pipeline do catálogo.
// Mudança aqui é mudança de contrato: só o arquiteto altera, e registra no ADR-001.

export const JOGO = 'disco-de-ouro';
export const EDICAO = 'todos-os-generos';
export const VERSAO_CATALOGO = 1;
export const ANO_INICIAL = 1970;
export const ANO_FINAL = 2026;
export const OPCOES_POR_ANO = 10;
/** @type {readonly number[]} */
export const ANOS = Object.freeze(
  Array.from({ length: ANO_FINAL - ANO_INICIAL + 1 }, (_, i) => ANO_INICIAL + i),
);

/** Gêneros aceitos no catálogo (chave → rótulo na tela). */
export const GENEROS = Object.freeze({
  mpb: 'MPB',
  samba: 'Samba',
  'bossa-nova': 'Bossa nova',
  rock: 'Rock',
  pop: 'Pop',
  soul: 'Soul',
  sertanejo: 'Sertanejo',
  forro: 'Forró',
  axe: 'Axé',
  pagode: 'Pagode',
  funk: 'Funk',
  rap: 'Rap',
  trap: 'Trap',
  gospel: 'Gospel',
  brega: 'Brega',
  reggae: 'Reggae',
  eletronica: 'Eletrônica',
  outros: 'Outros',
});

// Áudio (C4): prévias de 30 s do Deezer, tocadas direto da fonte, sem baixar nem guardar.
export const DURACAO_PREVIA = 30;
export const INICIO_PADRAO = 0;
export const DURACAO_PADRAO = 20;
export const DURACAO_MIN = 5;
export const SEGUNDOS_REVELACAO = 5;
export const URL_API_DEEZER = 'https://api.deezer.com';
/** Capas só do servidor de imagens do Deezer (libera CORS, então entram na imagem 9:16). */
export const RE_CAPA = /^https:\/\/(?:cdn-images|e-cdns-images)\.dzcdn\.net\/images\/cover\/[0-9a-f]{32}\/\d{2,4}x\d{2,4}-[0-9a-z-]+\.(?:jpg|png)$/;

// Rotas, arquivos e API (C2, C7)
export const ROTAS = Object.freeze({
  hub: '/jogos/',
  jogo: '/jogos/disco-de-ouro/',
  mataMata: '/jogos/disco-de-ouro/mata-mata/',
});
export const URL_CATALOGO = '/jogos/disco-de-ouro/catalogo.v1.json';
export const URL_API = '/api/jogos';

// Chaves do localStorage (C6)
export const CHAVES_LOCAIS = Object.freeze({
  progresso: 'hdl-jogos:ddo:progresso',
  semente: 'hdl-jogos:ddo:semente',
  mataMata: 'hdl-jogos:ddo:mata-mata',
  mmEnviados: 'hdl-jogos:ddo:mm-enviados',
  volume: 'hdl-jogos:ddo:volume',
  modoRapido: 'hdl-jogos:ddo:modo-rapido',
});

// Mata-mata (C5)
export const MIN_PARTICIPANTES = 2;

/** Códigos de erro da API (C2). */
export const CODIGOS_ERRO = Object.freeze([
  'jogo_invalido',
  'ano_invalido',
  'opcao_invalida',
  'sem_voto',
  'verificacao_necessaria',
  'verificacao_falhou',
  'id_invalido',
  'campeao_sem_voto',
  'catalogo_indisponivel',
  'parametro_invalido',
  'participantes_invalido',
  'limite',
  'indisponivel',
]);

/**
 * @typedef {{ fonte: 'deezer', deezerId: number, inicio: number, duracao: number }} Faixa
 * @typedef {{ id: string, titulo: string, artista: string, genero: string, audio: Faixa | null, capa: string | null }} Musica
 * @typedef {{
 *   versao: number, jogo: string, edicao: string, geradoEm: string, rascunho?: boolean,
 *   anos: Record<string, Musica[]>
 * }} Catalogo
 *
 * @typedef {{ id: string, votos: number, percentual: number }} ResultadoOpcao
 * @typedef {{ escolhas: Record<string, string>, anoParaContinuar: number | null, verificado: boolean }} RespostaSessao
 * @typedef {{ ano: number, total: number, opcoes: ResultadoOpcao[] }} RespostaVoto
 * @typedef {{ ano: number, total: number, top: ResultadoOpcao[], resto: ResultadoOpcao[] }} RankingAno
 * @typedef {{ atualizadoEm: string, anos: RankingAno[] }} RespostaRankings
 * @typedef {{ id: string, vitorias: number, percentual: number }} ItemCampeas
 * @typedef {{ atualizadoEm: string, total: number, itens: ItemCampeas[] }} RespostaCampeas
 * @typedef {{ erro: string, codigo?: string }} RespostaErro
 *
 * @typedef {{ key: string, id: string, ano: number }} Participante
 * @typedef {{ versao: 1, id: string, jogo: string, order: Participante[], choices: string[] }} EstadoMataMata
 *
 * @typedef {'pronto'|'carregando'|'tocando'|'pausado'|'terminou'|'bloqueado'|'erro'} TipoEvento
 * @typedef {{ tipo: TipoEvento, faixa?: Faixa, codigo?: 'indisponivel'|'rede'|'expirada' }} EventoAudio
 * @typedef {Object} AudioSource
 * @property {'deezer'|'nenhum'} tipo
 * @property {() => void} desbloquear  chamar de forma síncrona no toque da pessoa (libera o áudio no iOS)
 * @property {(faixas: Faixa[]) => Promise<void>} preparar  busca os links de prévia (que expiram) e pré-carrega o áudio (sem economia de dados)
 * @property {(faixa: Faixa, opcoes?: { segundos?: number }) => Promise<void>} tocar  trecho de inicio a inicio+segundos
 * @property {() => void} pausar
 * @property {(volume: number) => void} definirVolume  0 a 100
 * @property {(ouvinte: (e: EventoAudio) => void) => () => void} aoEvento  devolve a função de cancelar
 * @property {(faixa: Faixa | null) => boolean} disponivel
 * @property {() => void} destruir
 */

export const RE_ID_MUSICA = /^song-(19[7-9][0-9]|20[0-2][0-9])-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_TEXTO = 120;
const MAX_SLUG = 60;

/** @param {unknown} ano */
export function anoValido(ano) {
  return Number.isInteger(ano) && /** @type {number} */ (ano) >= ANO_INICIAL && /** @type {number} */ (ano) <= ANO_FINAL;
}

/** @param {unknown} id @returns {number | null} */
export function anoDoId(id) {
  if (typeof id !== 'string') return null;
  const m = RE_ID_MUSICA.exec(id);
  if (!m) return null;
  const ano = Number(m[1]);
  return anoValido(ano) ? ano : null;
}

/** "Águas de Março!" → "aguas-de-marco". @param {string} texto */
export function slugificar(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG)
    .replace(/-+$/g, '');
}

/**
 * id = song-<ano>-<slug do título>; com `artista`, acrescenta o slug do artista (para colisões).
 * @param {number} ano @param {string} titulo @param {string} [artista]
 */
export function idDaMusica(ano, titulo, artista) {
  const base = `song-${ano}-${slugificar(titulo) || 'sem-titulo'}`;
  return artista ? `${base}-${slugificar(artista) || 'artista'}` : base;
}

/** Chave para detectar a mesma música duas vezes. @param {string} titulo @param {string} artista */
export function chaveTituloArtista(titulo, artista) {
  return `${slugificar(titulo)}|${slugificar(artista)}`;
}

/** @param {unknown} v */
function textoValido(v) {
  return typeof v === 'string' && v.trim() === v && v.length >= 1 && v.length <= MAX_TEXTO;
}

/** @param {unknown} audio @returns {string | null} motivo do erro ou null */
function erroDoAudio(audio) {
  if (audio === null) return null;
  if (!audio || typeof audio !== 'object') return 'audio deve ser objeto ou null';
  const a = /** @type {Record<string, unknown>} */ (audio);
  if (a.fonte !== 'deezer') return 'audio.fonte deve ser "deezer"';
  if (!Number.isSafeInteger(a.deezerId) || /** @type {number} */ (a.deezerId) <= 0) return 'audio.deezerId deve ser inteiro positivo';
  const inicio = /** @type {number} */ (a.inicio);
  const duracao = /** @type {number} */ (a.duracao);
  if (!Number.isInteger(inicio) || inicio < 0 || inicio > DURACAO_PREVIA - DURACAO_MIN) {
    return `audio.inicio deve ser inteiro entre 0 e ${DURACAO_PREVIA - DURACAO_MIN}`;
  }
  if (!Number.isInteger(duracao) || duracao < DURACAO_MIN || inicio + duracao > DURACAO_PREVIA) {
    return `audio.duracao deve ser inteiro, no mínimo ${DURACAO_MIN}, e inicio + duracao até ${DURACAO_PREVIA}`;
  }
  return null;
}

/** Link da faixa completa no Deezer (crédito exigido pelas diretrizes). @param {number} deezerId */
export function linkDeezer(deezerId) {
  return `https://www.deezer.com/track/${deezerId}`;
}

/**
 * Valida um catálogo (C1).
 * modo 'final': todos os anos (ANOS), 10 músicas cada, sem rascunho.
 * modo 'parcial': qualquer subconjunto de anos, ainda com 10 músicas por ano presente.
 * @param {unknown} catalogo
 * @param {{ modo?: 'final' | 'parcial' }} [opcoes]
 * @returns {{ ok: boolean, erros: string[] }}
 */
export function validarCatalogo(catalogo, { modo = 'final' } = {}) {
  /** @type {string[]} */
  const erros = [];
  if (!catalogo || typeof catalogo !== 'object' || Array.isArray(catalogo)) {
    return { ok: false, erros: ['o catálogo deve ser um objeto'] };
  }
  const c = /** @type {Record<string, unknown>} */ (catalogo);
  if (c.versao !== VERSAO_CATALOGO) erros.push(`versao deve ser ${VERSAO_CATALOGO}`);
  if (c.jogo !== JOGO) erros.push(`jogo deve ser "${JOGO}"`);
  if (c.edicao !== EDICAO) erros.push(`edicao deve ser "${EDICAO}"`);
  if (typeof c.geradoEm !== 'string' || Number.isNaN(Date.parse(c.geradoEm))) erros.push('geradoEm deve ser data ISO');
  if ('rascunho' in c && typeof c.rascunho !== 'boolean') erros.push('rascunho deve ser booleano');
  if (modo === 'final' && c.rascunho === true) erros.push('catálogo final não pode ser rascunho');
  if (!c.anos || typeof c.anos !== 'object' || Array.isArray(c.anos)) {
    erros.push('anos deve ser um objeto { "1970": [...] }');
    return { ok: false, erros };
  }
  const anos = /** @type {Record<string, unknown>} */ (c.anos);
  const chaves = Object.keys(anos);
  if (chaves.length === 0) erros.push('anos está vazio');
  if (modo === 'final') {
    const faltando = ANOS.filter((a) => !(String(a) in anos));
    if (faltando.length) erros.push(`faltam anos: ${faltando.join(', ')}`);
  }
  const ids = new Set();
  const pares = new Map();
  for (const chave of chaves) {
    const ano = Number(chave);
    if (!/^\d{4}$/.test(chave) || !anoValido(ano)) {
      erros.push(`ano "${chave}" fora de ${ANO_INICIAL}–${ANO_FINAL}`);
      continue;
    }
    const lista = anos[chave];
    if (!Array.isArray(lista)) {
      erros.push(`${chave}: deve ser uma lista`);
      continue;
    }
    if (lista.length !== OPCOES_POR_ANO) erros.push(`${chave}: tem ${lista.length} músicas, precisa de ${OPCOES_POR_ANO}`);
    lista.forEach((item, i) => {
      const onde = `${chave}[${i}]`;
      if (!item || typeof item !== 'object') {
        erros.push(`${onde}: deve ser objeto`);
        return;
      }
      const m = /** @type {Record<string, unknown>} */ (item);
      if (typeof m.id !== 'string' || !RE_ID_MUSICA.test(m.id)) erros.push(`${onde}: id inválido (${String(m.id)})`);
      else if (anoDoId(m.id) !== ano) erros.push(`${onde}: o ano do id (${m.id}) não é ${chave}`);
      else if (ids.has(m.id)) erros.push(`${onde}: id repetido (${m.id})`);
      else ids.add(m.id);
      if (!textoValido(m.titulo)) erros.push(`${onde}: titulo deve ter 1–${MAX_TEXTO} caracteres sem espaço nas pontas`);
      if (!textoValido(m.artista)) erros.push(`${onde}: artista deve ter 1–${MAX_TEXTO} caracteres sem espaço nas pontas`);
      if (typeof m.genero !== 'string' || !Object.prototype.hasOwnProperty.call(GENEROS, m.genero)) erros.push(`${onde}: genero inválido (${String(m.genero)})`);
      const erroAudio = erroDoAudio(m.audio);
      if (erroAudio) erros.push(`${onde}: ${erroAudio}`);
      if (m.capa !== null && (typeof m.capa !== 'string' || !RE_CAPA.test(m.capa))) {
        erros.push(`${onde}: capa deve ser null ou URL de capa do Deezer`);
      }
      if (textoValido(m.titulo) && textoValido(m.artista)) {
        const par = chaveTituloArtista(/** @type {string} */ (m.titulo), /** @type {string} */ (m.artista));
        if (pares.has(par)) erros.push(`${onde}: mesma música de ${pares.get(par)}`);
        else pares.set(par, onde);
      }
    });
  }
  return { ok: erros.length === 0, erros };
}

/** Anos presentes no catálogo, em ordem. @param {Catalogo} catalogo */
export function anosDoCatalogo(catalogo) {
  return Object.keys(catalogo.anos).map(Number).filter(anoValido).sort((a, b) => a - b);
}

/**
 * Índice id → { musica, ano }.
 * @param {Catalogo} catalogo
 * @returns {Map<string, { musica: Musica, ano: number }>}
 */
export function indexarCatalogo(catalogo) {
  const mapa = new Map();
  for (const ano of anosDoCatalogo(catalogo)) {
    for (const musica of catalogo.anos[String(ano)]) mapa.set(musica.id, { musica, ano });
  }
  return mapa;
}

/**
 * Percentuais com 1 casa decimal (0 quando não há votos).
 * @param {number} votos @param {number} total
 */
export function percentual(votos, total) {
  return total > 0 ? Math.round((votos / total) * 1000) / 10 : 0;
}
