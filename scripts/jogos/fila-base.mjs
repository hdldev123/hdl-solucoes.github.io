// Base das filas dos jogos diários (docs/jogos/diario/PLANO.md, D-25 e seção 4.10).
//
//   CSV (curadoria) → regras do jogo → fila → relatório → api/_lib/jogos/<slug>/fila.gerada.js (cifrado)
//
// Cada jogo tem um `scripts/jogos/<slug>/fila.mjs` que descreve o próprio CSV e os campos do dia e chama
// `executarFilaDiaria(argv, jogo, deps)`. Aqui ficam o que é comum: opções, cifra, módulo, proteção de dia
// publicado, recusa de item igual ao do exemplo, relatório e chave no .env.local.
//
// Uso (npm run jogos:fila -- <slug> <opções>):
//   (sem opção)         modo final: fila completa, tudo revisado
//   --rascunho          aceita fila incompleta; marca "rascunho": true (nunca vale em produção)
//   --csv= --saida= --relatorio=
//   --forcar            libera a mudança de dia já publicado
//   --verificar         confere a fila publicada (decifra, valida, conta os dias que restam)
//
// A saída do terminal NUNCA mostra conteúdo (D-28): só contagens, números de dia e caminhos. As mensagens
// de erro e o conteúdo vão para o relatório, que fica fora do git (scripts/jogos/<slug>/dados/).
import { access, appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { diaDeBrasilia, diasEntre, somarDias } from '../../src/jogos/diario/dia.js';
import { ESTREIA_DIARIOS } from '../../src/jogos/diario/estreia.js';
import { chaveValida, cifrar, decifrar, gerarChave } from '../../api/_lib/jogos/diario/cifra.js';
import { VARIAVEL_CHAVE_FILAS, aadDaFila } from '../../api/_lib/jogos/diario/chaves.js';
import { validarEnvelopeFila, validarModuloFila } from '../../api/_lib/jogos/diario/modulo-fila.js';

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const ARQUIVO_ENV = '.env.local';
/** Dias que faltam para a fila acabar a partir dos quais o aviso aparece e o script sai com 1. */
export const DIAS_DE_ALERTA = 7;
const FUSO_RELATORIO_MS = -3 * 60 * 60 * 1000;
const MAX_LINHAS_ERRO_NO_RELATORIO = 500;

/** Caminhos padrão de um jogo. @param {string} slug */
export const caminhosPadrao = (slug) => ({
  csv: `scripts/jogos/${slug}/dados/fila.csv`,
  saida: `api/_lib/jogos/${slug}/fila.gerada.js`,
  relatorio: `scripts/jogos/${slug}/dados/relatorio.md`,
});

/**
 * @param {string[]} argv
 * @param {string} slug
 */
export function lerArgs(argv, slug) {
  const args = { ...caminhosPadrao(slug), rascunho: false, forcar: false, verificar: false };
  for (const a of argv) {
    let m;
    if (a === '--rascunho') args.rascunho = true;
    else if (a === '--forcar') args.forcar = true;
    else if (a === '--verificar') args.verificar = true;
    else if ((m = /^--(csv|saida|relatorio)=(.+)$/.exec(a))) args[/** @type {'csv' | 'saida' | 'relatorio'} */ (m[1])] = m[2];
    else throw new Error(`argumento desconhecido: ${a}`);
  }
  return args;
}

/**
 * Dias já publicados (data <= hoje) que mudaram entre a fila publicada e a nova.
 * @param {any} antiga fila publicada (decifrada)
 * @param {any} nova fila gerada agora
 * @param {string} inicio dia 1 da fila
 * @param {string} hoje
 * @param {(dia: any) => unknown} [forma] parte do dia que conta na comparação (padrão: o dia inteiro)
 * @returns {number[]}
 */
export function diasPublicadosAlterados(antiga, nova, inicio, hoje, forma = (d) => d) {
  const chave = (/** @type {any} */ d) => (d ? JSON.stringify(forma(d)) : null);
  /** @type {number[]} */
  const alterados = [];
  for (const d of antiga?.dias ?? []) {
    if (diasEntre(inicio, hoje) < d.dia - 1) continue; // ainda não foi ao ar
    if (chave(d) !== chave(nova?.dias?.[d.dia - 1])) alterados.push(d.dia);
  }
  return alterados;
}

/**
 * Módulo gerado, como texto JS (seção 4.8).
 * @param {{ slug: string, inicio: string | null, geradoEm: string, totalDias: number, cifra: { iv: string, tag: string, dados: string } }} m
 */
export function moduloComoTexto(m) {
  return [
    `// Gerado por npm run jogos:fila -- ${m.slug}. Não edite à mão, exceto \`inicio\` (AAAA-MM-DD ou null).`,
    `// A fila vai cifrada (AES-256-GCM, chave ${VARIAVEL_CHAVE_FILAS}, AAD "${aadDaFila(m.slug)}") porque o repositório é público.`,
    'export default {',
    '  versao: 1,',
    "  formato: 'cifrado',",
    `  jogo: '${m.slug}',`,
    `  inicio: ${m.inicio === null ? 'null' : `'${m.inicio}'`},`,
    `  geradoEm: '${m.geradoEm}',`,
    `  totalDias: ${m.totalDias},`,
    `  cifra: { iv: '${m.cifra.iv}', tag: '${m.cifra.tag}', dados: '${m.cifra.dados}' },`,
    '};',
    '',
  ].join('\n');
}

/**
 * Relatório em Markdown para a curadoria. Fica fora do git e é o único lugar que traz conteúdo.
 * @param {{
 *   jogo: JogoDiarioFila, dias: any[], erros: string[], avisos: string[], modo: string, agora: Date, inicio: string | null
 * }} info
 */
export function montarRelatorio({ jogo, dias, erros, avisos, modo, agora, inicio }) {
  const hora = new Date(agora.getTime() + FUSO_RELATORIO_MS).toISOString().slice(11, 16);
  const linhas = [
    `# Relatório da fila — ${jogo.titulo ?? jogo.slug}`,
    '',
    `Gerado em ${agora.toISOString()} (${hora} BRT) · modo ${modo} · ${dias.length} dias · início ${inicio ?? 'não definido'}`,
    '',
  ];
  if (erros.length) {
    linhas.push('## Erros que impedem a fila', '', ...erros.slice(0, MAX_LINHAS_ERRO_NO_RELATORIO).map((e) => `- ${e}`));
    if (erros.length > MAX_LINHAS_ERRO_NO_RELATORIO) linhas.push(`- … e mais ${erros.length - MAX_LINHAS_ERRO_NO_RELATORIO} erro(s)`);
    linhas.push('');
  }
  if (avisos.length) linhas.push('## Avisos', '', ...avisos.map((a) => `- ${a}`), '');
  if (dias.length) {
    linhas.push('## Dias', '');
    for (const linha of dias) {
      linhas.push(`### Dia ${linha.dia} · ${inicio ? somarDias(inicio, linha.dia - 1) : 'sem data'}`, '');
      const extra = jogo.relatorioDia ? jogo.relatorioDia(linha) : [];
      linhas.push(...extra.map((l) => `- ${l}`), '');
    }
  }
  return linhas.join('\n');
}

/**
 * Grava a chave das filas no .env.local sem imprimir o valor.
 * @param {{
 *   variavel?: string, comando?: string, arquivoEnv?: string,
 *   lerOpcional: (p: string) => Promise<string | null>,
 *   acrescentar: (p: string, t: string) => Promise<void>,
 *   log: (m: string) => void,
 * }} deps
 * @returns {Promise<number>} código de saída
 */
export async function gerarChaveNoEnv({
  variavel = VARIAVEL_CHAVE_FILAS, comando = 'npm run jogos:fila -- --gerar-chave', arquivoEnv = ARQUIVO_ENV, lerOpcional, acrescentar, log,
}) {
  const atual = await lerOpcional(arquivoEnv);
  if (atual !== null && new RegExp(`^\\s*(?:export\\s+)?${variavel}\\s*=`, 'm').test(atual)) {
    log(`Já existe ${variavel} no ${ARQUIVO_ENV}; apague a linha se quiser outra chave (as filas publicadas precisarão ser regeneradas). (${comando})`);
    return 1;
  }
  const separador = atual && !atual.endsWith('\n') ? '\n' : '';
  await acrescentar(arquivoEnv, `${separador}${variavel}=${gerarChave()}\n`);
  log(`Chave gravada em ${ARQUIVO_ENV}. Copie o valor para a Vercel (Production e Preview; a Preview serve para testar na staging), sem colar em chat, PR ou documento.`);
  return 0;
}

/**
 * Leitura e escrita de arquivos e do módulo, com as trocas para os testes.
 * @param {Record<string, any>} deps
 */
export function criarEntradaESaida(deps = {}) {
  const lerOpcional = deps.lerOpcional || (async (/** @type {string} */ p) => {
    try {
      return await readFile(resolve(RAIZ, p), 'utf8');
    } catch (erro) {
      if (/** @type {any} */ (erro)?.code === 'ENOENT') return null;
      throw erro;
    }
  });
  const lerArquivo = deps.lerArquivo || (async (/** @type {string} */ p) => {
    const texto = await lerOpcional(p);
    if (texto === null) throw new Error(`arquivo não encontrado: ${p}`);
    return texto;
  });
  const gravarArquivo = deps.gravarArquivo || (async (/** @type {string} */ p, /** @type {string} */ conteudo) => {
    const caminho = resolve(RAIZ, p);
    await mkdir(dirname(caminho), { recursive: true });
    await writeFile(caminho, conteudo, 'utf8');
  });
  const acrescentar = deps.acrescentar || (async (/** @type {string} */ p, /** @type {string} */ texto) => {
    const caminho = resolve(RAIZ, p);
    await mkdir(dirname(caminho), { recursive: true });
    await appendFile(caminho, texto, { encoding: 'utf8', mode: 0o600 });
  });
  const lerModulo = deps.lerModulo || (async (/** @type {string} */ p) => {
    const caminho = resolve(RAIZ, p);
    if (!existsSync(caminho)) return null;
    return (await import(`${pathToFileURL(caminho).href}?t=${Date.now()}`)).default ?? null;
  });
  return { lerOpcional, lerArquivo, gravarArquivo, acrescentar, lerModulo };
}

/**
 * Situação de uma fila publicada, sem conteúdo.
 * @param {{ inicio: string | null, totalDias: number }} p
 * @param {string} hoje
 * @returns {{ situacao: 'sem_data' | 'aguardando' | 'em_curso' | 'acaba_logo' | 'encerrada', restam: number | null, ultimo: string | null }}
 */
export function situacaoDaFila({ inicio, totalDias }, hoje) {
  if (!inicio) return { situacao: 'sem_data', restam: null, ultimo: null };
  const ultimo = somarDias(inicio, totalDias - 1);
  if (diasEntre(hoje, inicio) > 0) return { situacao: 'aguardando', restam: totalDias, ultimo };
  const restam = diasEntre(hoje, ultimo);
  if (restam < 0) return { situacao: 'encerrada', restam: 0, ultimo };
  return { situacao: restam <= DIAS_DE_ALERTA ? 'acaba_logo' : 'em_curso', restam, ultimo };
}

/**
 * @typedef {Object} JogoDiarioFila
 * @property {string} slug                      chave de JOGOS_DIARIOS
 * @property {string} [titulo]                  nome para o relatório
 * @property {(texto: string) => { linhas: any[], erros: string[] }} lerCsv
 *   lê o CSV; as mensagens de erro citam linha e coluna, nunca o conteúdo da célula (vão só para o relatório)
 * @property {(linhas: any[], ctx: { modo: 'final' | 'parcial', anoAtual: number, inicio: string | null, hoje: string, chavesExemplo: string[] })
 *   => { erros: string[], avisos: string[], linhasOrdenadas: any[] }} validarLinhas
 * @property {(linha: any, ctx: { chave: string, slug: string, erros: string[], avisos: string[] }) => any | Promise<any>} montarDia
 *   devolve o dia da fila (com `dia: <número>`); problemas vão em `ctx.erros` e `ctx.avisos`
 * @property {(fila: unknown, o: { modo: 'final' | 'parcial' }) => { ok: boolean, erros: string[] }} validarFila
 * @property {(dia: any) => string[]} itensDoDia  chaves de comparação com o exemplo público (item igual é recusado)
 * @property {(dia: any) => unknown} [formaDoDia]  parte do dia que conta na proteção de dia publicado
 * @property {(linha: any) => string[]} [relatorioDia]  linhas do relatório de cada dia (só vai para o arquivo)
 * @property {(fila: any, ctx: { hoje: string, inicio: string, log: (m: string) => void }) => Promise<string[]>} [conferirPublicada]
 *   conferência extra de `--verificar` (rede, por exemplo); devolve problemas sem conteúdo (cite o número do dia)
 */

/**
 * Executa a fila de um jogo diário.
 * deps (testes): { env, lerArquivo, lerOpcional, lerModulo, gravarArquivo, carregarExemplo, estreia, agora, log }.
 * @param {string[]} argv
 * @param {JogoDiarioFila} jogo
 * @param {Record<string, any>} [deps]
 * @returns {Promise<number>} código de saída
 */
export async function executarFilaDiaria(argv, jogo, deps = {}) {
  const { slug } = jogo;
  const args = lerArgs(argv, slug);
  const { lerArquivo, gravarArquivo, lerModulo } = criarEntradaESaida(deps);
  const log = deps.log || ((/** @type {string} */ m) => console.log(m));
  const agora = deps.agora || new Date();
  const env = deps.env || process.env;
  const hoje = diaDeBrasilia(agora.getTime());
  const estreia = deps.estreia === undefined ? ESTREIA_DIARIOS : deps.estreia;
  const aad = aadDaFila(slug);
  const chave = env[VARIAVEL_CHAVE_FILAS];
  if (!chaveValida(chave)) {
    log(`✖ ${VARIAVEL_CHAVE_FILAS} ausente ou inválida (precisa ser base64 de 32 bytes). Rode "npm run jogos:fila -- --gerar-chave" para criar uma no ${ARQUIVO_ENV}.`);
    return 1;
  }

  const existente = await lerModulo(args.saida);
  if (existente !== null) {
    const v = validarModuloFila(existente, { jogo: slug });
    if (!v.ok) {
      log(`✖ O módulo em ${args.saida} está inválido (${v.erros.length} problema(s)); apague o arquivo para gerar de novo.`);
      return 1;
    }
  }
  const inicioDoModulo = existente?.inicio ?? null;
  const inicio = inicioDoModulo ?? estreia;

  if (args.verificar) return verificar({ args, jogo, existente, inicio, chave, aad, hoje, log });

  // ---- CSV e regras ----
  const modo = args.rascunho ? 'parcial' : 'final';
  const { linhas, erros: errosCsv } = jogo.lerCsv(await lerArquivo(args.csv));
  /** @type {string[]} */
  let chavesExemplo;
  try {
    chavesExemplo = await chavesDoExemplo(jogo, deps);
  } catch (erro) {
    log(`✖ ${/** @type {Error} */ (erro).message}`);
    return 1;
  }
  const regras = errosCsv.length
    ? { erros: errosCsv, avisos: [], linhasOrdenadas: [] }
    : jogo.validarLinhas(linhas, { modo, anoAtual: Number(hoje.slice(0, 4)), inicio, hoje, chavesExemplo });
  /** @type {string[]} */
  const erros = [...regras.erros];
  /** @type {string[]} */
  const avisos = [...regras.avisos];

  const relatar = (/** @type {any[]} */ dias) => gravarArquivo(args.relatorio, montarRelatorio({ jogo, dias, erros, avisos, modo, agora, inicio }));
  const falhar = async (/** @type {any[]} */ dias = []) => {
    await relatar(dias);
    log(`✖ ${erros.length} erro(s); as mensagens estão no relatório (o terminal não mostra conteúdo).`);
    log(`Fila NÃO gerada. Veja o relatório: ${args.relatorio}`);
    return 1;
  };
  if (erros.length) return falhar();

  // ---- Dias ----
  /** @type {any[]} */
  const dias = [];
  for (const linha of regras.linhasOrdenadas) {
    const ctx = { chave, slug, erros: [], avisos: [] };
    const dia = await jogo.montarDia(linha, ctx);
    dias.push(dia);
    erros.push(...ctx.erros.map((e) => `dia ${linha.dia}: ${e}`));
    avisos.push(...ctx.avisos.map((a) => `dia ${linha.dia}: ${a}`));
  }
  /** @type {any} */
  const fila = { versao: 1, jogo: slug, geradoEm: agora.toISOString(), rascunho: args.rascunho, dias };
  const envelope = validarEnvelopeFila(fila, { jogo: slug, modo });
  if (!envelope.ok) erros.push(...envelope.erros.map((e) => `fila gerada: ${e}`));
  else {
    const valida = jogo.validarFila(fila, { modo });
    if (!valida.ok) erros.push(...valida.erros.map((e) => `fila gerada: ${e}`));
  }

  // ---- Nenhum item do exemplo público ----
  if (chavesExemplo.length) {
    const doExemplo = new Set(chavesExemplo);
    for (const d of dias) {
      if (jogo.itensDoDia(d).some((k) => doExemplo.has(k))) erros.push(`dia ${d.dia}: repete item da fila de exemplo pública; troque o item`);
    }
  }

  // ---- Dia já publicado não muda sem --forcar ----
  const jaComecou = inicio !== null && diasEntre(inicio, hoje) >= 0;
  if (jaComecou && existente !== null && !args.forcar) {
    try {
      const antiga = existente.formato === 'cifrado' ? JSON.parse(decifrar(existente.cifra, chave, aad)) : existente.fila;
      const alterados = diasPublicadosAlterados(antiga, fila, inicio, hoje, jogo.formaDoDia);
      if (alterados.length) {
        erros.push(`dia(s) já publicado(s) mudaram: ${alterados.join(', ')}. Só os dias novos podem mudar; para mudar estes, use --forcar`);
      }
    } catch {
      erros.push('não consegui ler a fila já publicada com a chave atual. Se a chave mudou de propósito, use --forcar');
    }
  } else if (jaComecou && existente !== null && args.forcar) {
    log('⚠ --forcar: dias já publicados podem mudar; partidas em andamento e a distribuição do dia podem ficar inconsistentes.');
  }

  await relatar(dias);
  log(`Relatório: ${args.relatorio}`);
  if (erros.length) {
    log(`✖ ${erros.length} erro(s); as mensagens estão no relatório (o terminal não mostra conteúdo).`);
    log('Fila NÃO gerada. Veja o relatório.');
    return 1;
  }
  const modulo = {
    slug, inicio: inicioDoModulo, geradoEm: fila.geradoEm, totalDias: dias.length, cifra: cifrar(JSON.stringify(fila), chave, aad),
  };
  await gravarArquivo(args.saida, moduloComoTexto(modulo));
  if (avisos.length) log(`${avisos.length} aviso(s) no relatório.`);
  log(`Fila (${args.rascunho ? 'rascunho' : 'final'}, cifrada): ${args.saida} · ${dias.length} dias · início ${inicio ?? 'não definido (a estreia conjunta define a data)'}`);
  return 0;
}

/**
 * Chaves de comparação dos dias da fila de exemplo pública do jogo.
 * Só "arquivo não existe" (ENOENT) vale como "sem exemplo". Qualquer outro problema (sintaxe, forma errada)
 * lança erro sem conteúdo, para a conferência contra o exemplo nunca ser pulada em silêncio.
 * Aceita as mesmas formas do servidor: módulo `{ fila }` ou a própria fila (ver api/_lib/jogos/diario/conteudo.js).
 * @param {JogoDiarioFila} jogo
 * @param {Record<string, any>} deps
 * @returns {Promise<string[]>}
 */
async function chavesDoExemplo(jogo, deps) {
  /** @type {any} */
  let bruto;
  try {
    if (deps.carregarExemplo) {
      bruto = await deps.carregarExemplo(jogo.slug);
    } else {
      const arquivo = resolve(RAIZ, `api/_lib/jogos/${jogo.slug}/fila.exemplo.js`);
      await access(arquivo); // ENOENT: o jogo ainda não tem exemplo
      bruto = (await import(pathToFileURL(arquivo).href)).default;
    }
  } catch (erro) {
    if (/** @type {any} */ (erro)?.code === 'ENOENT') return [];
    throw new Error(`Não consegui ler a fila de exemplo de ${jogo.slug} (${/** @type {any} */ (erro)?.name ?? 'erro'}).`);
  }
  if (bruto === null || bruto === undefined) return [];
  const fila = typeof bruto === 'object' && 'fila' in bruto ? bruto.fila : bruto;
  if (!fila || typeof fila !== 'object' || !Array.isArray(fila.dias)) {
    throw new Error(`A fila de exemplo de ${jogo.slug} tem forma inválida: esperado { fila: { dias } } ou { dias }.`);
  }
  return fila.dias.flatMap((/** @type {any} */ d) => jogo.itensDoDia(d));
}

/** --verificar: decifra a fila publicada, valida e mostra quantos dias restam. Nunca mostra conteúdo. */
async function verificar({ args, jogo, existente, inicio, chave, aad, hoje, log }) {
  if (!existente) {
    log(`✖ ${args.saida} não tem fila publicada.`);
    return 1;
  }
  let fila;
  try {
    fila = existente.formato === 'cifrado' ? JSON.parse(decifrar(existente.cifra, chave, aad)) : existente.fila;
  } catch {
    log('✖ Não consegui decifrar a fila com a chave atual.');
    return 1;
  }
  /** @type {string[]} */
  const problemas = [];
  const envelope = validarEnvelopeFila(fila, { jogo: jogo.slug, modo: 'parcial' });
  const valida = envelope.ok ? jogo.validarFila(fila, { modo: 'parcial' }) : envelope;
  if (!valida.ok) problemas.push(`a fila publicada tem ${valida.erros.length} problema(s) de formato`);
  if (fila.rascunho === true) problemas.push('a fila publicada é um rascunho');
  const total = Array.isArray(fila?.dias) ? fila.dias.length : 0;
  if (!inicio) {
    log(`Fila de ${total} dias, sem data de início ainda (a estreia conjunta define).`);
  } else {
    const s = situacaoDaFila({ inicio, totalDias: total }, hoje);
    log(`Fila de ${total} dias: de ${inicio} até ${s.ultimo} (restam ${s.restam} dia(s) a partir de hoje).`);
    if (s.situacao === 'encerrada') problemas.push(`a fila acabou; carregue uma nova (último dia: ${s.ultimo})`);
    else if (s.situacao === 'acaba_logo') problemas.push(`a fila acaba em ${s.restam} dia(s) (último dia: ${s.ultimo}); prepare a próxima`);
  }
  if (jogo.conferirPublicada && inicio && valida.ok) problemas.push(...await jogo.conferirPublicada(fila, { hoje, inicio, log }));
  problemas.forEach((p) => log(`✖ ${p}`));
  log(`${problemas.length} problema(s).`);
  return problemas.length ? 1 : 0;
}
