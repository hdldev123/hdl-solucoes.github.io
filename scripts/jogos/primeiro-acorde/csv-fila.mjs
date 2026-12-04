// CSV da fila do Primeiro Acorde (docs/jogos/primeiro-acorde/PLANO.md, seção 4.4.1): leitura e regras sem rede.
// As regras que dependem do Deezer ficam em fila.mjs.
import { chaveTituloArtista, slugificar } from '../../../src/jogos/disco-de-ouro/contrato.js';
import {
  ANO_MINIMO, DIAS_FILA_LANCAMENTO, DISTANCIA_MAXIMA_ANOS, INICIO_MAXIMO, diasEntre, somarDias,
} from '../../../src/jogos/primeiro-acorde/contrato.js';
import { lerCsv } from '../disco-de-ouro/csv.mjs';

export const ORIGENS = Object.freeze(['br', 'int']);
export const IDIOMAS = Object.freeze(['pt', 'en', 'es', 'outro']);
export const ESTILOS = Object.freeze([
  'pop', 'rock', 'rap-trap', 'rnb-soul', 'eletronica', 'latina', 'funk', 'sertanejo', 'pagode-samba', 'forro-piseiro',
  'mpb', 'axe', 'gospel', 'outros',
]);

const DISTRATORES = [1, 2, 3];
export const COLUNAS_OBRIGATORIAS = Object.freeze([
  'dia', 'origem', 'titulo', 'artista', 'ano', 'idioma', 'estilo', 'deezer_id',
  ...DISTRATORES.flatMap((n) => [`d${n}_titulo`, `d${n}_artista`, `d${n}_ano`]),
  'fonte', 'revisado',
]);
export const COLUNAS_OPCIONAIS = Object.freeze(['inicio', 'anotacao', 'nota']);
const MAX_TEXTO = 120;
const ANO_DISTRATOR_MINIMO = 1900;

/** @param {string} s @returns {number} NaN se não for inteiro sem sinal */
const inteiro = (s) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : Number.NaN);

/**
 * Lê o texto do CSV. Devolve as linhas tipadas (com o texto original em `bruto`) e os erros de cabeçalho.
 * @param {string} texto
 */
export function lerLinhasFila(texto) {
  /** @type {string[]} */
  const erros = [];
  let csv;
  try {
    csv = lerCsv(texto);
  } catch (erro) {
    return { linhas: [], erros: [/** @type {Error} */ (erro).message] };
  }
  const faltando = COLUNAS_OBRIGATORIAS.filter((c) => !csv.cabecalho.includes(c));
  const conhecidas = new Set([...COLUNAS_OBRIGATORIAS, ...COLUNAS_OPCIONAIS]);
  const desconhecidas = csv.cabecalho.filter((c) => !conhecidas.has(c));
  if (faltando.length) erros.push(`cabeçalho sem coluna obrigatória: ${faltando.join(', ')}`);
  if (desconhecidas.length) erros.push(`cabeçalho com coluna desconhecida: ${desconhecidas.join(', ')}`);
  if (erros.length) return { linhas: [], erros };

  const linhas = csv.linhas.map(({ numero, valores: v }) => ({
    numero,
    bruto: v,
    dia: inteiro(v.dia),
    origem: v.origem.trim().toLowerCase(),
    titulo: v.titulo.trim(),
    artista: v.artista.trim(),
    ano: inteiro(v.ano),
    idioma: v.idioma.trim().toLowerCase(),
    estilo: v.estilo.trim().toLowerCase(),
    deezerId: v.deezer_id.trim() === '' ? null : inteiro(v.deezer_id),
    inicio: (v.inicio ?? '').trim() === '' ? 0 : /^\d+(\.\d)?$/.test(v.inicio.trim()) ? Number(v.inicio.trim()) : Number.NaN,
    anotacao: (v.anotacao ?? '').trim(),
    distratores: DISTRATORES.map((n) => ({
      titulo: v[`d${n}_titulo`].trim(), artista: v[`d${n}_artista`].trim(), ano: inteiro(v[`d${n}_ano`]),
    })),
    fonte: v.fonte.trim(),
    revisado: v.revisado.trim().toLowerCase(),
  }));
  return { linhas, erros };
}

/** @typedef {ReturnType<typeof lerLinhasFila>['linhas'][number]} LinhaFila */

/**
 * Regras do CSV que não precisam de rede (seção 4.4.1).
 * @param {LinhaFila[]} linhas
 * @param {{
 *   modo: 'final' | 'rascunho', anoAtual: number, inicio?: string | null, hoje?: string | null,
 *   chavesExemplo?: Iterable<string>
 * }} opcoes
 */
export function validarLinhas(linhas, { modo, anoAtual, inicio = null, hoje = null, chavesExemplo = [] }) {
  /** @type {string[]} */
  const erros = [];
  /** @type {string[]} */
  const avisos = [];
  const final = modo === 'final';

  const textoOk = (/** @type {string} */ bruto) => bruto.trim() === bruto && bruto.length >= 1 && bruto.length <= MAX_TEXTO;

  for (const l of linhas) {
    const erro = (/** @type {string} */ msg) => erros.push(`linha ${l.numero}: ${msg}`);
    const b = l.bruto;
    if (!Number.isSafeInteger(l.dia) || l.dia < 1) erro(`dia "${b.dia}" deve ser um número inteiro a partir de 1`);
    if (!ORIGENS.includes(l.origem)) erro(`origem "${b.origem}" deve ser ${ORIGENS.join(' ou ')}`);
    if (!textoOk(b.titulo)) erro(`titulo deve ter de 1 a ${MAX_TEXTO} caracteres, sem espaço nas pontas`);
    if (!textoOk(b.artista)) erro(`artista deve ter de 1 a ${MAX_TEXTO} caracteres, sem espaço nas pontas`);
    if (!Number.isSafeInteger(l.ano) || l.ano < ANO_MINIMO || l.ano > anoAtual) {
      erro(`ano "${b.ano}" fora de ${ANO_MINIMO}–${anoAtual}`);
    }
    if (!IDIOMAS.includes(l.idioma)) erro(`idioma "${b.idioma}" deve ser ${IDIOMAS.join(', ')}`);
    if (!ESTILOS.includes(l.estilo)) erro(`estilo "${b.estilo}" fora da lista (${ESTILOS.join(', ')})`);
    if (l.deezerId === null) {
      if (final) erro('deezer_id vazio (só o rascunho aceita)');
    } else if (!Number.isSafeInteger(l.deezerId) || l.deezerId <= 0) {
      erro(`deezer_id "${b.deezer_id}" não é número`);
    }
    if (!Number.isFinite(l.inicio) || l.inicio < 0 || l.inicio > INICIO_MAXIMO) {
      erro(`inicio "${b.inicio}" deve ser de 0 a ${INICIO_MAXIMO}, com no máximo 1 casa decimal e ponto (12.5)`);
    }
    l.distratores.forEach((d, i) => {
      const n = i + 1;
      if (!textoOk(b[`d${n}_titulo`])) erro(`d${n}_titulo deve ter de 1 a ${MAX_TEXTO} caracteres, sem espaço nas pontas`);
      if (!textoOk(b[`d${n}_artista`])) erro(`d${n}_artista deve ter de 1 a ${MAX_TEXTO} caracteres, sem espaço nas pontas`);
      if (!Number.isSafeInteger(d.ano) || d.ano < ANO_DISTRATOR_MINIMO || d.ano > anoAtual) {
        erro(`d${n}_ano "${b[`d${n}_ano`]}" não é um ano válido`);
      } else if (Number.isSafeInteger(l.ano) && Math.abs(d.ano - l.ano) > DISTANCIA_MAXIMA_ANOS) {
        erro(`d${n}_ano ${d.ano} está a mais de ${DISTANCIA_MAXIMA_ANOS} anos do ano da resposta (${l.ano})`);
      }
    });
    if (l.fonte === '') erro('fonte vazia: diga onde a fama da música foi conferida');
    if (l.revisado !== 'sim' && l.revisado !== 'nao') erro(`revisado deve ser "sim" ou "nao" (veio "${b.revisado}")`);
    else if (l.revisado === 'nao' && final) erro('linha não revisada: revise e marque revisado=sim, ou rode com --rascunho');

    // Duas opções iguais no mesmo dia.
    const vistas = new Set();
    for (const o of [l, ...l.distratores]) {
      if (!o.titulo || !o.artista) continue;
      const chave = chaveTituloArtista(o.titulo, o.artista);
      if (vistas.has(chave)) erro(`opção repetida no dia: "${o.titulo}" — "${o.artista}"`);
      vistas.add(chave);
    }
  }

  // Sequência de dias: 1, 2, 3… sem lacuna nem repetição.
  const comDia = linhas.filter((l) => Number.isSafeInteger(l.dia) && l.dia >= 1);
  const porDia = new Map();
  for (const l of comDia) {
    if (porDia.has(l.dia)) erros.push(`linha ${l.numero}: dia ${l.dia} repetido (já na linha ${porDia.get(l.dia).numero})`);
    else porDia.set(l.dia, l);
  }
  const maior = Math.max(0, ...porDia.keys());
  const lacunas = [];
  for (let d = 1; d <= maior; d++) if (!porDia.has(d)) lacunas.push(d);
  if (lacunas.length) erros.push(`faltam os dias: ${lacunas.join(', ')} (a sequência é 1, 2, 3… sem lacuna)`);
  const ordenadas = [...porDia.values()].sort((a, b) => a.dia - b.dia);

  // Resposta repetida entre dias.
  const pares = new Map();
  const ids = new Map();
  for (const l of ordenadas) {
    if (l.titulo && l.artista) {
      const chave = chaveTituloArtista(l.titulo, l.artista);
      if (pares.has(chave)) erros.push(`linha ${l.numero}: resposta repetida do dia ${pares.get(chave)}`);
      else pares.set(chave, l.dia);
    }
    if (l.deezerId) {
      if (ids.has(l.deezerId)) erros.push(`linha ${l.numero}: deezer_id repetido do dia ${ids.get(l.deezerId)}`);
      else ids.set(l.deezerId, l.dia);
    }
  }

  if (final) {
    if (ordenadas.length < DIAS_FILA_LANCAMENTO) {
      erros.push(`modo final: a fila tem ${ordenadas.length} dias e precisa de pelo menos ${DIAS_FILA_LANCAMENTO}`);
    }
    const br = ordenadas.filter((l) => l.origem === 'br').length;
    const int = ordenadas.filter((l) => l.origem === 'int').length;
    if (Math.abs(br - int) > 1) erros.push(`modo final: ${br} brasileiras e ${int} internacionais (a diferença máxima é 1)`);
  }

  // ---- Avisos ----
  const usoDistrator = new Map();
  for (const l of ordenadas) {
    l.distratores.forEach((d, i) => {
      if (!d.titulo || !d.artista) return;
      const chave = chaveTituloArtista(d.titulo, d.artista);
      const diaDaResposta = pares.get(chave);
      if (diaDaResposta !== undefined && diaDaResposta !== l.dia) {
        avisos.push(`linha ${l.numero}: o distrator d${i + 1} "${d.titulo}" é a resposta do dia ${diaDaResposta}`);
      }
      if (!usoDistrator.has(chave)) usoDistrator.set(chave, { rotulo: `"${d.titulo}" — "${d.artista}"`, dias: new Set() });
      usoDistrator.get(chave).dias.add(l.dia);
    });
    if (l.inicio === 0 && l.anotacao === '') avisos.push(`linha ${l.numero}: inicio 0 e sem anotação (já ouviu a prévia?)`);
    if (l.titulo && l.artista && new Set(chavesExemplo).has(chaveTituloArtista(l.titulo, l.artista))) {
      avisos.push(`linha ${l.numero}: a resposta é igual a uma da fila de exemplo pública`);
    }
  }
  for (const { rotulo, dias } of usoDistrator.values()) {
    if (dias.size > 2) avisos.push(`o distrator ${rotulo} aparece em ${dias.size} dias (${[...dias].join(', ')})`);
  }
  let corrida = 0;
  ordenadas.forEach((l, i) => {
    const anterior = ordenadas[i - 1];
    corrida = anterior && anterior.origem === l.origem ? corrida + 1 : 1;
    if (corrida === 3) avisos.push(`dias ${l.dia - 2} a ${l.dia}: 3 dias seguidos com origem ${l.origem}`);
    if (anterior && l.artista && slugificar(anterior.artista) === slugificar(l.artista)) {
      avisos.push(`dias ${anterior.dia} e ${l.dia}: o mesmo artista em dias seguidos (${l.artista})`);
    }
  });
  if (inicio && hoje && ordenadas.length) {
    const ultimo = somarDias(inicio, ordenadas.length - 1);
    const resta = diasEntre(hoje, ultimo);
    if (resta < 0) avisos.push(`a fila já acabou em ${ultimo}`);
    else if (resta <= 7) avisos.push(`a fila acaba em ${ultimo} (${resta} dia(s) a partir de hoje): estenda-a`);
  }

  return { erros, avisos, linhasOrdenadas: ordenadas };
}
