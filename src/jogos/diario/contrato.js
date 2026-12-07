// @ts-check
// Contrato comum dos jogos diários (docs/jogos/diario/PLANO.md, seção 4.2).
// Usado pelas telas e regras (src/jogos/<slug>/), pela API (api/_lib/jogos/) e pelos scripts das filas.
// Vai para o navegador: nunca importe aqui nada de api/, fila, semente ou chave.
// Mudança aqui é mudança de contrato: só o arquiteto altera, e registra no PLANO.
import { ORIGEM } from '../compartilhar/textos.js';

/** Vagas dos jogos diários (D-03, D-05): slug → sigla, na ordem das ondas. */
export const JOGOS_DIARIOS = Object.freeze({
  panelinhas: 'pn',
  emojionario: 'em',
  'quanto-custava': 'qc',
  'rumo-certo': 'rc',
  coroas: 'cr',
  'tarja-preta': 'tp',
  colmeia: 'cm',
  termometro: 'tm',
});
export const SLUGS_DIARIOS = Object.freeze(Object.keys(JOGOS_DIARIOS));

/** Grupos do hub, na ordem em que aparecem (D-22). */
export const GRUPOS = Object.freeze([
  Object.freeze({ id: 'musica', titulo: 'Música' }),
  Object.freeze({ id: 'palavras', titulo: 'Palavras' }),
  Object.freeze({ id: 'brasil', titulo: 'Brasil e cultura' }),
  Object.freeze({ id: 'logica', titulo: 'Lógica' }),
]);

/** Endereço de produção (D-30): o mesmo das imagens de compartilhamento dos jogos (src/jogos/compartilhar/textos.js). */
export const URL_SITE = ORIGEM;
export const URL_API = '/api/jogos';
export const ROTAS_API = Object.freeze({ desafio: 'desafio', resultado: 'resultado', comunidade: 'comunidade' });
/** Validade da marca "esta sessão já mandou o resultado deste dia", em segundos (D-15). */
export const VALIDADE_MARCA_S = 2 * 24 * 60 * 60;
/** Cache da comunidade na CDN, em segundos (D-16). */
export const CACHE_COMUNIDADE_S = 300;
/** Corpo máximo do POST resultado, em bytes (D-14). */
export const MAX_CORPO_RESULTADO = 16 * 1024;
/** Meta de comandos do Redis por partida (D-18). */
export const META_COMANDOS_POR_PARTIDA = 4;

export const MOTIVOS_SEM_DESAFIO = Object.freeze(['antes_do_inicio', 'fila_encerrada', 'indisponivel', 'pausado']);
/** Códigos de erro da API comum (seção 4.6). */
export const CODIGOS_ERRO = Object.freeze([
  'jogo_invalido', 'parametro_invalido', 'corpo_invalido', 'sem_desafio', 'dia_diferente', 'resultado_invalido',
  'verificacao_necessaria', 'verificacao_falhou', 'limite', 'indisponivel',
]);

/** @param {string} slug */
export const rotaDoJogo = (slug) => `/jogos/${slug}/`;
/** Link do jogo para compartilhar (D-30). @param {string} slug */
export const linkDoJogo = (slug) => `${URL_SITE}${rotaDoJogo(slug)}`;
/** Chave do aparelho (localStorage). @param {string} sigla @param {string} nome */
export const chaveLocal = (sigla, nome) => `hdl-jogos:${sigla}:${nome}`;
/** Marca comum: este aparelho já passou pelo Turnstile (D-19). */
export const CHAVE_VERIFICADO = 'hdl-jogos:verificado';

/**
 * @typedef {'musica'|'palavras'|'brasil'|'logica'} Grupo
 * @typedef {{ slug: string, titulo: string, resumo: string, grupo: Grupo, icone: string, pronto: boolean, inicio?: string | null }} MetaJogoDiario
 * `inicio` (AAAA-MM-DD, opcional): estreia própria do jogo (D-08); o PR de release do jogo grava a data, igual ao módulo
 *
 * Regras puras de um jogo (D-11, D-14): as mesmas no aparelho e no servidor.
 * @typedef {{ codigo: string, valor?: number }} FimDePartida
 * @typedef {{ ok: true, estado: object, fim: FimDePartida | null, ultimaAcao: string }
 *   | { ok: false, codigo: string }} ResultadoAplicar
 * @typedef {{
 *   versao: number,
 *   maxJogadas: number,
 *   estadoInicial: (conteudo: any) => object,
 *   lerJogada: (bruta: unknown, conteudo: any) => object | null,
 *   aplicar: (estado: object, jogada: object, conteudo: any) => ResultadoAplicar,
 * }} RegrasJogoDiario
 *
 * @typedef {'exemplo'|'gerado'} ConteudoEnsaio
 * @typedef {'ok'|'sem_chave'|'invalida'|'ausente'|'nao_se_aplica'} SituacaoFilaReal
 * @typedef {{ conteudo: ConteudoEnsaio, filaReal: SituacaoFilaReal, dias: number | null }} Ensaio
 *
 * @typedef {{ tipo: 'categorias', total: number, codigos: string[], pessoas: number[] }} ComunidadeCategorias
 * @typedef {{ tipo: 'faixas', total: number, limites: number[], melhorMenor: boolean, pessoas: number[] }} ComunidadeFaixas
 *   pessoas[i] = faixa i; a faixa i vai até limites[i] (a última é aberta), então pessoas.length = limites.length + 1
 * @typedef {ComunidadeCategorias | ComunidadeFaixas} Comunidade
 *
 * @typedef {{ status: 'ativo', jogo: string, dia: string, numero: number, proximoEm: string,
 *   ensaio: Ensaio | null, conteudo: Record<string, unknown> }} DesafioDoDia
 * @typedef {{ status: 'sem_desafio', jogo: string, motivo: 'antes_do_inicio' | 'fila_encerrada' | 'indisponivel' | 'pausado',
 *   dia: string, proximoEm: string, comecaEm: string | null, ensaio: Ensaio | null }} SemDesafioDiario
 * @typedef {DesafioDoDia | SemDesafioDiario} RespostaDesafioDiario
 * @typedef {{ dia: string, jogadas: unknown[], turnstile?: string }} CorpoResultado
 * @typedef {{ registrado: boolean, codigo: string, valor: number | null, agora: string }} RespostaResultado
 * @typedef {{ jogo: string, dia: string, atualizadoEm: string, comunidade: Comunidade }} RespostaComunidade
 * @typedef {{ erro: string, codigo?: string, dia?: string, agora?: string }} RespostaErroDiario
 */
