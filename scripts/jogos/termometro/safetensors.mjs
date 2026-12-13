// @ts-check
// Leitor mínimo de safetensors para a matriz de vetores do NILC (docs/jogos/termometro/PLANO.md, seção 8.1):
// 8 bytes com o tamanho do cabeçalho JSON (u64 little-endian), o JSON, e os dados. Sem dependência.

const MAX_CABECALHO = 1024 * 1024;

/**
 * Confere o início do arquivo e devolve onde estão os dados.
 * @param {Buffer} inicio os primeiros bytes do arquivo (precisa incluir o cabeçalho inteiro)
 * @param {{ nome: string, linhas: number, colunas: number }} esperado
 * @returns {{ inicioDosDados: number, linhas: number, colunas: number }}
 */
export function lerCabecalho(inicio, { nome, linhas, colunas }) {
  if (inicio.length < 8) throw new Error('safetensors: início do arquivo incompleto');
  const tamanho = Number(inicio.readBigUInt64LE(0));
  if (!Number.isSafeInteger(tamanho) || tamanho < 2 || tamanho > MAX_CABECALHO) throw new Error('safetensors: tamanho do cabeçalho inválido');
  if (inicio.length < 8 + tamanho) throw new Error('safetensors: cabeçalho incompleto');
  /** @type {any} */
  let json;
  try {
    json = JSON.parse(inicio.subarray(8, 8 + tamanho).toString('utf8'));
  } catch {
    throw new Error('safetensors: cabeçalho não é JSON');
  }
  const t = json && typeof json === 'object' ? json[nome] : undefined;
  if (!t || typeof t !== 'object') throw new Error('safetensors: matriz esperada não encontrada');
  if (t.dtype !== 'F32') throw new Error('safetensors: a matriz precisa ser F32');
  if (!Array.isArray(t.shape) || t.shape.length !== 2 || t.shape[0] !== linhas || t.shape[1] !== colunas) {
    throw new Error(`safetensors: a forma da matriz precisa ser ${linhas} x ${colunas}`);
  }
  const [de, ate] = Array.isArray(t.data_offsets) ? t.data_offsets : [];
  if (de !== 0 || ate !== linhas * colunas * 4) throw new Error('safetensors: posição dos dados inesperada');
  return { inicioDosDados: 8 + tamanho, linhas, colunas };
}

/** O Node do dev é little-endian; a matriz também. Recusa o contrário em vez de ler lixo. */
export function exigirLittleEndian() {
  if (new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1) throw new Error('safetensors: este computador não é little-endian');
}

/**
 * Lê as primeiras `linhas` linhas da matriz (copia, para o alinhamento do Float32Array não importar).
 * @param {Buffer} dados bytes das linhas pedidas, a partir do início dos dados
 * @param {number} linhas @param {number} colunas
 * @returns {Float32Array}
 */
export function lerLinhas(dados, linhas, colunas) {
  exigirLittleEndian();
  if (dados.length !== linhas * colunas * 4) throw new Error('safetensors: tamanho dos dados diferente do esperado (download incompleto?)');
  const copia = new Uint8Array(dados.length);
  copia.set(dados);
  return new Float32Array(copia.buffer);
}
