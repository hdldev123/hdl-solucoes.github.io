#!/usr/bin/env node
// Pipeline do catálogo do Disco de Ouro (docs/jogos/PLANO.md §5, C1; tarefas T2.15 e T2.16).
//
//   CSV (curadoria) → validação → busca no Deezer → relatorio.md → catalogo.v1.json
//
// Uso:
//   npm run jogos:catalogo                          catálogo final: 57 anos × 10, tudo revisado e com prévia
//   npm run jogos:catalogo -- --parcial             aceita só alguns anos (cada um com 10)
//   npm run jogos:catalogo -- --rascunho            aceita linhas não revisadas e sem prévia; marca "rascunho": true
//   npm run jogos:catalogo -- --entrada=<csv> --saida=<json> --relatorio=<md>
//   npm run jogos:catalogo -- --verificar           confere se as faixas do JSON publicado ainda têm prévia
//
// Nunca baixa áudio: guarda só o id da faixa no Deezer e a URL da capa.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  ANOS, ANO_FINAL, ANO_INICIAL, DURACAO_MIN, DURACAO_PADRAO, DURACAO_PREVIA, EDICAO, GENEROS, INICIO_PADRAO, JOGO, OPCOES_POR_ANO,
  VERSAO_CATALOGO, anoValido, chaveTituloArtista, idDaMusica, linkDeezer, validarCatalogo,
} from '../../../src/jogos/disco-de-ouro/contrato.js';
import { lerCsv } from './csv.mjs';
import { criarClienteDeezer, faixaExplicita, temPrevia } from './deezer.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const PADRAO = {
  entrada: 'scripts/jogos/disco-de-ouro/dados/catalogo.csv',
  saida: 'public/jogos/disco-de-ouro/catalogo.v1.json',
  relatorio: 'scripts/jogos/disco-de-ouro/dados/relatorio.md',
};
export const COLUNAS = ['ano', 'titulo', 'artista', 'genero', 'deezer_id', 'inicio', 'fonte', 'revisado'];

/** @param {string[]} argv */
export function lerArgs(argv) {
  const args = { ...PADRAO, parcial: false, rascunho: false, verificar: false, relatorioDado: false };
  for (const a of argv) {
    if (a === '--parcial') args.parcial = true;
    else if (a === '--rascunho') {
      args.rascunho = true;
      args.parcial = true;
    } else if (a === '--verificar') args.verificar = true;
    else {
      const m = /^--(entrada|saida|relatorio)=(.+)$/.exec(a);
      if (!m) throw new Error(`argumento desconhecido: ${a}`);
      args[m[1]] = m[2];
      if (m[1] === 'relatorio') args.relatorioDado = true;
    }
  }
  return args;
}

/**
 * Valida as linhas do CSV (sem rede). Devolve as linhas normalizadas e os erros por linha.
 * @param {ReturnType<typeof lerCsv>} csv
 * @param {{ parcial: boolean, rascunho: boolean }} modo
 */
export function validarLinhas(csv, { parcial, rascunho }) {
  /** @type {string[]} */
  const erros = [];
  const faltando = COLUNAS.filter((c) => !csv.cabecalho.includes(c));
  if (faltando.length) return { linhas: [], erros: [`colunas faltando no cabeçalho: ${faltando.join(', ')}`] };

  const linhas = [];
  const pares = new Map();
  for (const { numero, valores: v } of csv.linhas) {
    const erro = (msg) => erros.push(`linha ${numero}: ${msg}`);
    const ano = Number(v.ano.trim());
    const titulo = v.titulo.trim();
    const artista = v.artista.trim();
    const genero = v.genero.trim();
    const deezerTxt = v.deezer_id.trim();
    const inicioTxt = v.inicio.trim();
    const fonte = v.fonte.trim();
    const revisado = v.revisado.trim().toLowerCase();

    if (!/^\d{4}$/.test(v.ano.trim()) || !anoValido(ano)) erro(`ano "${v.ano}" fora de ${ANO_INICIAL}–${ANO_FINAL}`);
    if (!titulo || titulo.length > 120) erro('título vazio ou com mais de 120 caracteres');
    if (!artista || artista.length > 120) erro('artista vazio ou com mais de 120 caracteres');
    if (!Object.hasOwn(GENEROS, genero)) erro(`gênero "${genero}" fora da lista (${Object.keys(GENEROS).join(', ')})`);
    if (deezerTxt && !/^\d{1,15}$/.test(deezerTxt)) erro(`deezer_id "${deezerTxt}" não é número`);
    const inicio = inicioTxt === '' ? INICIO_PADRAO : Number(inicioTxt);
    if (!Number.isInteger(inicio) || inicio < 0 || inicio > DURACAO_PREVIA - DURACAO_MIN) {
      erro(`inicio "${inicioTxt}" deve ser inteiro de 0 a ${DURACAO_PREVIA - DURACAO_MIN}`);
    }
    if (!/^https?:\/\/\S+$/.test(fonte)) erro('fonte deve ser um link (http ou https) que mostre o ano da gravação original');
    if (revisado !== 'sim' && revisado !== 'nao') erro(`revisado deve ser "sim" ou "nao" (veio "${v.revisado}")`);
    else if (revisado === 'nao' && !rascunho) erro('linha não revisada: revise e marque revisado=sim, ou rode com --rascunho');

    if (titulo && artista) {
      const par = chaveTituloArtista(titulo, artista);
      if (pares.has(par)) erro(`mesma música da linha ${pares.get(par)}`);
      else pares.set(par, numero);
    }
    linhas.push({
      numero, ano, titulo, artista, genero, fonte, revisado: revisado === 'sim',
      deezerId: deezerTxt ? Number(deezerTxt) : null, inicio,
    });
  }

  const porAno = new Map();
  for (const l of linhas) porAno.set(l.ano, (porAno.get(l.ano) || 0) + 1);
  for (const [ano, n] of porAno) {
    if (anoValido(ano) && n !== OPCOES_POR_ANO && !rascunho) erros.push(`${ano}: tem ${n} músicas, precisa de ${OPCOES_POR_ANO}`);
  }
  if (!parcial) {
    const semAno = ANOS.filter((a) => !porAno.has(a));
    if (semAno.length) erros.push(`faltam anos: ${semAno.join(', ')} (use --parcial para gerar só alguns)`);
  }
  return { linhas, erros };
}

/**
 * Ids de um catálogo já publicado, por ano + título + artista.
 * @param {any} catalogo @returns {Map<string, string>}
 */
export function idsDoCatalogo(catalogo) {
  const ids = new Map();
  for (const [ano, musicas] of Object.entries(catalogo?.anos || {})) {
    for (const m of Array.isArray(musicas) ? musicas : []) {
      if (m?.id && m.titulo && m.artista) ids.set(`${ano}|${chaveTituloArtista(m.titulo, m.artista)}`, m.id);
    }
  }
  return ids;
}

/**
 * Monta o catálogo (C1) a partir das linhas resolvidas. Música já publicada mantém o id; música nova
 * recebe song-<ano>-<título> e, se esse id já existir (ou já tiver existido), o sufixo do artista.
 * @param {Array<{ linha: any, r: any }>} resolvidas
 * @param {{ rascunho: boolean, agora: Date, idsPublicados?: Map<string, string> }} opcoes
 */
export function montarCatalogo(resolvidas, { rascunho, agora, idsPublicados = new Map() }) {
  const anos = {};
  const usados = new Set(idsPublicados.values());
  const ordenadas = [...resolvidas].sort((a, b) => a.linha.ano - b.linha.ano || a.linha.numero - b.linha.numero);
  const idDe = new Map();
  for (const { linha } of ordenadas) {
    const publicado = idsPublicados.get(`${linha.ano}|${chaveTituloArtista(linha.titulo, linha.artista)}`);
    if (publicado) idDe.set(linha, publicado);
  }
  for (const { linha, r } of ordenadas) {
    let id = idDe.get(linha);
    if (!id) {
      id = idDaMusica(linha.ano, linha.titulo);
      if (usados.has(id)) id = idDaMusica(linha.ano, linha.titulo, linha.artista);
      for (let n = 2; usados.has(id); n++) id = `${idDaMusica(linha.ano, linha.titulo, linha.artista)}-${n}`;
      usados.add(id);
    }
    const duracao = Math.min(DURACAO_PADRAO, DURACAO_PREVIA - linha.inicio);
    (anos[String(linha.ano)] ||= []).push({
      id,
      titulo: linha.titulo,
      artista: linha.artista,
      genero: linha.genero,
      audio: r?.previa ? { fonte: 'deezer', deezerId: r.deezerId, inicio: linha.inicio, duracao } : null,
      capa: r?.capa ?? null,
    });
  }
  /** @type {import('../../../src/jogos/disco-de-ouro/contrato.js').Catalogo} */
  const catalogo = { versao: VERSAO_CATALOGO, jogo: JOGO, edicao: EDICAO, geradoEm: agora.toISOString(), anos };
  if (rascunho) catalogo.rascunho = true;
  return catalogo;
}

const celula = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

const MOTIVO = { sem_previa: 'sem prévia no Deezer', explicita: 'letra explícita sem versão limpa no Deezer' };

/**
 * Relatório em Markdown para o revisor.
 * @param {Array<{ linha: any, r: any }>} resolvidas
 * @param {{ errosValidacao: string[], errosCatalogo: string[], modo: string, agora: Date, chamadas: number }} info
 */
export function montarRelatorio(resolvidas, { errosValidacao, errosCatalogo, modo, agora, chamadas }) {
  const total = resolvidas.length;
  const conta = (f) => resolvidas.filter(f).length;
  const ok = conta(({ r }) => r?.situacao === 'ok' && !r.avisos.some((a) => a !== 'sem prévia no Deezer' && !/outra\(s\) versão/.test(a)));
  const semPrevia = conta(({ r }) => r?.situacao === 'sem_previa');
  const naoAchadas = conta(({ r }) => r?.situacao === 'nao_encontrada');
  const explicitas = conta(({ r }) => r?.situacao === 'explicita');
  const naoRevisadas = conta(({ linha }) => !linha.revisado);
  const linhas = [
    '# Relatório do catálogo — Disco de Ouro',
    '',
    `Gerado em ${agora.toISOString()} · modo ${modo} · ${total} linhas · ${chamadas} chamadas à API do Deezer`,
    '',
    '| Situação | Linhas |',
    '|---|---|',
    `| Sem aviso | ${ok} |`,
    `| Com aviso para o revisor | ${total - ok - semPrevia - naoAchadas - explicitas} |`,
    `| Sem prévia no Deezer | ${semPrevia} |`,
    `| Letra explícita sem versão limpa | ${explicitas} |`,
    `| Não encontradas no Deezer | ${naoAchadas} |`,
    `| Ainda não revisadas (revisado=nao) | ${naoRevisadas} |`,
    '',
  ];
  const erros = [...errosValidacao, ...errosCatalogo];
  if (erros.length) {
    linhas.push('## Erros que impedem o catálogo', '', ...erros.map((e) => `- ${e}`), '');
  }
  const comAviso = resolvidas.filter(({ r }) => r && (r.situacao !== 'ok' || r.avisos.length));
  if (comAviso.length) {
    linhas.push(
      '## Para o revisor',
      '',
      'Para trocar a versão escolhida, cole o id certo na coluna `deezer_id` do CSV e rode de novo.',
      '',
      '| Linha | Ano | Música | Situação | Faixa no Deezer | Álbum | Avisos |',
      '|---|---|---|---|---|---|---|',
    );
    for (const { linha, r } of comAviso) {
      const faixa = r.deezerId ? `[${celula(r.tituloDeezer)} — ${celula(r.artistaDeezer)}](${linkDeezer(r.deezerId)}) (\`${r.deezerId}\`)` : '—';
      const album = r.album ? `${celula(r.album)}${r.anoAlbum ? ` (${r.anoAlbum})` : ''}` : '—';
      linhas.push(`| ${linha.numero} | ${linha.ano} | ${celula(linha.titulo)} — ${celula(linha.artista)} | ${r.situacao} | ${faixa} | ${album} | ${celula(r.avisos.join('; '))} |`);
    }
    linhas.push('');
  }
  return linhas.join('\n');
}

/**
 * Executa o pipeline. deps (testes): { fetchFn, lerArquivo, gravarArquivo, agora, log, esperarFn }.
 * @returns {Promise<number>} código de saída
 */
export async function executar(argv, deps = {}) {
  const lerArquivo = deps.lerArquivo || ((p) => readFile(resolve(RAIZ, p), 'utf8'));
  const gravarArquivo = deps.gravarArquivo || (async (p, conteudo) => {
    const caminho = resolve(RAIZ, p);
    await mkdir(dirname(caminho), { recursive: true });
    await writeFile(caminho, conteudo, 'utf8');
  });
  const log = deps.log || ((m) => console.log(m));
  const agora = deps.agora || new Date();
  const args = lerArgs(argv);
  const deezer = criarClienteDeezer({ fetchFn: deps.fetchFn, esperarFn: deps.esperarFn, intervaloMs: deps.intervaloMs });

  if (args.verificar) {
    // A verificação tem relatório próprio, para não apagar o da curadoria.
    const relatorio = args.relatorioDado ? args.relatorio : 'scripts/jogos/disco-de-ouro/dados/verificacao.md';
    return verificar({ ...args, relatorio }, { lerArquivo, gravarArquivo, log, agora, deezer });
  }

  const csv = lerCsv(await lerArquivo(args.entrada));
  const { linhas, erros: errosValidacao } = validarLinhas(csv, args);
  if (errosValidacao.length) {
    // CSV com erro para aqui, antes de gastar chamadas no Deezer.
    const modo = args.rascunho ? 'rascunho' : args.parcial ? 'parcial' : 'final';
    await gravarArquivo(args.relatorio, montarRelatorio([], { errosValidacao, errosCatalogo: [], modo, agora, chamadas: 0 }));
    errosValidacao.slice(0, 20).forEach((e) => log(`✖ ${e}`));
    log(`Catálogo NÃO gerado. Corrija o CSV (relatório: ${args.relatorio}).`);
    return 1;
  }
  // Ids já publicados não mudam (os votos apontam para eles): lê o catálogo atual, se houver.
  let idsPublicados = new Map();
  try {
    idsPublicados = idsDoCatalogo(JSON.parse(await lerArquivo(args.saida)));
  } catch {
    idsPublicados = new Map();
  }

  const resolvidas = [];
  for (const linha of linhas) {
    let r;
    try {
      r = await deezer.resolver(linha);
    } catch (erro) {
      r = { situacao: 'nao_encontrada', avisos: [`erro ao consultar o Deezer: ${erro.message}`] };
    }
    resolvidas.push({ linha, r });
    if (resolvidas.length % 10 === 0) log(`… ${resolvidas.length}/${linhas.length}`);
  }

  const errosCatalogo = [];
  if (!args.rascunho) {
    for (const { linha, r } of resolvidas) {
      if (r.situacao !== 'ok') errosCatalogo.push(`linha ${linha.numero} (${linha.titulo}): ${MOTIVO[r.situacao] ?? 'não encontrada no Deezer'}`);
    }
  }
  const catalogo = montarCatalogo(resolvidas, { rascunho: args.rascunho, agora, idsPublicados });
  const v = validarCatalogo(catalogo, { modo: args.parcial ? 'parcial' : 'final' });
  if (!args.rascunho) errosCatalogo.push(...v.erros);

  const modo = args.rascunho ? 'rascunho' : args.parcial ? 'parcial' : 'final';
  await gravarArquivo(args.relatorio, montarRelatorio(resolvidas, { errosValidacao, errosCatalogo, modo, agora, chamadas: deezer.chamadas }));
  log(`Relatório: ${args.relatorio}`);

  if (errosCatalogo.length) {
    errosCatalogo.slice(0, 20).forEach((e) => log(`✖ ${e}`));
    log('Catálogo NÃO gerado. Veja o relatório.');
    return 1;
  }
  await gravarArquivo(args.saida, `${JSON.stringify(catalogo, null, 2)}\n`);
  log(`Catálogo (${modo}): ${args.saida} · ${resolvidas.length} músicas`);
  return 0;
}

async function verificar(args, { lerArquivo, gravarArquivo, log, agora, deezer }) {
  const catalogo = JSON.parse(await lerArquivo(args.saida));
  const problemas = [];
  let conferidas = 0;
  for (const [ano, musicas] of Object.entries(catalogo.anos)) {
    for (const m of musicas) {
      if (!m.audio) continue;
      conferidas++;
      let f;
      try {
        f = await deezer.faixa(m.audio.deezerId);
      } catch (erro) {
        problemas.push(`${ano} · ${m.titulo} — ${m.artista}: não deu para consultar o Deezer (${erro.message}); rode de novo`);
        continue;
      }
      if (!f) problemas.push(`${ano} · ${m.titulo} — ${m.artista}: faixa ${m.audio.deezerId} não existe mais no Deezer`);
      else if (!temPrevia(f)) problemas.push(`${ano} · ${m.titulo} — ${m.artista}: faixa ${m.audio.deezerId} sem prévia`);
      else if (faixaExplicita(f)) problemas.push(`${ano} · ${m.titulo} — ${m.artista}: faixa ${m.audio.deezerId} passou a ter letra explícita no Deezer; use a versão limpa ou troque a música`);
    }
  }
  const texto = [
    '# Verificação do catálogo publicado — Disco de Ouro',
    '',
    `Em ${agora.toISOString()} · ${conferidas} faixas conferidas · ${problemas.length} com problema`,
    '',
    ...(problemas.length ? problemas.map((p) => `- ${p}`) : ['Todas as faixas conferidas têm prévia e nenhuma tem letra explícita.']),
    '',
  ].join('\n');
  await gravarArquivo(args.relatorio, texto);
  log(`Verificação: ${problemas.length} problema(s). Relatório: ${args.relatorio}`);
  return problemas.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  executar(process.argv.slice(2)).then((codigo) => { process.exitCode = codigo; }, (erro) => {
    console.error(erro);
    process.exitCode = 1;
  });
}
