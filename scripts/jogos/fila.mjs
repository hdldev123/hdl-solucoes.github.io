#!/usr/bin/env node
// Despachante das filas dos jogos (docs/jogos/diario/PLANO.md, D-25 e seção 4.10).
//
// Uso (npm run jogos:fila -- <slug> [opções]):
//   <slug> [opções do jogo]   chama executar(argv, deps) de scripts/jogos/<slug>/fila.mjs
//                             (--rascunho, --csv=, --saida=, --relatorio=, --forcar, --verificar, e as do próprio jogo)
//   primeiro-acorde ...       o script do Primeiro Acorde, igual a "npm run jogos:primeiro-acorde"
//   --gerar-chave             grava JOGOS_CHAVE_FILAS no .env.local, sem mostrar o valor
//   --verificar-todas         por jogo: sigla, dias totais, dias que restam e situação (sem conteúdo)
//                             e sai com 1 se alguma fila acaba em 7 dias ou menos
//
// O terminal nunca mostra conteúdo de fila (D-28). Roda só no Node da máquina do dev, nunca na função da Vercel.
import { dirname, resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { JOGOS_DIARIOS, SLUGS_DIARIOS } from '../../src/jogos/diario/contrato.js';
import { diaDeBrasilia } from '../../src/jogos/diario/dia.js';
import { ESTREIA_DIARIOS } from '../../src/jogos/diario/estreia.js';
import { validarModuloFila } from '../../api/_lib/jogos/diario/modulo-fila.js';
import {
  DIAS_DE_ALERTA, RAIZ, criarEntradaESaida, gerarChaveNoEnv, situacaoDaFila,
} from './fila-base.mjs';

export const SLUG_PRIMEIRO_ACORDE = 'primeiro-acorde';
const SIGLA_PRIMEIRO_ACORDE = 'pa';
const ROTULO_SITUACAO = {
  sem_data: 'sem data de início',
  aguardando: 'aguardando a estreia',
  em_curso: 'em curso',
  acaba_logo: `ACABA EM ${DIAS_DE_ALERTA} DIAS OU MENOS`,
  encerrada: 'ENCERRADA',
};

/** @param {string} slug */
const moduloDaFila = (slug) => `api/_lib/jogos/${slug}/fila.gerada.js`;

/**
 * @param {string[]} argv
 * @returns {{ slug: string | null, gerarChave: boolean, verificarTodas: boolean, resto: string[] }}
 */
export function lerArgs(argv) {
  let slug = null;
  let gerarChave = false;
  let verificarTodas = false;
  /** @type {string[]} */
  const resto = [];
  for (const a of argv) {
    if (a === '--gerar-chave') gerarChave = true;
    else if (a === '--verificar-todas') verificarTodas = true;
    else if (!a.startsWith('--') && slug === null) slug = a;
    else resto.push(a);
  }
  return { slug, gerarChave, verificarTodas, resto };
}

/**
 * Situação de cada fila publicada, sem conteúdo.
 * @param {{ lerModulo: (p: string) => Promise<any>, log: (m: string) => void, hoje: string, estreia: string | null }} p
 * @returns {Promise<number>} 1 se alguma fila acaba em 7 dias ou menos (ou já acabou)
 */
async function verificarTodas({ lerModulo, log, hoje, estreia }) {
  let alerta = false;
  const jogos = [
    ...SLUGS_DIARIOS.map((slug) => ({ slug, sigla: JOGOS_DIARIOS[/** @type {keyof typeof JOGOS_DIARIOS} */ (slug)], diario: true })),
    { slug: SLUG_PRIMEIRO_ACORDE, sigla: SIGLA_PRIMEIRO_ACORDE, diario: false },
  ];
  for (const { slug, sigla, diario } of jogos) {
    const modulo = await lerModulo(moduloDaFila(slug));
    if (modulo === null || modulo === undefined) {
      log(`${sigla}  sem fila`);
      continue;
    }
    if (!validarModuloFila(modulo, diario ? { jogo: slug } : {}).ok || modulo.formato !== 'cifrado') {
      log(`${sigla}  módulo inválido`);
      alerta = true;
      continue;
    }
    const s = situacaoDaFila({ inicio: modulo.inicio ?? (diario ? estreia : null), totalDias: modulo.totalDias }, hoje);
    log(`${sigla}  ${modulo.totalDias} dias  restam ${s.restam ?? '-'}  ${ROTULO_SITUACAO[s.situacao]}`);
    if (s.situacao === 'acaba_logo' || s.situacao === 'encerrada') alerta = true;
  }
  return alerta ? 1 : 0;
}

/**
 * Executa o despachante.
 * deps (testes): { carregar(slug) → módulo do jogo ou null, depsDoJogo, env, lerModulo, lerOpcional, acrescentar, arquivoEnv, agora, estreia, log }.
 * @param {string[]} argv
 * @param {Record<string, any>} [deps]
 * @returns {Promise<number>} código de saída
 */
export async function executar(argv, deps = {}) {
  const { slug, gerarChave, verificarTodas: todas, resto } = lerArgs(argv);
  const log = deps.log || ((/** @type {string} */ m) => console.log(m));
  const es = criarEntradaESaida(deps);
  const carregar = deps.carregar || (async (/** @type {string} */ s) => {
    const arquivo = resolve(RAIZ, `scripts/jogos/${s}/fila.mjs`);
    return existsSync(arquivo) ? import(pathToFileURL(arquivo).href) : null;
  });

  if (slug !== null && slug !== SLUG_PRIMEIRO_ACORDE && !SLUGS_DIARIOS.includes(slug)) {
    log(`✖ Jogo desconhecido: ${slug.slice(0, 40)}. Use um destes: ${[SLUG_PRIMEIRO_ACORDE, ...SLUGS_DIARIOS].join(', ')}.`);
    return 1;
  }
  // O Primeiro Acorde tem chave e script próprios: tudo vai para ele.
  if (slug === SLUG_PRIMEIRO_ACORDE) {
    const pa = await carregar(slug);
    if (!pa) {
      log('✖ O script do Primeiro Acorde não foi encontrado.');
      return 1;
    }
    return pa.executar(resto.concat(gerarChave ? ['--gerar-chave'] : []), deps.depsDoJogo);
  }
  if (gerarChave) {
    return gerarChaveNoEnv({ arquivoEnv: deps.arquivoEnv, lerOpcional: es.lerOpcional, acrescentar: es.acrescentar, log });
  }
  if (todas) {
    const agora = deps.agora || new Date();
    return verificarTodas({
      lerModulo: es.lerModulo, log, hoje: diaDeBrasilia(agora.getTime()), estreia: deps.estreia === undefined ? ESTREIA_DIARIOS : deps.estreia,
    });
  }
  if (slug === null) {
    log('Uso: npm run jogos:fila -- <jogo> [--rascunho] [--csv=] [--saida=] [--relatorio=] [--forcar] [--verificar]');
    log('     npm run jogos:fila -- --gerar-chave | --verificar-todas');
    log(`Jogos: ${[SLUG_PRIMEIRO_ACORDE, ...SLUGS_DIARIOS].join(', ')}.`);
    return 1;
  }
  const modulo = await carregar(slug);
  if (!modulo || typeof modulo.executar !== 'function') {
    log(`✖ O jogo ${slug} ainda não tem script de fila (scripts/jogos/${slug}/fila.mjs). Ele nasce no PR do jogo.`);
    return 1;
  }
  return modulo.executar(resto, deps.depsDoJogo);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const argv = process.argv.slice(2);
  executar(argv).then((codigo) => { process.exitCode = codigo; }, async (erro) => {
    // A mensagem pode trazer trecho de célula do CSV (conteúdo secreto): o terminal só recebe texto genérico.
    // O detalhe vai para o relatório do jogo, que fica fora do git.
    const { slug } = lerArgs(argv);
    let destino = '';
    if (slug && SLUGS_DIARIOS.includes(slug)) {
      try {
        const caminho = resolve(RAIZ, `scripts/jogos/${slug}/dados/relatorio.md`);
        await mkdir(dirname(caminho), { recursive: true });
        await writeFile(caminho, `# Erro inesperado\n\n${erro?.stack || erro?.message || String(erro)}\n`, 'utf8');
        destino = ` Detalhe em scripts/jogos/${slug}/dados/relatorio.md.`;
      } catch {
        destino = ' Não consegui gravar o detalhe no relatório.';
      }
    }
    console.error(`✖ Erro inesperado no script de fila.${destino}`);
    process.exitCode = 1;
  });
}
