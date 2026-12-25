// @ts-check
// Conteúdo do dia dos jogos diários no servidor (docs/jogos/diario/PLANO.md, seções 4.3 e 4.8).
// Fila real: decifrada e validada uma vez por instância (falha guardada por 1 minuto). Jogo gerado: semente do dia.
// Ensaio: fila de exemplo pública ou semente de ensaio, com a situação da fila real, sem o conteúdo dela.
// Nada daqui vai para o navegador, e nenhum log traz conteúdo.
import { ESTREIA_DIARIOS } from '../../../../src/jogos/diario/estreia.js';
import { diaValido, numeroDoDesafio } from '../../../../src/jogos/diario/dia.js';
import { aadDaFila, chaveDasFilas, sementeDoDia } from './chaves.js';
import { chaveValida, decifrar } from './cifra.js';
import { ambienteDoServidor, modoDoDia, numeroNoModo } from './estreia.js';
import { validarEnvelopeFila, validarModuloFila } from './modulo-fila.js';
import { reportarErro } from '../../monitoramento.js';

const RELER_FALHA_MS = 60 * 1000;

/**
 * @typedef {import('../../../../src/jogos/diario/contrato.js').SituacaoFilaReal} SituacaoFilaReal
 * @typedef {import('../../../../src/jogos/diario/contrato.js').Ensaio} Ensaio
 * @typedef {{ situacao: SituacaoFilaReal, dias: number | null, fila: any, inicio: string | null, em: number }} EstadoFila
 * Parte da definição do jogo (DefinicaoJogoDiario) de que este módulo precisa.
 * @typedef {{ slug: string, conteudo:
 *   { tipo: 'fila', gerada: unknown, exemplo: unknown, validarFila: (f: unknown, o: { modo: 'final' | 'parcial' }) => { ok: boolean, erros: string[] } }
 *   | { tipo: 'gerado', inicio?: string | null, versoes: { desde: string | null, gerar: (semente: Buffer, info: { dia: string, numero: number }) => any }[] } }} DefinicaoConteudo
 * @typedef {{ status: 'ativo', modo: 'real' | 'ensaio', numero: number, desafio: any, ensaio: Ensaio | null }
 *   | { status: 'sem_desafio', modo: import('./estreia.js').ModoDoDia, motivo: 'antes_do_inicio' | 'fila_encerrada' | 'indisponivel' | 'pausado',
 *       comecaEm: string | null, ensaio: Ensaio | null }} ConteudoDoDia
 */

/** @type {Map<string, EstadoFila>} */
const cacheFilas = new Map();
/** @type {Map<string, { fila: any } | null>} */
const cacheExemplos = new Map();

/** @param {string} slug @param {string} motivo */
const log = (slug, motivo) => {
  console.error(`[jogos-diarios] ${slug}: fila indisponível: ${motivo}`);
  reportarErro(`Fila indisponível: ${motivo}`, { origem: `jogos:${slug}` });
};

/** Só para os testes. */
export function _limparCacheConteudo() {
  cacheFilas.clear();
  cacheExemplos.clear();
}

/**
 * Lê e valida a fila real. `situacao` diz o que houve, sem conteúdo.
 * @param {DefinicaoConteudo & { conteudo: { tipo: 'fila' } }} def
 * @param {Record<string, string | undefined>} env
 * @returns {Omit<EstadoFila, 'em'>}
 */
function lerFilaReal(def, env) {
  const { slug } = def;
  const conteudo = /** @type {any} */ (def.conteudo);
  const falha = (/** @type {SituacaoFilaReal} */ situacao, /** @type {string} */ motivo) => {
    log(slug, motivo);
    return { situacao, dias: null, fila: null, inicio: null };
  };
  const modulo = conteudo.gerada;
  if (modulo === null || modulo === undefined) return falha('ausente', 'fila vazia.');
  const mod = validarModuloFila(modulo, { jogo: slug });
  if (!mod.ok) return falha('invalida', `módulo inválido (${mod.erros.slice(0, 3).join('; ')}).`);
  const m = /** @type {any} */ (modulo);
  let fila;
  if (m.formato === 'cifrado') {
    const chave = chaveDasFilas(env);
    if (!chave) return falha('sem_chave', 'JOGOS_CHAVE_FILAS ausente.');
    if (!chaveValida(chave)) return falha('invalida', 'JOGOS_CHAVE_FILAS inválida (chave errada?).');
    try {
      fila = JSON.parse(decifrar(m.cifra, chave, aadDaFila(slug)));
    } catch {
      return falha('invalida', 'não foi possível decifrar (chave errada?).');
    }
  } else {
    // Fila real aberta (texto puro no repositório) só vale fora de produção; lá ela precisa estar cifrada.
    if (ambienteDoServidor(env) === 'producao') return falha('invalida', 'fila aberta não vale em produção.');
    fila = m.fila;
  }
  const env_ = validarEnvelopeFila(fila, { jogo: slug, modo: 'parcial' });
  if (!env_.ok) return falha('invalida', `fila inválida (${env_.erros.length} problema(s)).`);
  const v = conteudo.validarFila(fila, { modo: 'parcial' });
  if (!v.ok) return falha('invalida', `fila inválida (${v.erros.length} problema(s)).`);
  if (fila.rascunho && ambienteDoServidor(env) === 'producao') return falha('invalida', 'fila em rascunho não vale em produção.');
  return { situacao: 'ok', dias: fila.dias.length, fila, inicio: m.inicio ?? null };
}

/**
 * Situação da fila real do jogo, em memória (falha guardada por 1 minuto).
 * @param {DefinicaoConteudo} def
 * @param {Record<string, string | undefined>} env
 * @param {number} agora
 * @returns {EstadoFila}
 */
function estadoDaFilaReal(def, env, agora) {
  if (def.conteudo.tipo !== 'fila') return { situacao: 'nao_se_aplica', dias: null, fila: null, inicio: null, em: agora };
  const guardado = cacheFilas.get(def.slug);
  if (guardado && (guardado.situacao === 'ok' || agora - guardado.em < RELER_FALHA_MS)) return guardado;
  const lido = { ...lerFilaReal(/** @type {any} */ (def), env), em: agora };
  cacheFilas.set(def.slug, lido);
  return lido;
}

/**
 * Situação da fila real, sem conteúdo (D-09).
 * @param {DefinicaoConteudo} def
 * @param {Record<string, string | undefined>} [env]
 * @param {number} [agora]
 * @returns {{ conteudo: 'exemplo' | 'gerado', filaReal: SituacaoFilaReal, dias: number | null }}
 */
export function infoEnsaio(def, env = process.env, agora = Date.now()) {
  const e = estadoDaFilaReal(def, env, agora);
  return { conteudo: def.conteudo.tipo === 'fila' ? 'exemplo' : 'gerado', filaReal: e.situacao, dias: e.dias };
}

/** Fila de exemplo (pública): módulo `{ fila }` ou a própria fila. Validada uma vez. */
function filaDoExemplo(/** @type {DefinicaoConteudo} */ def) {
  if (cacheExemplos.has(def.slug)) return cacheExemplos.get(def.slug) ?? null;
  const conteudo = /** @type {any} */ (def.conteudo);
  const bruto = conteudo.exemplo;
  const fila = bruto && typeof bruto === 'object' && 'fila' in bruto ? bruto.fila : bruto;
  const ok = validarEnvelopeFila(fila, { jogo: def.slug, modo: 'parcial' }).ok && conteudo.validarFila(fila, { modo: 'parcial' }).ok;
  const r = ok ? { fila } : null;
  if (!r) console.error(`[jogos-diarios] ${def.slug}: fila de exemplo inválida.`);
  cacheExemplos.set(def.slug, r);
  return r;
}

/**
 * Versão do gerador que vale no dia: a mais recente com `desde` <= dia (null vale desde sempre).
 * @param {{ desde: string | null, gerar: Function }[]} versoes @param {string} dia
 */
function versaoDoDia(versoes, dia) {
  const validas = versoes.filter((v) => v.desde === null || v.desde <= dia);
  validas.sort((a, b) => (a.desde ?? '').localeCompare(b.desde ?? ''));
  return validas.at(-1) ?? null;
}

/**
 * Início próprio do jogo (D-08), sem decifrar nada. Fila real: `inicio` do módulo, só se for objeto e uma data
 * válida. Jogo gerado: `conteudo.inicio` da definição (data válida ou null). null = estreia conjunta.
 * @param {DefinicaoConteudo} def @returns {string | null}
 */
export function inicioDoModulo(def) {
  if (def.conteudo.tipo === 'gerado') return diaValido(def.conteudo.inicio) ? /** @type {string} */ (def.conteudo.inicio) : null;
  const m = /** @type {any} */ (def.conteudo.gerada);
  return m && typeof m === 'object' && diaValido(m.inicio) ? m.inicio : null;
}

/**
 * Conteúdo do dia, pelo modo (seção 4.3). Resolve só o dia pedido; quem chama já garantiu que é hoje.
 * @param {{ def: DefinicaoConteudo, dia: string, env?: Record<string, string | undefined>,
 *   estreia?: string | null, agora?: number }} p
 * @returns {ConteudoDoDia}
 */
export function conteudoDoDia({ def, dia, env = process.env, estreia = ESTREIA_DIARIOS, agora = Date.now() }) {
  const { slug } = def;
  // O início próprio (D-08) vale só para este jogo: o `inicio` do módulo da fila real ou o `conteudo.inicio` do jogo
  // gerado; null = estreia conjunta. Nos modos `antes` e
  // `pausado` basta o `inicio` do módulo, lido sem decifrar (sem ler a fila nem logar chave ausente a cada minuto).
  const previa = modoDoDia({ env, dia, estreia, inicioDoModulo: inicioDoModulo(def), slug });
  if (previa.modo === 'pausado') return { status: 'sem_desafio', modo: previa.modo, motivo: 'pausado', comecaEm: previa.comecaEm, ensaio: null };
  if (previa.modo === 'antes') return { status: 'sem_desafio', modo: previa.modo, motivo: 'antes_do_inicio', comecaEm: previa.comecaEm, ensaio: null };

  const filaReal = estadoDaFilaReal(def, env, agora);
  const { modo, inicio, comecaEm } = modoDoDia({ env, dia, estreia, inicioDoModulo: def.conteudo.tipo === 'gerado' ? inicioDoModulo(def) : filaReal.inicio, slug });
  if (modo === 'pausado') return { status: 'sem_desafio', modo, motivo: 'pausado', comecaEm, ensaio: null };
  if (modo === 'antes') return { status: 'sem_desafio', modo, motivo: 'antes_do_inicio', comecaEm, ensaio: null };

  if (modo === 'ensaio') {
    const ensaio = { conteudo: def.conteudo.tipo === 'fila' ? 'exemplo' : 'gerado', filaReal: filaReal.situacao, dias: filaReal.dias };
    const indisponivel = /** @type {ConteudoDoDia} */ ({ status: 'sem_desafio', modo, motivo: 'indisponivel', comecaEm: null, ensaio });
    if (def.conteudo.tipo === 'fila') {
      const ex = filaDoExemplo(def);
      if (!ex) return indisponivel;
      const numero = numeroNoModo({ modo, inicio, dia, diasExemplo: ex.fila.dias.length });
      return { status: 'ativo', modo, numero, desafio: ex.fila.dias[numero - 1], ensaio: /** @type {Ensaio} */ (ensaio) };
    }
    const numero = numeroNoModo({ modo, inicio, dia });
    const versao = versaoDoDia(def.conteudo.versoes, dia);
    if (!versao) return indisponivel;
    try {
      const desafio = versao.gerar(sementeDoDia({ slug, dia, ensaio: true }), { dia, numero });
      return { status: 'ativo', modo, numero, desafio, ensaio: /** @type {Ensaio} */ (ensaio) };
    } catch {
      console.error(`[jogos-diarios] ${slug}: geração de ensaio falhou.`);
      return indisponivel;
    }
  }

  // modo real
  const indisponivel = /** @type {ConteudoDoDia} */ ({ status: 'sem_desafio', modo, motivo: 'indisponivel', comecaEm: null, ensaio: null });
  const numero = inicio ? numeroDoDesafio(inicio, dia) : 0;
  if (numero < 1) return { status: 'sem_desafio', modo, motivo: 'antes_do_inicio', comecaEm, ensaio: null };
  if (def.conteudo.tipo === 'fila') {
    if (filaReal.situacao !== 'ok') return indisponivel;
    const desafio = filaReal.fila.dias[numero - 1];
    if (!desafio) {
      log(slug, 'os desafios da fila acabaram.');
      return { status: 'sem_desafio', modo, motivo: 'fila_encerrada', comecaEm: null, ensaio: null };
    }
    return { status: 'ativo', modo, numero, desafio, ensaio: null };
  }
  const chave = chaveDasFilas(env);
  if (!chave || !chaveValida(chave)) {
    log(slug, chave ? 'JOGOS_CHAVE_FILAS inválida (chave errada?).' : 'JOGOS_CHAVE_FILAS ausente.');
    return indisponivel;
  }
  const versao = versaoDoDia(def.conteudo.versoes, dia);
  if (!versao) return indisponivel;
  try {
    const desafio = versao.gerar(sementeDoDia({ chave, slug, dia, ensaio: false }), { dia, numero });
    return { status: 'ativo', modo, numero, desafio, ensaio: null };
  } catch {
    console.error(`[jogos-diarios] ${slug}: geração falhou.`);
    reportarErro('Geração do desafio do dia falhou.', { origem: `jogos:${slug}` });
    return indisponivel;
  }
}
