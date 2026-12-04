// CSV mínimo (RFC 4180): vírgula, aspas duplas com "" de escape, quebras de linha dentro de aspas, CRLF ou LF.
// Devolve objetos pelo cabeçalho, com o número da linha do arquivo (para mensagens de erro).

/**
 * @param {string} texto
 * @returns {{ cabecalho: string[], linhas: Array<{ numero: number, valores: Record<string, string> }> }}
 */
export function lerCsv(texto) {
  const registros = [];
  let campo = '';
  let registro = [];
  let aspas = false;
  let linhaAtual = 1;
  let inicioDoRegistro = 1;
  const s = String(texto).replace(/^﻿/, '');

  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (aspas) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          campo += '"';
          i++;
        } else {
          aspas = false;
        }
      } else {
        if (c === '\n') linhaAtual++;
        campo += c;
      }
      continue;
    }
    if (c === '"' && campo === '') {
      aspas = true;
    } else if (c === ',') {
      registro.push(campo);
      campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      registro.push(campo);
      registros.push({ numero: inicioDoRegistro, campos: registro });
      registro = [];
      campo = '';
      linhaAtual++;
      inicioDoRegistro = linhaAtual;
    } else {
      campo += c;
    }
  }
  if (aspas) throw new Error(`CSV: aspas sem fechar a partir da linha ${inicioDoRegistro}`);
  if (campo !== '' || registro.length) {
    registro.push(campo);
    registros.push({ numero: inicioDoRegistro, campos: registro });
  }

  const naoVazios = registros.filter((r) => r.campos.some((v) => v.trim() !== ''));
  if (naoVazios.length === 0) return { cabecalho: [], linhas: [] };
  const [primeiro, ...resto] = naoVazios;
  const cabecalho = primeiro.campos.map((v) => v.trim());
  const linhas = resto.map(({ numero, campos }) => {
    if (campos.length !== cabecalho.length) {
      throw new Error(`CSV: linha ${numero} tem ${campos.length} colunas, o cabeçalho tem ${cabecalho.length}`);
    }
    return { numero, valores: Object.fromEntries(cabecalho.map((nome, i) => [nome, campos[i]])) };
  });
  return { cabecalho, linhas };
}

/** Um valor de CSV, com aspas quando precisa. @param {unknown} v */
export function campoCsv(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
