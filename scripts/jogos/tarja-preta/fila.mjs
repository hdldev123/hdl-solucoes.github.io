// Gancho da fila da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 6):
//   CSV (curadoria) + artigos.json (busca na Wikipédia) → regras → fila → relatório → api/_lib/jogos/tarja-preta/fila.gerada.js (cifrado)
// Uso: npm run jogos:fila -- tarja-preta [--buscar [--atualizar]] [--rascunho] [--verificar] [--csv=] [--saida=] [--relatorio=] [--forcar]
//   --buscar            busca na Wikipédia as páginas do CSV que ainda não estão em dados/artigos.json (1 pedido por vez) e sai
//   --buscar --atualizar  busca de novo as páginas dos dias que ainda não foram ao ar
// O terminal mostra só contagens (D-28). O CSV, o artigos.json e os relatórios ficam em dados/, fora do git.
import { executarFilaDiaria, criarEntradaESaida, lerArgs } from '../fila-base.mjs';
import { diaDeBrasilia, diasEntre } from '../../../src/jogos/diario/dia.js';
import { ESTREIA_DIARIOS } from '../../../src/jogos/diario/estreia.js';
import { COMUNS } from '../../../src/jogos/tarja-preta/comuns.js';
import { dividir, normalizar, palavrasDe } from '../../../src/jogos/tarja-preta/texto.js';
import { MAX_PALAVRAS_TITULO, chaveDaPagina, conferirPartes, validarFila } from '../../../api/_lib/jogos/tarja-preta/validar-fila.js';
import { buscarArtigos, chaveDeBusca } from './buscar.mjs';
import { lerLinhasFila, validarLinhas } from './csv.mjs';
import { montarTrecho, tituloSemParenteses } from './trecho.mjs';

export const SLUG = 'tarja-preta';
export const CAMINHO_ARTIGOS = `scripts/jogos/${SLUG}/dados/artigos.json`;
export const CAMINHO_RELATORIO_BUSCA = `scripts/jogos/${SLUG}/dados/relatorio-busca.md`;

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
  return { ...base, titulo, partes, pagina: String(artigo.titulo), revid: artigo.revid, dataRevisao: artigo.dataRevisao };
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

/**
 * O jogo para `executarFilaDiaria`, com os artigos já lidos.
 * @param {{ artigos: Record<string, any>, hoje: string }} p
 * @returns {import('../fila-base.mjs').JogoDiarioFila}
 */
export function criarJogo({ artigos, hoje }) {
  return {
    slug: SLUG,
    titulo: 'Tarja Preta',
    lerCsv: lerLinhasFila,
    validarLinhas: (linhas, ctx) => {
      const r = validarLinhas(/** @type {any} */ (linhas), { modo: ctx.modo, hoje }, artigos);
      // Reservas não entram na fila, mas o trecho delas também é conferido (como aviso).
      for (const l of /** @type {import('./csv.mjs').LinhaTarjaPreta[]} */ (linhas).filter((x) => x.dia === null)) {
        const aux = { erros: /** @type {string[]} */ ([]), avisos: /** @type {string[]} */ ([]) };
        montarDia({ ...l, dia: 0 }, aux, artigos);
        r.avisos.push(...aux.erros.map((e) => `reserva: ${e}`));
      }
      return r;
    },
    montarDia: (linha, ctx) => montarDia(linha, ctx, artigos),
    validarFila,
    itensDoDia: (d) => [`pagina:${chaveDaPagina(d.pagina)}`],
    relatorioDia: relatorioDoDia,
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
 * @param {string[]} argv @param {Record<string, any>} [deps]
 * @returns {Promise<number>}
 */
export async function executar(argv, deps = {}) {
  const buscar = argv.includes('--buscar');
  const atualizar = argv.includes('--atualizar');
  const resto = argv.filter((a) => a !== '--buscar' && a !== '--atualizar');
  const log = deps.log || ((/** @type {string} */ m) => console.log(m));
  if (atualizar && !buscar) {
    log('✖ --atualizar só vale junto com --buscar.');
    return 1;
  }
  if (buscar) return executarBusca(resto, deps, atualizar);
  const es = criarEntradaESaida(deps);
  const hoje = diaDeBrasilia((deps.agora || new Date()).getTime());
  return executarFilaDiaria(resto, criarJogo({ artigos: await lerArtigos(deps, es), hoje }), deps);
}
