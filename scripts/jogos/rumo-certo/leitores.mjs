// @ts-check
// Leitores mínimos de ZIP e DBF do Rumo Certo (docs/jogos/rumo-certo/PLANO.md, RC-17 e seção 6.4). Só node:zlib, sem dependência.
// Leem arquivo baixado da rede: tratam a entrada como hostil (limites de tamanho, deslocamentos conferidos, nada de caminho
// de arquivo). Toda falha lança Error com mensagem curta e sem conteúdo do arquivo.
import { inflateRawSync } from 'node:zlib';

/** Maior arquivo que aceitamos extrair de um ZIP (o DBF das localidades tem 58 MB). */
export const LIMITE_EXTRACAO = 300 * 1024 * 1024;
const MAX_ENTRADAS = 1000;
const ASSINATURA_FIM = 0x06054b50;
const ASSINATURA_CENTRAL = 0x02014b50;
const ASSINATURA_LOCAL = 0x04034b50;
const MARCA_ZIP64 = 0xffffffff;

/**
 * @typedef {{ nome: string, metodo: number, tamanhoComprimido: number, tamanho: number, deslocamento: number }} EntradaZip
 */

/**
 * Lista as entradas do diretório central.
 * @param {Buffer} buf
 * @returns {EntradaZip[]}
 */
export function listarZip(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error('ZIP inválido: arquivo curto demais');
  let fim = -1;
  const inicio = Math.max(0, buf.length - 22 - 65535);
  for (let i = buf.length - 22; i >= inicio; i--) {
    if (buf.readUInt32LE(i) === ASSINATURA_FIM) { fim = i; break; }
  }
  if (fim < 0) throw new Error('ZIP inválido: sem diretório central');
  const total = buf.readUInt16LE(fim + 10);
  const tamanhoCentral = buf.readUInt32LE(fim + 12);
  const inicioCentral = buf.readUInt32LE(fim + 16);
  if (total === 0xffff || tamanhoCentral === MARCA_ZIP64 || inicioCentral === MARCA_ZIP64) throw new Error('ZIP inválido: ZIP64 não é suportado');
  if (total > MAX_ENTRADAS) throw new Error('ZIP inválido: entradas demais');
  if (inicioCentral + tamanhoCentral > buf.length) throw new Error('ZIP inválido: diretório central fora do arquivo');
  /** @type {EntradaZip[]} */
  const entradas = [];
  let p = inicioCentral;
  for (let i = 0; i < total; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== ASSINATURA_CENTRAL) throw new Error('ZIP inválido: entrada do diretório corrompida');
    const metodo = buf.readUInt16LE(p + 10);
    const tamanhoComprimido = buf.readUInt32LE(p + 20);
    const tamanho = buf.readUInt32LE(p + 24);
    const nomeLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const comentarioLen = buf.readUInt16LE(p + 32);
    const deslocamento = buf.readUInt32LE(p + 42);
    if (p + 46 + nomeLen > buf.length) throw new Error('ZIP inválido: nome fora do arquivo');
    entradas.push({ nome: buf.toString('utf8', p + 46, p + 46 + nomeLen), metodo, tamanhoComprimido, tamanho, deslocamento });
    p += 46 + nomeLen + extraLen + comentarioLen;
  }
  return entradas;
}

/**
 * Extrai uma entrada (stored ou deflate) e confere o tamanho.
 * @param {Buffer} buf
 * @param {EntradaZip} entrada
 * @returns {Buffer}
 */
export function extrairEntrada(buf, entrada) {
  const { metodo, tamanhoComprimido, tamanho, deslocamento } = entrada;
  if (tamanho > LIMITE_EXTRACAO || tamanhoComprimido === MARCA_ZIP64 || tamanho === MARCA_ZIP64) throw new Error('ZIP inválido: entrada grande demais');
  if (deslocamento + 30 > buf.length || buf.readUInt32LE(deslocamento) !== ASSINATURA_LOCAL) throw new Error('ZIP inválido: cabeçalho local corrompido');
  const inicio = deslocamento + 30 + buf.readUInt16LE(deslocamento + 26) + buf.readUInt16LE(deslocamento + 28);
  if (inicio + tamanhoComprimido > buf.length) throw new Error('ZIP inválido: dados fora do arquivo');
  const dados = buf.subarray(inicio, inicio + tamanhoComprimido);
  if (metodo === 0) {
    if (tamanhoComprimido !== tamanho) throw new Error('ZIP inválido: tamanho da entrada não confere');
    return Buffer.from(dados);
  }
  if (metodo !== 8) throw new Error('ZIP inválido: método de compressão não suportado');
  let saida;
  try {
    saida = inflateRawSync(dados, { maxOutputLength: Math.max(1, tamanho) });
  } catch {
    throw new Error('ZIP inválido: dados comprimidos corrompidos');
  }
  if (saida.length !== tamanho) throw new Error('ZIP inválido: tamanho da entrada não confere');
  return saida;
}

/**
 * Extrai de um ZIP os arquivos pedidos, achados pelo nome final (sem pasta), sem diferenciar maiúscula de minúscula.
 * @param {Buffer} buf
 * @param {string[]} nomes
 * @returns {Map<string, Buffer>} nome pedido (minúsculo) → conteúdo
 */
export function extrairDoZip(buf, nomes) {
  const entradas = listarZip(buf);
  /** @type {Map<string, Buffer>} */
  const achados = new Map();
  for (const nome of nomes) {
    const alvo = nome.toLowerCase();
    const e = entradas.find((x) => (x.nome.split('/').pop() ?? '').toLowerCase() === alvo);
    if (!e) throw new Error(`ZIP sem o arquivo esperado (${nome})`);
    achados.set(alvo, extrairEntrada(buf, e));
  }
  return achados;
}

/** Codificação do arquivo .cpg → nome aceito pelo TextDecoder. @param {string | null | undefined} cpg */
export function codificacaoDoCpg(cpg) {
  const t = (cpg ?? '').trim().toUpperCase();
  if (t === '' || t.includes('UTF')) return 'utf-8';
  if (t.includes('1252') || t.includes('8859') || t.includes('LATIN')) return 'windows-1252';
  throw new Error('DBF: codificação não suportada');
}

/**
 * Lê um DBF (dBase III/IV): cabeçalho, campos e registros. Registro apagado (marca `*`) é ignorado.
 * @param {Buffer} buf
 * @param {{ campos?: string[], codificacao?: string }} [opcoes]  `campos`: só estes entram nos objetos (os demais não são lidos)
 * @returns {{ campos: { nome: string, tipo: string, tamanho: number }[], registros: Record<string, string>[] }}
 */
export function lerDbf(buf, { campos: so, codificacao = 'utf-8' } = {}) {
  if (!Buffer.isBuffer(buf) || buf.length < 33) throw new Error('DBF inválido: arquivo curto demais');
  const decodificador = new TextDecoder(codificacao);
  const nRegistros = buf.readUInt32LE(4);
  const tamanhoCabecalho = buf.readUInt16LE(8);
  const tamanhoRegistro = buf.readUInt16LE(10);
  if (tamanhoCabecalho < 33 || tamanhoCabecalho > buf.length || tamanhoRegistro < 2) throw new Error('DBF inválido: cabeçalho corrompido');
  if (tamanhoCabecalho + nRegistros * tamanhoRegistro > buf.length) throw new Error('DBF inválido: menos registros do que o cabeçalho diz');
  const campos = [];
  let deslocamento = 1; // o 1º byte do registro é a marca de apagado
  for (let p = 32; p + 32 <= tamanhoCabecalho && buf[p] !== 0x0d; p += 32) {
    let fim = p;
    while (fim < p + 11 && buf[fim] !== 0) fim++;
    const tamanho = buf[p + 16];
    campos.push({ nome: buf.toString('latin1', p, fim), tipo: String.fromCharCode(buf[p + 11]), tamanho, deslocamento });
    deslocamento += tamanho;
  }
  if (campos.length === 0 || deslocamento > tamanhoRegistro) throw new Error('DBF inválido: campos não cabem no registro');
  const lidos = campos.filter((c) => !so || so.includes(c.nome));
  /** @type {Record<string, string>[]} */
  const registros = [];
  for (let i = 0; i < nRegistros; i++) {
    const base = tamanhoCabecalho + i * tamanhoRegistro;
    if (buf[base] === 0x2a) continue;
    /** @type {Record<string, string>} */
    const r = {};
    for (const c of lidos) r[c.nome] = decodificador.decode(buf.subarray(base + c.deslocamento, base + c.deslocamento + c.tamanho)).trim();
    registros.push(r);
  }
  return { campos: campos.map(({ nome, tipo, tamanho }) => ({ nome, tipo, tamanho })), registros };
}
