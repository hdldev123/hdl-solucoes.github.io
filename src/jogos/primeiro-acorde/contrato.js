// @ts-check
// Contrato do Primeiro Acorde (docs/jogos/primeiro-acorde/PLANO.md, seção 4).
// Usado pelas telas (src/jogos/primeiro-acorde/), pela API (api/_lib/jogos/primeiro-acorde/) e pelo script da fila
// (scripts/jogos/primeiro-acorde/). Este arquivo vai para o navegador: nunca importe aqui a fila nem nada de api/.
// Mudança aqui é mudança de contrato: só o arquiteto altera, e registra no PLANO.

export const JOGO = 'primeiro-acorde';

// ---- Mecânica (PA-D3) ----
/** Duração do trecho em cada etapa, em segundos (etapas 0 a 3). */
export const ETAPAS = Object.freeze([1, 2, 4, 8]);
export const ULTIMA_ETAPA = ETAPAS.length - 1;
export const OPCOES_POR_DIA = 4;
/** Ids das opções na API, na ordem em que o servidor as entrega. */
export const IDS_OPCOES = Object.freeze(['1', '2', '3', '4']);
/** Resultado da partida: segundos do trecho em que a pessoa acertou, ou 'x' (não acertou). */
export const RESULTADOS = Object.freeze(['1', '2', '4', '8', 'x']);
/** Marca de cada etapa jogada: acertou, errou ou pulou. */
export const MARCAS = Object.freeze({ acertou: 'a', errou: 'e', pulou: 'p' });
export const ACOES = Object.freeze(['palpite', 'pular']);

// ---- Áudio (PA-D5, PA-D11, PA-D12) ----
export const DURACAO_PREVIA = 30;
/** Último segundo em que o trecho pode começar: o trecho de 8 s precisa caber na prévia. */
export const INICIO_MAXIMO = DURACAO_PREVIA - ETAPAS[ULTIMA_ETAPA];
/** Link de prévia aceito (servidor de áudio do Deezer). */
export const RE_LINK_PREVIA = /^https:\/\/[a-z0-9-]+\.dzcdn\.net\/[^\s"'<>]+$/;

// ---- Fila (PA-D9, PA-D20) ----
export const VERSAO_FILA = 1;
export const DIAS_FILA_LANCAMENTO = 30;
export const ANO_MINIMO = 2010;
export const DISTANCIA_MAXIMA_ANOS = 3;

// ---- Dia do desafio (PA-D2): Brasília, UTC-3 fixo, sem horário de verão ----
export const FUSO_BRASILIA_MIN = -180;
const MINUTO_MS = 60 * 1000;
const DIA_MS = 24 * 60 * MINUTO_MS;
export const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;

// ---- Rotas, API e aparelho ----
export const ROTAS = Object.freeze({ hub: '/jogos/', jogo: '/jogos/primeiro-acorde/' });
export const URL_API = '/api/jogos';
export const ROTAS_API = Object.freeze({ desafio: 'desafio', palpite: 'palpite' });
export const CHAVES_LOCAIS = Object.freeze({
  historico: 'hdl-jogos:pa:historico',
  semente: 'hdl-jogos:pa:semente',
  volume: 'hdl-jogos:pa:volume',
  comoJogar: 'hdl-jogos:pa:como-jogar-visto',
});

/** Códigos de erro da API (seção 4.2). */
export const CODIGOS_ERRO = Object.freeze([
  'jogo_invalido', 'parametro_invalido', 'corpo_invalido', 'sem_desafio', 'dia_encerrado', 'etapa_desatualizada',
  'partida_encerrada', 'opcao_invalida', 'verificacao_necessaria', 'verificacao_falhou', 'limite', 'indisponivel',
]);

/**
 * @typedef {'1'|'2'|'3'|'4'} IdOpcao
 * @typedef {'1'|'2'|'4'|'8'|'x'} Resultado
 * @typedef {'a'|'e'|'p'} Marca
 * @typedef {'palpite'|'pular'} Acao
 * @typedef {'acertou'|'errou'|'pulou'|'desistiu'} UltimaAcao
 *
 * API: nada aqui identifica a música antes do fim (PA-D6).
 * @typedef {{ id: IdOpcao, titulo: string, artista: string }} OpcaoPublica
 * @typedef {{ url: string, inicio: number, expiraEm: string }} AudioDoDia
 * @typedef {{ etapa: number, historico: Marca[], eliminadas: IdOpcao[], resultado: Resultado | null }} PartidaPublica
 * @typedef {{ opcaoCorreta: IdOpcao, titulo: string, artista: string, ano: number, capa: string | null, linkDeezer: string }} Revelacao
 * @typedef {{ pessoas: number, percentual: number }} FatiaComunidade
 * @typedef {{ total: number, resultados: Record<Resultado, FatiaComunidade> }} Comunidade
 * @typedef {{
 *   status: 'jogando' | 'fim', dia: string, numero: number, partida: PartidaPublica,
 *   revelacao: Revelacao | null, comunidade: Comunidade | null
 * }} EstadoPartida
 * @typedef {EstadoPartida & {
 *   agora: string, proximoEm: string, verificado: boolean, opcoes: OpcaoPublica[], audio: AudioDoDia | null
 * }} DesafioAtivo
 * @typedef {{
 *   status: 'sem_desafio', motivo: 'antes_do_inicio' | 'fila_encerrada' | 'indisponivel',
 *   dia: string, agora: string, proximoEm: string, comecaEm: string | null
 * }} SemDesafio
 * @typedef {DesafioAtivo | SemDesafio} RespostaDesafio
 * @typedef {{ dia: string, etapa: number, acao: Acao, opcao?: IdOpcao, turnstile?: string }} CorpoPalpite
 * @typedef {EstadoPartida & { ultimaAcao: UltimaAcao }} RespostaPalpite
 * @typedef {{ erro: string, codigo?: string, dia?: string, estado?: EstadoPartida }} RespostaErro
 *
 * Fila: só no servidor e no script, nunca no navegador.
 * @typedef {{ titulo: string, artista: string }} OpcaoFila
 * @typedef {{ titulo: string, artista: string, ano: number, deezerId: number, capa: string | null, inicio: number }} RespostaFila
 * @typedef {{ dia: number, opcoes: OpcaoFila[], correta: number, resposta: RespostaFila }} DiaFila
 * @typedef {{ versao: 1, jogo: 'primeiro-acorde', geradoEm: string, rascunho: boolean, dias: DiaFila[] }} Fila
 * @typedef {{ iv: string, tag: string, dados: string }} Cifra   base64
 * @typedef {{ versao: 1, formato: 'cifrado', inicio: string | null, geradoEm: string, totalDias: number, cifra: Cifra }} ModuloFilaCifrado
 * @typedef {{ versao: 1, formato: 'aberto', inicio: string | null, fila: Fila }} ModuloFilaAberto
 * @typedef {ModuloFilaCifrado | ModuloFilaAberto} ModuloFila
 */

/** @param {unknown} dia @returns {dia is string} */
export function diaValido(dia) {
  if (typeof dia !== 'string' || !RE_DIA.test(dia)) return false;
  const t = Date.parse(`${dia}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === dia;
}

/** Dia do desafio (AAAA-MM-DD) no horário de Brasília. @param {number} agoraMs */
export function diaDeBrasilia(agoraMs) {
  return new Date(agoraMs + FUSO_BRASILIA_MIN * MINUTO_MS).toISOString().slice(0, 10);
}

/** @param {string} dia @param {number} n */
export function somarDias(dia, n) {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);
}

/** Dias de `de` até `ate` (negativo se `ate` vem antes). @param {string} de @param {string} ate */
export function diasEntre(de, ate) {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / DIA_MS);
}

/** Instante (ms) da próxima meia-noite de Brasília. @param {number} agoraMs */
export function proximaVirada(agoraMs) {
  return Date.parse(`${somarDias(diaDeBrasilia(agoraMs), 1)}T00:00:00Z`) - FUSO_BRASILIA_MIN * MINUTO_MS;
}

/** Número do desafio: 1 no dia de início. @param {string} inicio @param {string} dia */
export function numeroDoDesafio(inicio, dia) {
  return diasEntre(inicio, dia) + 1;
}

/** Duração do trecho (s) de uma etapa. @param {number} etapa */
export function segundosDaEtapa(etapa) {
  return ETAPAS[Math.min(Math.max(0, etapa), ULTIMA_ETAPA)];
}
