// Gancho da fila da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 6):
//   CSV (curadoria) + artigos.json (busca na Wikipédia) → regras → fila → relatório → api/_lib/jogos/tarja-preta/fila.gerada.js (cifrado)
// Uso: npm run jogos:fila -- tarja-preta [--buscar [--atualizar]] [--conferir [--dicas-desde=AAAA-MM-DD]] [--rascunho] [--verificar] [--csv=] [--saida=] [--relatorio=] [--forcar]
//   --buscar            busca na Wikipédia as páginas do CSV que ainda não estão em dados/artigos.json (1 pedido por vez) e sai
//   --buscar --atualizar  busca de novo as páginas dos dias que ainda não foram ao ar
//   --conferir          confere o CSV inteiro (dias, reservas e dicas) e grava o relatório, sem a chave e sem gravar a fila;
//                       --dicas-desde=AAAA-MM-DD simula a DICAS_DESDE (só vale com --conferir)
// O terminal mostra só contagens (D-28). O CSV, o artigos.json e os relatórios ficam em dados/, fora do git.
import { isAbsolute, relative, resolve } from 'node:path';
import { executarFilaDiaria, criarEntradaESaida, lerArgs, montarRelatorio } from '../fila-base.mjs';
import { diaDeBrasilia, diaValido, diasEntre, somarDias } from '../../../src/jogos/diario/dia.js';
import { ESTREIA_DIARIOS } from '../../../src/jogos/diario/estreia.js';
import { COMUNS } from '../../../src/jogos/tarja-preta/comuns.js';
import { dividir, normalizar, palavrasDe } from '../../../src/jogos/tarja-preta/texto.js';
import { MAX_PALAVRAS_TITULO, chaveDaPagina, conferirPartes, problemasDasDicas, validarFila } from '../../../api/_lib/jogos/tarja-preta/validar-fila.js';
import { buscarArtigos, chaveDeBusca } from './buscar.mjs';
import { lerLinhasFila, validarLinhas } from './csv.mjs';
import { montarTrecho, tituloSemParenteses } from './trecho.mjs';

export const SLUG = 'tarja-preta';
export const CAMINHO_ARTIGOS = `scripts/jogos/${SLUG}/dados/artigos.json`;
export const CAMINHO_RELATORIO_BUSCA = `scripts/jogos/${SLUG}/dados/relatorio-busca.md`;
/**
 * Data (AAAA-MM-DD) a partir da qual o dia da fila leva as 5 dicas, ou null (nenhuma dica entra). TPD-09: o PR de release
 * grava aqui o dia seguinte ao merge na main. Release 1.20.0: merge na main em 2026-12-13, dicas a partir de 2026-12-14.
 * @type {string | null}
 */
export const DICAS_DESDE = '2026-12-14';
const RE_DICAS_DESDE = /^--dicas-desde=(.*)$/;

/** @param {unknown} v @returns {v is string | null} */
const dicasDesdeValida = (v) => v === null || (typeof v === 'string' && diaValido(v));

/** Forma de comparação das palavras, só as que contam para a semelhança (4 letras ou mais). @param {string} p */
const palavraLonga = (p) => p.length >= 4;

/** Palavra normalizada parecida com outra (e diferente dela): uma contém a outra, ou começam pelas mesmas 5 letras. @param {string} a @param {string} b */
function palavrasParecidas(a, b) {
  if (a === b || !palavraLonga(a) || !palavraLonga(b)) return false;
  return a.includes(b) || b.includes(a) || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5));
}

/** @param {string} dica @param {string[]} partes do trecho */
function copiaDoTrecho(dica, partes) {
  const palavras = palavrasDe(dividir(dica)).map(normalizar);
  const trecho = ` ${palavrasDe(partes).map(normalizar).join(' ')} `;
  for (let i = 0; i + 4 <= palavras.length; i++) {
    if (trecho.includes(` ${palavras.slice(i, i + 4).join(' ')} `)) return true;
  }
  return false;
}

/**
 * Monta o dia a partir da linha do CSV e do artigo buscado (TP-01, TP-10): título e trecho já divididos em partes.
 * Problemas vão para `ctx.erros` e `ctx.avisos`, com o número da linha e sem conteúdo.
 * @param {import('./csv.mjs').LinhaTarjaPreta} linha
 * @param {{ erros: string[], avisos: string[] }} ctx
 * @param {Record<string, any>} artigos
 */
export function montarDia(linha, ctx, artigos) {
  const artigo = artigos[chaveDeBusca(linha.pagina)];
  const base = { dia: /** @type {number} */ (linha.dia) };
  if (!artigo) {
    ctx.erros.push(`linha ${linha.numero}, coluna pagina: sem dados da Wikipédia; rode --buscar`);
    return { ...base, titulo: [], partes: [], pagina: '', revid: 0, dataRevisao: '' };
  }
  const trecho = montarTrecho(artigo.extrato);
  if (!trecho.ok) ctx.erros.push(`linha ${linha.numero}, coluna pagina: ${trecho.erro}; troque o artigo`);
  const texto = trecho.ok ? trecho.texto : '';
  const partes = dividir(texto);
  const titulo = dividir(linha.tituloJogo !== '' ? linha.tituloJogo : tituloSemParenteses(String(artigo.titulo)));

  if (trecho.ok) {
    const c = conferirPartes(partes, 'trecho');
    if (c.erros.length) ctx.erros.push(`linha ${linha.numero}, coluna pagina: o trecho tem palavra fora do alfabeto latino ou longa demais, ou separador estranho; troque o artigo`);
  }
  const t = conferirPartes(titulo, 'titulo');
  const palavrasDoTitulo = palavrasDe(titulo);
  if (t.erros.length) ctx.erros.push(`linha ${linha.numero}, coluna titulo_jogo: o título tem palavra fora do alfabeto latino ou longa demais; use titulo_jogo`);
  else if (palavrasDoTitulo.length > MAX_PALAVRAS_TITULO) ctx.erros.push(`linha ${linha.numero}, coluna titulo_jogo: o título passa de ${MAX_PALAVRAS_TITULO} palavras`);
  else if (palavrasDoTitulo.every((p) => COMUNS.has(normalizar(p)))) ctx.erros.push(`linha ${linha.numero}, coluna titulo_jogo: o título só tem palavras comuns`);
  else if (trecho.ok) {
    const noTexto = new Set(palavrasDe(partes).map(normalizar));
    if (palavrasDoTitulo.some((p) => !COMUNS.has(normalizar(p)) && !noTexto.has(normalizar(p)))) {
      ctx.avisos.push(`linha ${linha.numero}, coluna titulo_jogo: palavra do título que não aparece no trecho`);
    }
  }
  conferirDicasDaLinha(linha, titulo, trecho.ok ? partes : [], ctx);
  const dia = { ...base, titulo, partes, pagina: String(artigo.titulo), revid: artigo.revid, dataRevisao: artigo.dataRevisao };
  // Só entra `dicas` quando a linha leva (TPD-09), no fim do objeto: o dia sem dicas sai idêntico ao de antes.
  return linha.levaDicas === true && linha.dicas ? { ...dia, dicas: [...linha.dicas] } : dia;
}

/**
 * Toda dica escrita no CSV é conferida contra o título (erro) e contra o título e o trecho (avisos), entre em fila ou não.
 * @param {import('./csv.mjs').LinhaTarjaPreta} linha
 * @param {string[]} titulo partes do título
 * @param {string[]} partes partes do trecho (vazio se o trecho falhou)
 * @param {{ erros: string[], avisos: string[] }} ctx
 */
function conferirDicasDaLinha(linha, titulo, partes, ctx) {
  if (!linha.dicas) return;
  const doTitulo = palavrasDe(titulo).map(normalizar).filter((f) => !COMUNS.has(f));
  const comPalavraDoTitulo = new Set(problemasDasDicas(linha.dicas, titulo).filter((p) => p.motivo === 'titulo').map((p) => p.numero));
  linha.dicas.forEach((dica, i) => {
    const coluna = `dica${i + 1}`;
    if (comPalavraDoTitulo.has(i + 1)) ctx.erros.push(`linha ${linha.numero}, coluna ${coluna}: tem palavra do título; reescreva sem ela`);
    else if (palavrasDe(dividir(dica)).map(normalizar).some((p) => doTitulo.some((t) => palavrasParecidas(p, t)))) {
      ctx.avisos.push(`linha ${linha.numero}, coluna ${coluna}: palavra parecida com uma do título; confira`);
    }
    if (partes.length && copiaDoTrecho(dica, partes)) ctx.avisos.push(`linha ${linha.numero}, coluna ${coluna}: copia 4 ou mais palavras seguidas do trecho`);
  });
}

/**
 * Linhas do relatório com as 5 dicas da linha e a situação. Só vai para o arquivo.
 * @param {{ dicas: string[], entra: boolean, dicasDesde?: string | null, reserva?: boolean }} info
 */
export function relatorioDasDicas({ dicas, entra, dicasDesde = null, reserva = false }) {
  let situacao = 'entram na fila';
  if (!entra) situacao = reserva ? 'não entram: reserva não vai à fila' : dicasDesde === null ? 'não entram: DICAS_DESDE ainda é null' : 'não entram: antes de DICAS_DESDE';
  return [...dicas.map((d, i) => `Dica ${i + 1}: ${d}`), `Dicas: ${situacao}`];
}

/**
 * Linhas do relatório de um dia: título, página, revisão, palavras e o trecho com o título destacado. Só vai para o arquivo.
 * @param {any} d
 */
export function relatorioDoDia(d) {
  const noTitulo = new Set(palavrasDe(d.titulo).map(normalizar));
  const destacado = d.partes.map((/** @type {string} */ p, /** @type {number} */ i) => (i % 2 === 1 && noTitulo.has(normalizar(p)) ? `**${p}**` : p)).join('').replace(/\n/g, ' ¶ ');
  return [
    `Título do jogo: ${d.titulo.join('')}`,
    `Página: ${d.pagina} (revisão ${d.revid}, de ${d.dataRevisao})`,
    `Palavras do trecho: ${palavrasDe(d.partes).length}`,
    `Trecho: ${destacado}`,
  ];
}

/** DD/MM de uma data AAAA-MM-DD. @param {string} dia */
const ddmm = (dia) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/**
 * O jogo para `executarFilaDiaria`, com os artigos já lidos. `dicasDesde` (padrão: `DICAS_DESDE`) vale só para esta execução.
 * @param {{ artigos: Record<string, any>, hoje: string, dicasDesde?: string | null }} p
 * @returns {import('../fila-base.mjs').JogoDiarioFila}
 */
export function criarJogo({ artigos, hoje, dicasDesde = DICAS_DESDE }) {
  /** Dicas de cada dia do CSV (inclusive as que não entram na fila), para o relatório. @type {Map<number, { dicas: string[], entra: boolean }>} */
  const dicasPorDia = new Map();
  return {
    slug: SLUG,
    titulo: 'Tarja Preta',
    lerCsv: lerLinhasFila,
    validarLinhas: (linhas, ctx) => {
      const r = validarLinhas(/** @type {any} */ (linhas), { modo: ctx.modo, hoje, inicio: ctx.inicio, dicasDesde }, artigos);
      // Reservas não entram na fila, mas o trecho e as dicas delas também são conferidos (como aviso).
      for (const l of /** @type {import('./csv.mjs').LinhaTarjaPreta[]} */ (linhas).filter((x) => x.dia === null)) {
        const aux = { erros: /** @type {string[]} */ ([]), avisos: /** @type {string[]} */ ([]) };
        montarDia({ ...l, dia: 0 }, aux, artigos);
        r.avisos.push(...aux.erros.map((e) => `reserva: ${e}`), ...aux.avisos.map((a) => `reserva: ${a}`));
      }
      return r;
    },
    montarDia: (linha, ctx) => {
      const dia = montarDia(linha, ctx, artigos);
      if (linha.dicas) dicasPorDia.set(linha.dia, { dicas: linha.dicas, entra: linha.levaDicas === true, dicasDesde });
      return dia;
    },
    validarFila,
    itensDoDia: (d) => [`pagina:${chaveDaPagina(d.pagina)}`],
    relatorioDia: (d) => [...relatorioDoDia(d), ...(dicasPorDia.has(d.dia) ? relatorioDasDicas(/** @type {any} */ (dicasPorDia.get(d.dia))) : [])],
    // `--verificar`: registra os dias com dicas (sem conteúdo) e acusa dia futuro que deveria ter dicas e não tem (TPD-12).
    conferirPublicada: async (fila, { hoje: agora, inicio, log }) => {
      /** @type {string[]} */
      const problemas = [];
      const comDicas = fila.dias.filter((/** @type {any} */ d) => Array.isArray(d.dicas));
      if (comDicas.length === 0) log('Dicas: nenhum dia');
      else {
        const primeiro = comDicas[0].dia;
        const ultimo = comDicas[comDicas.length - 1].dia;
        log(`Dicas: do dia ${primeiro} (${ddmm(somarDias(inicio, primeiro - 1))}) ao dia ${ultimo}`);
      }
      if (dicasDesde !== null) {
        for (const d of fila.dias) {
          const data = somarDias(inicio, d.dia - 1);
          if (!Array.isArray(d.dicas) && data >= dicasDesde && diasEntre(agora, data) > 0) problemas.push(`dia ${d.dia}: dia futuro sem dicas (a partir de DICAS_DESDE todo dia leva as 5)`);
        }
      }
      return problemas;
    },
  };
}

/** @param {Record<string, any>} deps @param {ReturnType<typeof criarEntradaESaida>} es */
async function lerArtigos(deps, es) {
  if (deps.lerArtigos) return (await deps.lerArtigos()) ?? {};
  const texto = await es.lerOpcional(CAMINHO_ARTIGOS);
  if (texto === null) return {};
  const json = JSON.parse(texto);
  return json && typeof json === 'object' && !Array.isArray(json) ? json : {};
}

/**
 * `--buscar`: preenche dados/artigos.json. Devolve o código de saída.
 * @param {string[]} argv @param {Record<string, any>} deps
 */
async function executarBusca(argv, deps, atualizar) {
  const args = lerArgs(argv, SLUG);
  const es = criarEntradaESaida(deps);
  const log = deps.log || ((/** @type {string} */ m) => console.log(m));
  const agora = deps.agora || new Date();
  const hoje = diaDeBrasilia(agora.getTime());
  const estreia = deps.estreia === undefined ? ESTREIA_DIARIOS : deps.estreia;
  const fetchFn = deps.fetchFn || fetch;
  const esperar = deps.esperar || ((/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms)));

  const { linhas, erros } = lerLinhasFila(await es.lerArquivo(args.csv));
  const artigos = await lerArtigos(deps, es);
  const modulo = await es.lerModulo(args.saida);
  const inicio = modulo?.inicio ?? estreia;
  // Dia que já foi ao ar não se busca de novo: o texto publicado não pode mudar.
  const foiAoAr = (/** @type {{ dia: number | null }} */ l) => l.dia !== null && inicio !== null && diasEntre(inicio, hoje) >= l.dia - 1;
  const r = await buscarArtigos({
    linhas, artigos, refazer: (l) => atualizar && !foiAoAr(l), fetchFn, esperar, agora: () => agora.toISOString(),
  });
  if (r.novas > 0) await (deps.gravarArtigos ? deps.gravarArtigos(r.artigos) : es.gravarArquivo(CAMINHO_ARTIGOS, `${JSON.stringify(r.artigos, null, 1)}\n`));
  const mensagens = [...erros, ...r.problemas, ...r.mudaram];
  await es.gravarArquivo(deps.relatorioBusca ?? CAMINHO_RELATORIO_BUSCA, `# Relatório da busca — Tarja Preta\n\n${mensagens.length ? mensagens.map((m) => `- ${m}`).join('\n') : 'Sem problemas.'}\n`);
  log(`Busca: ${r.novas} página(s) buscada(s), ${r.jaTinham} já tinha(m) dados, ${r.comProblema} com problema, ${erros.length} erro(s) no CSV.`);
  if (r.mudaram.length) log(`${r.mudaram.length} página(s) com a revisão mudada: leia de novo e refaça o revisado (coluna revid_revisado).`);
  if (r.interrompida) log('✖ A busca parou: a Wikipédia recusou ou está ocupada. Tente mais tarde.');
  if (mensagens.length) log(`As mensagens (com número de linha, sem conteúdo) estão em ${CAMINHO_RELATORIO_BUSCA}.`);
  return r.interrompida || r.comProblema > 0 || r.mudaram.length > 0 || erros.length > 0 ? 1 : 0;
}

/**
 * `--conferir`: valida o CSV inteiro (dias, reservas e dicas) e grava o relatório, sem a chave e sem gravar a fila (TPD-11).
 * O terminal mostra só contagens. Devolve o código de saída.
 * @param {string[]} argv @param {Record<string, any>} deps @param {string | null} dicasDesde
 */
async function executarConferir(argv, deps, dicasDesde) {
  const args = lerArgs(argv, SLUG);
  const log = deps.log || ((/** @type {string} */ m) => console.log(m));
  if (args.verificar || args.forcar) {
    log('✖ --conferir não combina com --verificar nem com --forcar.');
    return 1;
  }
  // O relatório traz dicas e trecho: só pode ir para a pasta de dados, que não vai ao git.
  const pastaDados = resolve(`scripts/jogos/${SLUG}/dados`);
  const caminho = relative(pastaDados, resolve(args.relatorio));
  if (!caminho || caminho.startsWith('..') || isAbsolute(caminho)) {
    log(`✖ --relatorio precisa apontar para dentro de scripts/jogos/${SLUG}/dados/.`);
    return 1;
  }
  const es = criarEntradaESaida(deps);
  const agora = deps.agora || new Date();
  const hoje = diaDeBrasilia(agora.getTime());
  const estreia = deps.estreia === undefined ? ESTREIA_DIARIOS : deps.estreia;
  const modulo = await es.lerModulo(args.saida);
  const inicio = modulo?.inicio ?? estreia;
  const modo = args.rascunho ? 'parcial' : 'final';
  const artigos = await lerArtigos(deps, es);
  const jogo = criarJogo({ artigos, hoje, dicasDesde });

  const { linhas, erros: errosCsv } = jogo.lerCsv(await es.lerArquivo(args.csv));
  const regras = errosCsv.length
    ? { erros: errosCsv, avisos: /** @type {string[]} */ ([]), linhasOrdenadas: /** @type {any[]} */ ([]) }
    : jogo.validarLinhas(linhas, { modo, anoAtual: Number(hoje.slice(0, 4)), inicio, hoje, chavesExemplo: [] });
  const erros = [...regras.erros];
  const avisos = [...regras.avisos];

  /** @type {any[]} */
  const dias = [];
  /** @type {string[]} */
  const secaoReservas = [];
  if (errosCsv.length === 0) {
    for (const linha of regras.linhasOrdenadas) {
      const ctx = { chave: '', slug: SLUG, erros: /** @type {string[]} */ ([]), avisos: /** @type {string[]} */ ([]) };
      dias.push(await jogo.montarDia(linha, ctx));
      erros.push(...ctx.erros.map((e) => `dia ${linha.dia}: ${e}`));
      avisos.push(...ctx.avisos.map((a) => `dia ${linha.dia}: ${a}`));
    }
    const fila = { versao: 1, jogo: SLUG, geradoEm: agora.toISOString(), rascunho: args.rascunho, dias };
    const valida = jogo.validarFila(fila, { modo });
    if (!valida.ok) erros.push(...valida.erros.map((e) => `fila gerada: ${e}`));
    for (const l of /** @type {import('./csv.mjs').LinhaTarjaPreta[]} */ (linhas).filter((x) => x.dia === null)) {
      const ctx = { erros: /** @type {string[]} */ ([]), avisos: /** @type {string[]} */ ([]) };
      const d = montarDia({ ...l, dia: 0 }, ctx, artigos);
      secaoReservas.push(`### Reserva · linha ${l.numero}`, '', ...[...relatorioDoDia(d), ...(l.dicas ? relatorioDasDicas({ dicas: l.dicas, entra: false, reserva: true }) : [])].map((x) => `- ${x}`), '');
    }
  }
  const relatorio = montarRelatorio({ jogo, dias, erros, avisos, modo, agora, inicio });
  await es.gravarArquivo(args.relatorio, secaoReservas.length ? `${relatorio}\n## Reservas\n\n${secaoReservas.join('\n')}` : relatorio);

  const reservas = linhas.filter((l) => l.dia === null).length;
  const comDicas = dias.filter((d) => Array.isArray(d.dicas)).length;
  log(`Conferência: ${dias.length} dia(s), ${reservas} reserva(s), ${comDicas} dia(s) com dicas que entram na fila, ${erros.length} erro(s), ${avisos.length} aviso(s).`);
  log(`Relatório: ${args.relatorio}`);
  return erros.length ? 1 : 0;
}

/**
 * @param {string[]} argv @param {Record<string, any>} [deps]
 * @returns {Promise<number>}
 */
export async function executar(argv, deps = {}) {
  const buscar = argv.includes('--buscar');
  const atualizar = argv.includes('--atualizar');
  const conferir = argv.includes('--conferir');
  const simulada = argv.find((a) => RE_DICAS_DESDE.test(a));
  const resto = argv.filter((a) => a !== '--buscar' && a !== '--atualizar' && a !== '--conferir' && a !== simulada);
  const log = deps.log || ((/** @type {string} */ m) => console.log(m));
  if (atualizar && !buscar) {
    log('✖ --atualizar só vale junto com --buscar.');
    return 1;
  }
  if (simulada !== undefined && !conferir) {
    log('✖ --dicas-desde só vale junto com --conferir.');
    return 1;
  }
  if (conferir && buscar) {
    log('✖ --conferir não combina com --buscar.');
    return 1;
  }
  const dicasDesde = simulada !== undefined ? /** @type {RegExpExecArray} */ (RE_DICAS_DESDE.exec(simulada))[1] : (deps.dicasDesde === undefined ? DICAS_DESDE : deps.dicasDesde);
  if (!dicasDesdeValida(dicasDesde)) {
    log(simulada !== undefined ? '✖ --dicas-desde precisa ser uma data AAAA-MM-DD.' : '✖ DICAS_DESDE precisa ser null ou uma data AAAA-MM-DD.');
    return 1;
  }
  if (buscar) return executarBusca(resto, deps, atualizar);
  if (conferir) return executarConferir(resto, deps, dicasDesde);
  const es = criarEntradaESaida(deps);
  const hoje = diaDeBrasilia((deps.agora || new Date()).getTime());
  return executarFilaDiaria(resto, criarJogo({ artigos: await lerArtigos(deps, es), hoje, dicasDesde }), deps);
}
