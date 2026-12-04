#!/usr/bin/env node
// Script da fila do Primeiro Acorde (docs/jogos/primeiro-acorde/PLANO.md, seção 4.4 e tarefa B).
//
//   CSV (curadoria) → regras → Deezer → relatório → api/_lib/jogos/primeiro-acorde/fila.gerada.js (cifrado)
//
// Uso (npm run jogos:primeiro-acorde -- <opções>):
//   (sem opção)               modo final: 30 dias ou mais, tudo revisado, com deezer_id
//   --rascunho                aceita revisado=nao, deezer_id vazio e menos de 30 dias; marca "rascunho": true
//   --inicio=AAAA-MM-DD       data do dia 1; sem ela, mantém a do módulo atual
//   --csv= --saida= --relatorio=
//   --sem-distratores         não busca os distratores no Deezer
//   --forcar                  libera a mudança de dia já publicado (PA-D21)
//   --verificar               confere no Deezer os dias de hoje em diante da fila publicada
//   --ouvir=N                 imprime uma URL nova da prévia do dia N com #t=inicio,inicio+8
//   --gerar-chave             grava PRIMEIRO_ACORDE_CHAVE no .env.local, sem mostrar o valor
//
// A fila só é gravada cifrada, com a chave PRIMEIRO_ACORDE_CHAVE (o repositório é público).
// Nunca baixa áudio: só lê metadados e imprime URLs.
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { chaveTituloArtista, linkDeezer } from '../../../src/jogos/disco-de-ouro/contrato.js';
import {
  ETAPAS, ULTIMA_ETAPA, JOGO, VERSAO_FILA, diaDeBrasilia, diaValido, diasEntre, somarDias,
} from '../../../src/jogos/primeiro-acorde/contrato.js';
import { chaveValida, cifrar, decifrar, gerarChave } from '../../../api/_lib/jogos/primeiro-acorde/cifra.js';
import { validarFila, validarModuloFila } from '../../../api/_lib/jogos/primeiro-acorde/validar-fila.js';
import { criarClienteDeezer, pontuar } from '../disco-de-ouro/deezer.mjs';
import { lerLinhasFila, validarLinhas } from './csv-fila.mjs';
import { ordenarOpcoes } from './ordem.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const PADRAO = {
  csv: 'scripts/jogos/primeiro-acorde/dados/fila.csv',
  saida: 'api/_lib/jogos/primeiro-acorde/fila.gerada.js',
  relatorio: 'scripts/jogos/primeiro-acorde/dados/relatorio.md',
};
const VARIAVEL_CHAVE = 'PRIMEIRO_ACORDE_CHAVE';
const ARQUIVO_ENV = '.env.local';
const RE_VARIAVEL_NO_ENV = new RegExp(`^\\s*(?:export\\s+)?${VARIAVEL_CHAVE}\\s*=`, 'm');
const FIM_DO_TRECHO = ETAPAS[ULTIMA_ETAPA];
const FUSO_RELATORIO_MS = -3 * 60 * 60 * 1000;

/** @param {string[]} argv */
export function lerArgs(argv) {
  const args = {
    ...PADRAO, rascunho: false, inicio: null, semDistratores: false, forcar: false, verificar: false, ouvir: null, gerarChave: false,
  };
  for (const a of argv) {
    let m;
    if (a === '--rascunho') args.rascunho = true;
    else if (a === '--sem-distratores') args.semDistratores = true;
    else if (a === '--forcar') args.forcar = true;
    else if (a === '--verificar') args.verificar = true;
    else if (a === '--gerar-chave') args.gerarChave = true;
    else if ((m = /^--ouvir=(\d+)$/.exec(a))) args.ouvir = Number(m[1]);
    else if ((m = /^--(csv|saida|relatorio|inicio)=(.+)$/.exec(a))) args[m[1]] = m[2];
    else throw new Error(`argumento desconhecido: ${a}`);
  }
  return args;
}

/**
 * Dias já publicados (data <= hoje) que mudaram entre a fila publicada e a nova. Ignora a capa.
 * @param {any} antiga fila publicada (decifrada)
 * @param {any} nova fila gerada agora
 * @param {string} inicioAntigo
 * @param {string} hoje
 * @returns {number[]}
 */
export function diasPublicadosAlterados(antiga, nova, inicioAntigo, hoje) {
  const forma = (/** @type {any} */ d) => (d ? JSON.stringify({ opcoes: d.opcoes, correta: d.correta, resposta: { ...d.resposta, capa: undefined } }) : null);
  /** @type {number[]} */
  const alterados = [];
  for (const d of antiga?.dias ?? []) {
    if (diasEntre(inicioAntigo, hoje) < d.dia - 1) continue; // ainda não foi ao ar
    if (forma(d) !== forma(nova?.dias?.[d.dia - 1])) alterados.push(d.dia);
  }
  return alterados;
}

const celula = (/** @type {unknown} */ s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const rotuloData = (/** @type {string | null} */ inicio, /** @type {number} */ dia) => (inicio ? somarDias(inicio, dia - 1) : 'sem data');

/** Módulo gerado, como texto JS (seção 4.4.2). @param {import('../../../src/jogos/primeiro-acorde/contrato.js').ModuloFilaCifrado} m */
export function moduloComoTexto(m) {
  return [
    '// Gerado por scripts/jogos/primeiro-acorde/fila.mjs. Não edite à mão, exceto `inicio` (AAAA-MM-DD ou null).',
    '// A fila vai cifrada (AES-256-GCM, chave PRIMEIRO_ACORDE_CHAVE) porque o repositório é público.',
    "/** @type {import('../../../../src/jogos/primeiro-acorde/contrato.js').ModuloFila} */",
    'export default {',
    '  versao: 1,',
    "  formato: 'cifrado',",
    `  inicio: ${m.inicio === null ? 'null' : `'${m.inicio}'`},`,
    `  geradoEm: '${m.geradoEm}',`,
    `  totalDias: ${m.totalDias},`,
    `  cifra: { iv: '${m.cifra.iv}', tag: '${m.cifra.tag}', dados: '${m.cifra.dados}' },`,
    '};',
    '',
  ].join('\n');
}

/**
 * Relatório em Markdown para a curadoria (fica fora do git).
 * @param {{
 *   dias: any[], erros: string[], avisos: string[], modo: string, agora: Date, chamadas: number, inicio: string | null
 * }} info
 */
export function montarRelatorio({ dias, erros, avisos, modo, agora, chamadas, inicio }) {
  const hora = new Date(agora.getTime() + FUSO_RELATORIO_MS).toISOString().slice(11, 16);
  const linhas = [
    '# Relatório da fila — Primeiro Acorde',
    '',
    `Gerado em ${agora.toISOString()} · modo ${modo} · ${dias.length} dias · ${chamadas} chamadas à API do Deezer · início ${inicio ?? 'não definido'}`,
    '',
  ];
  if (erros.length) linhas.push('## Erros que impedem a fila', '', ...erros.map((e) => `- ${e}`), '');
  if (avisos.length) linhas.push('## Avisos', '', ...avisos.map((a) => `- ${a}`), '');
  if (dias.length) {
    linhas.push('## Dias', '');
    for (const d of dias) {
      const { linha: l, r, trk } = d;
      linhas.push(`### Dia ${l.dia} · ${rotuloData(inicio, l.dia)}`, '');
      linhas.push(`- Origem ${l.origem} · idioma ${l.idioma} · estilo ${l.estilo} · ano ${l.ano}`);
      const id = r?.deezerId ?? l.deezerId;
      const sugerido = l.deezerId === null && id ? ' (sugerido pela busca: confirme e cole em `deezer_id`)' : '';
      linhas.push(`- Resposta: ${celula(l.titulo)} — ${celula(l.artista)}${id ? ` · [Deezer](${linkDeezer(id)}) · deezer_id \`${id}\`${sugerido}` : ''}${trk?.rank ? ` · rank ${trk.rank}` : ''}`);
      if (r?.tituloDeezer) linhas.push(`- No Deezer: ${celula(r.tituloDeezer)} — ${celula(r.artistaDeezer)} · álbum ${celula(r.album)}${r.anoAlbum ? ` (${r.anoAlbum})` : ''}`);
      if (trk?.preview) {
        linhas.push(`- Prévia (vale cerca de 15 min, gerada às ${hora} BRT): ${trk.preview}#t=${l.inicio},${l.inicio + FIM_DO_TRECHO}`);
      }
      linhas.push(`- Início ${l.inicio} s · anotação: ${l.anotacao || '—'}`);
      linhas.push(`- Distratores: ${l.distratores.map((x) => `${celula(x.titulo)} — ${celula(x.artista)} (${x.ano})`).join(' · ')}`);
      const avisosDia = [...(d.avisos ?? [])];
      if (avisosDia.length) linhas.push(`- Avisos: ${avisosDia.map(celula).join('; ')}`);
      linhas.push('');
    }
    const conta = (/** @type {(x: any) => string | number} */ f) => {
      /** @type {Map<string | number, number>} */
      const m = new Map();
      for (const { linha } of dias) m.set(f(linha), (m.get(f(linha)) || 0) + 1);
      return [...m].sort((a, b) => String(a[0]).localeCompare(String(b[0]))).map(([k, n]) => `${k}: ${n}`).join(' · ');
    };
    linhas.push('## Resumo', '', `- Origem: ${conta((l) => l.origem)}`, `- Anos: ${conta((l) => l.ano)}`, `- Estilos: ${conta((l) => l.estilo)}`, `- Idiomas: ${conta((l) => l.idioma)}`, '');
  }
  return linhas.join('\n');
}

/**
 * Grava PRIMEIRO_ACORDE_CHAVE no .env.local sem imprimir o valor.
 * @param {{ arquivoEnv: string, lerOpcional: (p: string) => Promise<string | null>, acrescentar: (p: string, t: string) => Promise<void>, log: (m: string) => void }} deps
 */
async function gerarChaveNoEnv({ arquivoEnv, lerOpcional, acrescentar, log }) {
  const atual = await lerOpcional(arquivoEnv);
  if (atual !== null && RE_VARIAVEL_NO_ENV.test(atual)) {
    log(`Já existe ${VARIAVEL_CHAVE} no ${ARQUIVO_ENV}; apague a linha se quiser outra chave (a fila publicada precisará ser regenerada).`);
    return 1;
  }
  const separador = atual && !atual.endsWith('\n') ? '\n' : '';
  await acrescentar(arquivoEnv, `${separador}${VARIAVEL_CHAVE}=${gerarChave()}\n`);
  log(`Chave gravada em ${ARQUIVO_ENV}. Copie o valor para a Vercel (Production e Preview; a Preview serve para testar na staging).`);
  return 0;
}

/**
 * Executa o script. deps (testes): { fetchFn, env, lerArquivo, lerOpcional, lerModulo, gravarArquivo, acrescentar, arquivoEnv, agora, log, esperarFn, intervaloMs }.
 * @returns {Promise<number>} código de saída
 */
export async function executar(argv, deps = {}) {
  const args = lerArgs(argv);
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
  const log = deps.log || ((/** @type {string} */ m) => console.log(m));
  const agora = deps.agora || new Date();
  const env = deps.env || process.env;
  const hoje = diaDeBrasilia(agora.getTime());
  const anoAtual = Number(hoje.slice(0, 4));

  if (args.gerarChave) {
    return gerarChaveNoEnv({ arquivoEnv: deps.arquivoEnv || ARQUIVO_ENV, lerOpcional, acrescentar, log });
  }
  if (args.inicio !== null && !diaValido(args.inicio)) {
    log('✖ --inicio deve ser uma data válida AAAA-MM-DD.');
    return 1;
  }
  const chave = env[VARIAVEL_CHAVE];
  const semChave = () => {
    log(`✖ ${VARIAVEL_CHAVE} ausente ou inválida (precisa ser base64 de 32 bytes). Rode "npm run jogos:primeiro-acorde -- --gerar-chave" para criar uma no ${ARQUIVO_ENV}.`);
    return 1;
  };
  const deezer = criarClienteDeezer({ fetchFn: deps.fetchFn, esperarFn: deps.esperarFn, intervaloMs: deps.intervaloMs });

  if (args.verificar) {
    if (!chaveValida(chave)) return semChave();
    return verificar({ args, chave, lerModulo, log, hoje, deezer });
  }
  if (args.ouvir !== null) return ouvir({ args, lerArquivo, log, agora, deezer });
  if (!chaveValida(chave)) return semChave();

  // ---- CSV e regras sem rede ----
  const modo = args.rascunho ? 'rascunho' : 'final';
  const { linhas, erros: errosCabecalho } = lerLinhasFila(await lerArquivo(args.csv));
  const existente = await lerModulo(args.saida);
  if (existente !== null && !validarModuloFila(existente).ok) {
    log(`✖ O módulo em ${args.saida} está inválido: ${validarModuloFila(existente).erros.join('; ')}`);
    return 1;
  }
  const inicioAtual = existente?.inicio ?? null;
  const inicio = args.inicio ?? inicioAtual;
  const chavesExemplo = await chavesDoExemplo();
  const regras = errosCabecalho.length
    ? { erros: errosCabecalho, avisos: [], linhasOrdenadas: [] }
    : validarLinhas(linhas, { modo, anoAtual, inicio, hoje, chavesExemplo });
  const erros = [...regras.erros];
  const avisos = [...regras.avisos];

  const falhar = async (/** @type {any[]} */ dias = []) => {
    await gravarArquivo(args.relatorio, montarRelatorio({ dias, erros, avisos, modo, agora, chamadas: deezer.chamadas, inicio }));
    erros.slice(0, 30).forEach((e) => log(`✖ ${e}`));
    if (erros.length > 30) log(`… e mais ${erros.length - 30} erro(s) no relatório.`);
    log(`Fila NÃO gerada. Veja o relatório: ${args.relatorio}`);
    return 1;
  };
  if (erros.length) return falhar();

  // ---- Deezer ----
  const dias = [];
  for (const linha of regras.linhasOrdenadas) {
    const dia = { linha, r: null, trk: null, avisos: /** @type {string[]} */ ([]) };
    try {
      dia.r = await deezer.resolver({ ano: linha.ano, titulo: linha.titulo, artista: linha.artista, deezerId: linha.deezerId });
    } catch (erro) {
      erros.push(`dia ${linha.dia} (linha ${linha.numero}): erro ao consultar o Deezer: ${/** @type {Error} */ (erro).message}`);
      dias.push(dia);
      continue;
    }
    const r = dia.r;
    const onde = `dia ${linha.dia} (linha ${linha.numero})`;
    if (r.situacao === 'nao_encontrada') erros.push(`${onde}: faixa não encontrada no Deezer (${r.avisos.join('; ')})`);
    else if (r.situacao === 'explicita') erros.push(`${onde}: letra explícita; use a versão limpa (deezer_id) ou troque a música`);
    else if (r.situacao === 'sem_previa') erros.push(`${onde}: faixa sem prévia ou não disponível (readable: false)`);
    if (r.situacao === 'ok' || r.situacao === 'sem_previa' || r.situacao === 'explicita') {
      try {
        dia.trk = await deezer.faixa(r.deezerId);
      } catch (erro) {
        erros.push(`${onde}: erro ao ler a faixa no Deezer: ${/** @type {Error} */ (erro).message}`);
      }
      if (dia.trk) {
        const paises = Array.isArray(dia.trk.available_countries) ? dia.trk.available_countries : [];
        const faltam = ['BR', 'US'].filter((p) => !paises.includes(p));
        if (faltam.length) erros.push(`${onde}: faixa indisponível em ${faltam.join(' e ')} (available_countries)`);
      }
      if (r.situacao === 'ok' && !r.capa) dia.avisos.push('capa ausente');
      for (const a of r.avisos) {
        if (!/outra\(s\) versão|sem prévia|letra explícita/.test(a)) dia.avisos.push(a);
      }
    }
    if (!args.semDistratores) {
      for (const [i, d] of linha.distratores.entries()) {
        try {
          const candidatos = await deezer.buscar({ titulo: d.titulo, artista: d.artista });
          const achou = candidatos.some((f) => {
            const p = pontuar(d, f);
            return p.titulo > 0 && p.artista > 0;
          });
          if (!achou) dia.avisos.push(`distrator d${i + 1} "${d.titulo}" não encontrado na busca do Deezer: confira a grafia`);
        } catch (erro) {
          dia.avisos.push(`distrator d${i + 1}: não deu para consultar o Deezer (${/** @type {Error} */ (erro).message})`);
        }
      }
    }
    dias.push(dia);
    if (dias.length % 10 === 0) log(`… ${dias.length}/${regras.linhasOrdenadas.length}`);
  }
  for (const d of dias) for (const a of d.avisos) avisos.push(`dia ${d.linha.dia}: ${a}`);
  if (erros.length) return falhar(dias);

  // ---- Fila ----
  /** @type {import('../../../src/jogos/primeiro-acorde/contrato.js').Fila} */
  const fila = {
    versao: VERSAO_FILA,
    jogo: JOGO,
    geradoEm: agora.toISOString(),
    rascunho: args.rascunho,
    dias: dias.map(({ linha, r }) => {
      const { opcoes, correta } = ordenarOpcoes(chave, linha.dia, [
        { titulo: linha.titulo, artista: linha.artista },
        ...linha.distratores.map((d) => ({ titulo: d.titulo, artista: d.artista })),
      ]);
      return {
        dia: linha.dia,
        opcoes: opcoes.map((o) => ({ titulo: o.titulo, artista: o.artista })),
        correta,
        resposta: {
          titulo: linha.titulo, artista: linha.artista, ano: linha.ano, deezerId: r.deezerId, capa: r.capa ?? null, inicio: linha.inicio,
        },
      };
    }),
  };
  const valida = validarFila(fila, { modo: args.rascunho ? 'parcial' : 'final' });
  if (!valida.ok) erros.push(...valida.erros.map((e) => `fila gerada: ${e}`));

  // ---- Dia já publicado não muda (PA-D21) ----
  const jaComecou = inicioAtual !== null && diasEntre(inicioAtual, hoje) >= 0;
  if (jaComecou && !args.forcar) {
    if (args.inicio !== null && args.inicio !== inicioAtual) {
      erros.push(`o inicio já passou (${inicioAtual}) e não pode mudar para ${args.inicio} sem --forcar (PA-D21)`);
    }
    try {
      const antiga = existente.formato === 'cifrado' ? JSON.parse(decifrar(existente.cifra, chave)) : existente.fila;
      const alterados = diasPublicadosAlterados(antiga, fila, inicioAtual, hoje);
      if (alterados.length) {
        erros.push(`dia(s) já publicado(s) mudaram: ${alterados.join(', ')}. Só os dias novos podem mudar; para mudar estes, use --forcar (PA-D21)`);
      }
    } catch (erro) {
      erros.push(`não consegui ler a fila já publicada com a chave atual (${/** @type {Error} */ (erro).message}). Se a chave mudou de propósito, use --forcar`);
    }
  } else if (jaComecou && args.forcar) {
    log('⚠ --forcar: dias já publicados podem mudar; partidas em andamento e o gráfico do dia podem ficar inconsistentes.');
  }

  await gravarArquivo(args.relatorio, montarRelatorio({ dias, erros, avisos, modo, agora, chamadas: deezer.chamadas, inicio }));
  log(`Relatório: ${args.relatorio}`);
  if (erros.length) {
    erros.slice(0, 30).forEach((e) => log(`✖ ${e}`));
    log('Fila NÃO gerada. Veja o relatório.');
    return 1;
  }
  const modulo = {
    versao: /** @type {1} */ (1),
    formato: /** @type {'cifrado'} */ ('cifrado'),
    inicio,
    geradoEm: fila.geradoEm,
    totalDias: fila.dias.length,
    cifra: cifrar(JSON.stringify(fila), chave),
  };
  await gravarArquivo(args.saida, moduloComoTexto(modulo));
  if (avisos.length) log(`${avisos.length} aviso(s) no relatório.`);
  log(`Fila (${modo}, cifrada): ${args.saida} · ${fila.dias.length} dias · início ${inicio ?? 'não definido (edite "inicio" no módulo ou use --inicio=)'}`);
  return 0;
}

/** Chaves título+artista das respostas do exemplo público. */
async function chavesDoExemplo() {
  try {
    const exemplo = (await import('../../../api/_lib/jogos/primeiro-acorde/fila.exemplo.js')).default;
    return exemplo.fila.dias.map((/** @type {any} */ d) => chaveTituloArtista(d.resposta.titulo, d.resposta.artista));
  } catch {
    return [];
  }
}

/** --ouvir=N: URL nova da prévia, lida do CSV (não precisa de chave). */
async function ouvir({ args, lerArquivo, log, agora, deezer }) {
  const { linhas, erros } = lerLinhasFila(await lerArquivo(args.csv));
  if (erros.length) {
    erros.forEach((e) => log(`✖ ${e}`));
    return 1;
  }
  const linha = linhas.find((l) => l.dia === args.ouvir);
  if (!linha) {
    log(`✖ O CSV não tem o dia ${args.ouvir}.`);
    return 1;
  }
  let id = linha.deezerId;
  if (!id) {
    const r = await deezer.resolver({ ano: linha.ano, titulo: linha.titulo, artista: linha.artista, deezerId: null });
    id = r.deezerId ?? null;
    if (id) log(`(deezer_id vazio; usando a busca: ${id})`);
  }
  const trk = id ? await deezer.faixa(id) : null;
  if (!trk?.preview) {
    log(`✖ Dia ${linha.dia}: faixa ou prévia não encontrada no Deezer.`);
    return 1;
  }
  const hora = new Date(agora.getTime() + FUSO_RELATORIO_MS).toISOString().slice(11, 16);
  log(`Dia ${linha.dia}: ${linha.titulo} — ${linha.artista}`);
  log(`Prévia (vale cerca de 15 min, gerada às ${hora} BRT): ${trk.preview}#t=${linha.inicio},${linha.inicio + FIM_DO_TRECHO}`);
  log(`Início ${linha.inicio} s · anotação: ${linha.anotacao || '—'}`);
  return 0;
}

/** --verificar: confere no Deezer os dias de hoje em diante da fila publicada. */
async function verificar({ args, chave, lerModulo, log, hoje, deezer }) {
  const modulo = await lerModulo(args.saida);
  if (!modulo) {
    log(`✖ ${args.saida} não tem fila publicada.`);
    return 1;
  }
  if (!validarModuloFila(modulo).ok) {
    log(`✖ Módulo inválido: ${validarModuloFila(modulo).erros.join('; ')}`);
    return 1;
  }
  let fila;
  try {
    fila = modulo.formato === 'cifrado' ? JSON.parse(decifrar(modulo.cifra, chave)) : modulo.fila;
  } catch (erro) {
    log(`✖ Não consegui decifrar a fila com a chave atual: ${/** @type {Error} */ (erro).message}`);
    return 1;
  }
  if (!modulo.inicio) {
    log('✖ O módulo não tem "inicio" definido.');
    return 1;
  }
  const ultimo = somarDias(modulo.inicio, fila.dias.length - 1);
  log(`Fila de ${fila.dias.length} dias: de ${modulo.inicio} até ${ultimo} (faltam ${diasEntre(hoje, ultimo)} dia(s) a partir de hoje).`);
  /** @type {string[]} */
  const problemas = [];
  const faltam_ = diasEntre(hoje, ultimo);
  if (faltam_ < 0) problemas.push(`a fila acabou há ${-faltam_} dia(s); carregue uma nova (último dia: ${ultimo})`);
  else if (faltam_ <= 7) problemas.push(`a fila acaba em ${faltam_} dia(s) (último dia: ${ultimo}); prepare a próxima`);
  let conferidos = 0;
  for (const d of fila.dias) {
    const data = somarDias(modulo.inicio, d.dia - 1);
    if (data < hoje) continue;
    conferidos++;
    const rotulo = `dia ${d.dia} (${data}, deezer_id ${d.resposta.deezerId})`;
    let trk;
    try {
      trk = await deezer.faixa(d.resposta.deezerId);
    } catch (erro) {
      problemas.push(`${rotulo}: não deu para consultar o Deezer (${/** @type {Error} */ (erro).message}); rode de novo`);
      continue;
    }
    if (!trk) problemas.push(`${rotulo}: a faixa não existe mais no Deezer`);
    else {
      if (typeof trk.preview !== 'string' || !trk.preview.startsWith('https://')) problemas.push(`${rotulo}: sem prévia`);
      if (trk.readable === false) problemas.push(`${rotulo}: readable: false`);
      if (trk.explicit_lyrics === true || [1, 4].includes(Number(trk.explicit_content_lyrics))) problemas.push(`${rotulo}: passou a ter letra explícita`);
      const paises = Array.isArray(trk.available_countries) ? trk.available_countries : [];
      const faltam = ['BR', 'US'].filter((p) => !paises.includes(p));
      if (faltam.length) problemas.push(`${rotulo}: indisponível em ${faltam.join(' e ')}`);
    }
  }
  problemas.forEach((p) => log(`✖ ${p}`));
  log(`${conferidos} dia(s) conferido(s) · ${problemas.length} problema(s).`);
  return problemas.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  executar(process.argv.slice(2)).then((codigo) => { process.exitCode = codigo; }, (erro) => {
    console.error(erro.message || erro);
    process.exitCode = 1;
  });
}
