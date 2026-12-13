// Script de Colmeia (docs/jogos/colmeia/PLANO.md, seção 8). Colmeia não tem fila: as letras saem da semente do dia e as
// palavras, de um dicionário público montado aqui a partir de fontes com licença livre.
// Uso (npm run jogos:fila -- colmeia <opção>):
//   --atualizar-dicionario  baixa as fontes fixadas para fontes/ (fora do git), monta o dicionário e grava
//                           api/_lib/jogos/colmeia/dicionario.gerado.js. Recusa trocar a v1 depois de publicada
//   --sem-baixar            junto com a de cima (ou com --revisao): usa o que já está em fontes/
//   --revisao               grava dados/revisao.csv (e em blocos) para os 2 revisores; sem --atualizar-dicionario, não troca o módulo
//   --medir                 gera 365 dias com a semente de ensaio (pública) e mostra só tempos e contagens
//   --verificar             gera os próximos 30 dias com a semente REAL (JOGOS_CHAVE_FILAS) e mostra só "30 dias ok",
//                           faixas de contagem e o maior tempo. Sai com 1 se a chave faltar ou algum dia falhar
// A saída do terminal nunca traz letra nem palavra de dia, nem palavra do dicionário (D-28).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { contemPalavrao } from '../../../api/_lib/moderacao.js';
import { sementeDoDia, chaveDasFilas } from '../../../api/_lib/jogos/diario/chaves.js';
import { chaveValida } from '../../../api/_lib/jogos/diario/cifra.js';
import { conteudoValido, indiceDoConteudo } from '../../../src/jogos/colmeia/regras.js';
import { diaDeBrasilia, somarDias } from '../../../src/jogos/diario/dia.js';
import { FONTES, COMMIT_LEXICO, REVISAO_NILC } from './fontes.mjs';
import { prepararFontes } from './baixar.mjs';
import { montarDicionario, gerarModulo, sha256DoTexto, textoDoDicionario } from './dicionario.mjs';
import { BLOQUEIO } from './bloqueio.mjs';
import { ACRESCIMOS } from './acrescimos.mjs';
import { V1_PUBLICADO } from './publicado.mjs';

export const SLUG = 'colmeia';
export const DIAS_DA_MEDICAO = 365;
export const DIAS_DA_VERIFICACAO = 30;
export const TAMANHO_DO_BLOCO = 500;
const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '../../..');
const OPCOES = new Set(['--atualizar-dicionario', '--sem-baixar', '--revisao', '--medir', '--verificar']);

/** @param {number[]} xs @param {number} p */
const quantil = (xs, p) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * xs.length))];
/** @param {number} ms */
const ms1 = (ms) => (ms >= 100 ? ms.toFixed(0) : ms.toFixed(2));

/** @param {Record<string, number>} c @param {(m: string) => void} log */
function mostrarContagens(c, log) {
  for (const [k, v] of Object.entries(c)) log(`  ${k.padEnd(24)} ${v}`);
}

/**
 * Lê o `sha256` do módulo gerado que já existe, sem executá-lo (o arquivo pode estar em estado qualquer).
 * @param {string} caminho @returns {Promise<string | null>}
 */
async function shaDoModuloAtual(caminho) {
  try {
    const t = await readFile(caminho, 'utf8');
    return /sha256: '([0-9a-f]{64})'/.exec(t)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** @param {Record<string, any>} d @param {(m: string) => void} log @returns {Promise<number>} */
async function atualizarOuRevisar(d, log) {
  const { opcoes } = d;
  const { textos, shas } = await d.preparar({ pasta: d.pastaFontes, fontes: FONTES, baixar: opcoes.has('--atualizar-dicionario') && !opcoes.has('--sem-baixar') });
  const r = montarDicionario({
    lexico: { NOUN: textos['NOUN.tsv'], ADJ: textos['ADJ.tsv'], VERB: textos['VERB.tsv'] },
    vocab: textos['vocab.txt'],
    bloqueio: BLOQUEIO,
    acrescimos: ACRESCIMOS,
    contemPalavrao: d.contemPalavrao,
  });
  log('Dicionário de Colmeia (contagens por filtro, nenhuma palavra é mostrada):');
  mostrarContagens(r.contagens, log);
  const texto = textoDoDicionario(r.entradas);
  const sha = sha256DoTexto(texto);

  if (opcoes.has('--atualizar-dicionario')) {
    const atual = await shaDoModuloAtual(d.saidaModulo);
    if (d.publicado && atual === d.publicado && sha !== d.publicado) {
      log('✖ A v1 do dicionário já foi publicada e o resultado mudaria. Crie a v2 com "desde" num dia futuro (docs/jogos/adr-010-colmeia.md).');
      return 1;
    }
    const modulo = gerarModulo({ entradas: r.entradas, licencaMit: textos.LICENSE, commitLexico: COMMIT_LEXICO, revisaoNilc: REVISAO_NILC, shas });
    await mkdir(dirname(d.saidaModulo), { recursive: true });
    await writeFile(d.saidaModulo, modulo, 'utf8');
    log(`Gravado ${d.saidaModulo.replace(RAIZ, '.').replaceAll('\\', '/')}: ${r.entradas.length} palavras, SHA-256 ${sha.slice(0, 12)}…`);
  } else {
    const atual = await shaDoModuloAtual(d.saidaModulo);
    log(atual === sha ? 'O módulo gravado confere com as fontes.' : 'O módulo gravado é diferente do que as fontes dão agora.');
  }

  if (opcoes.has('--revisao')) {
    await mkdir(join(d.pastaDados, 'revisao-blocos'), { recursive: true });
    const linhas = r.entradas.map((x) => [x.forma, x.chave, x.classes.join('+'), x.rank ?? '', x.pangrama ? 'pangrama' : ''].join(','));
    await writeFile(join(d.pastaDados, 'revisao.csv'), `forma,chave,classes,posicao_de_frequencia,pangrama\n${linhas.join('\n')}\n`, 'utf8');
    for (let i = 0; i * TAMANHO_DO_BLOCO < linhas.length; i++) {
      const bloco = r.entradas.slice(i * TAMANHO_DO_BLOCO, (i + 1) * TAMANHO_DO_BLOCO).map((x) => (x.pangrama ? '*' : '') + x.forma);
      await writeFile(join(d.pastaDados, 'revisao-blocos', `bloco-${String(i + 1).padStart(2, '0')}.txt`), `${bloco.join('\n')}\n`, 'utf8');
    }
    await writeFile(join(d.pastaDados, 'revisao-descartadas.csv'), `forma,motivo\n${r.descartadas.map((x) => `${x.forma},${x.motivo}`).join('\n')}\n`, 'utf8');
    log(`Revisão gravada em ${d.pastaDados.replace(RAIZ, '.').replaceAll('\\', '/')}: ${r.entradas.length} palavras, ${r.descartadas.length} descartadas por bloqueio ou colisão.`);
  }
  return 0;
}

/** @param {(m: string) => void} log @param {number} agora */
async function medir(log, agora) {
  // Import tardio: o gerador precisa do dicionário gravado, que este mesmo script pode estar criando.
  const { MAX_PALAVRAS_DIA, MIN_PALAVRAS_DIA, _limparDicionarioPreparado, sortearDia } = await import('../../../api/_lib/jogos/colmeia/gerador.js');
  const inicio = diaDeBrasilia(agora);
  _limparDicionarioPreparado();
  /** @type {number[]} */ const tempos = [];
  /** @type {number[]} */ const tentativas = [];
  /** @type {number[]} */ const palavras = [];
  /** @type {number[]} */ const pontos = [];
  /** @type {number[]} */ const pangramas = [];
  let falhas = 0;
  for (let k = 0; k < DIAS_DA_MEDICAO; k++) {
    const dia = somarDias(inicio, k);
    const t0 = performance.now();
    let r;
    try {
      r = sortearDia(sementeDoDia({ slug: SLUG, dia, ensaio: true }));
    } catch {
      falhas++;
      continue;
    }
    tempos.push(performance.now() - t0);
    tentativas.push(r.tentativas);
    const x = indiceDoConteudo(r.conteudo);
    if (!x || !conteudoValido(r.conteudo) || x.chaves.some((c) => contemPalavrao(c).bloqueado)) { falhas++; continue; }
    palavras.push(r.conteudo.palavras.length);
    pontos.push(x.maximo);
    pangramas.push(x.totalPangramas);
  }
  log(`Colmeia: medição de ${DIAS_DA_MEDICAO} dias com a semente de ensaio (nenhuma letra nem palavra é mostrada).`);
  log(`Tempo por dia (a primeira carga do dicionário entra na conta): mediana ${ms1(quantil(tempos, 0.5))} ms · p99 ${ms1(quantil(tempos, 0.99))} · máx ${ms1(Math.max(...tempos))}`);
  log(`Tentativas: máx ${Math.max(...tentativas)} · mediana ${quantil(tentativas, 0.5)}`);
  log(`Palavras por dia: p10 ${quantil(palavras, 0.1)} · mediana ${quantil(palavras, 0.5)} · p90 ${quantil(palavras, 0.9)} (aceito de ${MIN_PALAVRAS_DIA} a ${MAX_PALAVRAS_DIA})`);
  log(`Pontuação máxima do dia: mediana ${quantil(pontos, 0.5)} · pangramas por dia: mediana ${quantil(pangramas, 0.5)}`);
  log(`Conferência (conteúdo válido, nada bloqueado): ${DIAS_DA_MEDICAO - falhas} de ${DIAS_DA_MEDICAO} ok.`);
  return falhas === 0 ? 0 : 1;
}

/** @param {(m: string) => void} log @param {Record<string, string | undefined>} env @param {number} agora */
async function verificar(log, env, agora) {
  const { sortearDia } = await import('../../../api/_lib/jogos/colmeia/gerador.js');
  const chave = chaveDasFilas(env);
  if (!chave || !chaveValida(chave)) {
    log('✖ JOGOS_CHAVE_FILAS ausente ou inválida. Gere uma com "npm run jogos:fila -- --gerar-chave" (ela vai para o .env.local, sem aparecer aqui).');
    return 1;
  }
  const inicio = diaDeBrasilia(agora);
  let maior = 0;
  /** @type {number[]} */ const ruins = [];
  /** @type {number[]} */ const palavras = [];
  for (let k = 0; k < DIAS_DA_VERIFICACAO; k++) {
    const dia = somarDias(inicio, k);
    const t0 = performance.now();
    try {
      const r = sortearDia(sementeDoDia({ chave, slug: SLUG, dia, ensaio: false }));
      maior = Math.max(maior, performance.now() - t0);
      const x = indiceDoConteudo(r.conteudo);
      if (!x || !conteudoValido(r.conteudo) || x.chaves.some((c) => contemPalavrao(c).bloqueado)) ruins.push(k + 1);
      else palavras.push(r.conteudo.palavras.length);
    } catch {
      ruins.push(k + 1);
    }
  }
  if (ruins.length > 0) {
    log(`✖ ${ruins.length} de ${DIAS_DA_VERIFICACAO} dias reais com problema (dias ${ruins.join(', ')} a partir de hoje).`);
    return 1;
  }
  log(`${DIAS_DA_VERIFICACAO} dias ok (próximos ${DIAS_DA_VERIFICACAO} dias, semente real). Palavras por dia: de ${Math.min(...palavras)} a ${Math.max(...palavras)}. Maior tempo de geração: ${ms1(maior)} ms.`);
  return 0;
}

/**
 * @param {string[]} argv
 * @param {{ log?: (m: string) => void, env?: Record<string, string | undefined>, agora?: Date | number,
 *   pastaFontes?: string, pastaDados?: string, saidaModulo?: string, publicado?: string | null,
 *   preparar?: typeof prepararFontes, contemPalavrao?: (t: string) => { bloqueado: boolean } }} [deps]
 * @returns {Promise<number>} código de saída
 */
export async function executar(argv, deps = {}) {
  const log = deps.log ?? ((m) => console.log(m));
  const env = deps.env ?? process.env;
  const agora = deps.agora instanceof Date ? deps.agora.getTime() : (deps.agora ?? Date.now());
  const opcoes = new Set(argv);
  const valido = argv.length > 0 && opcoes.size === argv.length && argv.every((a) => OPCOES.has(a));
  const dicionario = opcoes.has('--atualizar-dicionario') || opcoes.has('--revisao');
  const conflito = (opcoes.has('--medir') || opcoes.has('--verificar')) && (dicionario || (opcoes.has('--medir') && opcoes.has('--verificar')));
  const soBaixar = opcoes.has('--sem-baixar') && !dicionario;
  if (!valido || conflito || soBaixar) {
    log('Uso: npm run jogos:fila -- colmeia --atualizar-dicionario [--sem-baixar] [--revisao] | --revisao [--sem-baixar] | --medir | --verificar');
    log('Colmeia não tem fila nem CSV: as letras saem da semente do dia. --medir usa a semente de ensaio; --verificar usa a chave real.');
    return 1;
  }
  if (opcoes.has('--medir')) return medir(log, agora);
  if (opcoes.has('--verificar')) return verificar(log, env, agora);
  try {
    return await atualizarOuRevisar({
      opcoes,
      pastaFontes: deps.pastaFontes ?? join(AQUI, 'fontes'),
      pastaDados: deps.pastaDados ?? join(AQUI, 'dados'),
      saidaModulo: deps.saidaModulo ?? join(RAIZ, 'api/_lib/jogos/colmeia/dicionario.gerado.js'),
      publicado: deps.publicado === undefined ? V1_PUBLICADO : deps.publicado,
      preparar: deps.preparar ?? prepararFontes,
      contemPalavrao: deps.contemPalavrao ?? contemPalavrao,
    }, log);
  } catch (erro) {
    log(`✖ ${erro instanceof Error ? erro.message : 'Falha ao montar o dicionário.'}`);
    return 1;
  }
}

// Execução direta (o despachante scripts/jogos/fila.mjs importa e chama `executar`).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await executar(process.argv.slice(2)));
}
