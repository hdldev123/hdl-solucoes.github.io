// Apoio dos testes do Rumo Certo (não é um teste: o nome não termina em .test.mjs). Monta ZIP e DBF pequenos e uma
// "tabela do Brasil" inventada, com códigos plausíveis, para provar a junção e o script sem rede e sem os dados do IBGE.
import { deflateRawSync } from 'node:zlib';
import { CAPITAIS, UFS, digitoVerificador, ufDoCodigo } from '../../../src/jogos/rumo-certo/geo.js';

/**
 * ZIP mínimo. `metodo`: 'deflate' (padrão) ou 'stored'.
 * @param {{ nome: string, dados: Buffer | string, metodo?: 'deflate' | 'stored' }[]} entradas
 */
export function montarZip(entradas) {
  /** @type {Buffer[]} */
  const locais = [];
  /** @type {Buffer[]} */
  const centrais = [];
  let deslocamento = 0;
  for (const e of entradas) {
    const dados = Buffer.isBuffer(e.dados) ? e.dados : Buffer.from(e.dados, 'utf8');
    const nome = Buffer.from(e.nome, 'utf8');
    const metodo = e.metodo === 'stored' ? 0 : 8;
    const comprimido = metodo === 0 ? dados : deflateRawSync(dados);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(metodo, 8);
    local.writeUInt32LE(comprimido.length, 18);
    local.writeUInt32LE(dados.length, 22);
    local.writeUInt16LE(nome.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(metodo, 10);
    central.writeUInt32LE(comprimido.length, 20);
    central.writeUInt32LE(dados.length, 24);
    central.writeUInt16LE(nome.length, 28);
    central.writeUInt32LE(deslocamento, 42);
    locais.push(local, nome, comprimido);
    centrais.push(central, nome);
    deslocamento += 30 + nome.length + comprimido.length;
  }
  const diretorio = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(entradas.length, 8);
  fim.writeUInt16LE(entradas.length, 10);
  fim.writeUInt32LE(diretorio.length, 12);
  fim.writeUInt32LE(deslocamento, 16);
  return Buffer.concat([...locais, diretorio, fim]);
}

/**
 * DBF mínimo (todos os campos de texto, tipo C). `apagados`: índices dos registros marcados como apagados.
 * @param {{ nome: string, tamanho: number }[]} campos
 * @param {Record<string, string>[]} registros
 * @param {{ apagados?: number[], codificacao?: 'utf8' | 'latin1' }} [opcoes]
 */
export function montarDbf(campos, registros, { apagados = [], codificacao = 'utf8' } = {}) {
  const tamanhoCabecalho = 32 + 32 * campos.length + 1;
  const tamanhoRegistro = 1 + campos.reduce((s, c) => s + c.tamanho, 0);
  const cabecalho = Buffer.alloc(tamanhoCabecalho);
  cabecalho[0] = 3;
  cabecalho.writeUInt32LE(registros.length, 4);
  cabecalho.writeUInt16LE(tamanhoCabecalho, 8);
  cabecalho.writeUInt16LE(tamanhoRegistro, 10);
  campos.forEach((c, i) => {
    const p = 32 + 32 * i;
    cabecalho.write(c.nome, p, 'latin1');
    cabecalho[p + 11] = 'C'.charCodeAt(0);
    cabecalho[p + 16] = c.tamanho;
  });
  cabecalho[tamanhoCabecalho - 1] = 0x0d;
  const linhas = registros.map((r, i) => {
    const b = Buffer.alloc(tamanhoRegistro, 0x20);
    b[0] = apagados.includes(i) ? 0x2a : 0x20;
    let p = 1;
    for (const c of campos) {
      Buffer.from(r[c.nome] ?? '', codificacao).subarray(0, c.tamanho).copy(b, p);
      p += c.tamanho;
    }
    return b;
  });
  return Buffer.concat([cabecalho, ...linhas, Buffer.from([0x1a])]);
}

const CAMPOS_LOCALIDADES = [
  { nome: 'CD_MUN', tamanho: 7 }, { nome: 'NM_MUN', tamanho: 50 }, { nome: 'CT_LOCALID', tamanho: 50 }, { nome: 'SCT_LOCALI', tamanho: 100 },
  { nome: 'LAT_LOCALI', tamanho: 12 }, { nome: 'LONG_LOCAL', tamanho: 12 },
];
const CAMPOS_MAR = [{ nome: 'CD_MUN', tamanho: 7 }, { nome: 'NM_MUN', tamanho: 50 }];

/**
 * Brasil inventado com `total` municípios de código plausível (as 27 capitais reais entre eles). Devolve os cinco arquivos das
 * fontes, em memória, e a lista de códigos. `defeito` estraga uma coisa para o teste de erro.
 * @param {{ total?: number, defeito?: 'sem-sede' | 'sem-populacao' | 'fora-do-brasil' | 'sem-capital' | 'litoral-demais' | null }} [opcoes]
 */
export function brasilInventado({ total = 5571, defeito = null } = {}) {
  const ufs = Object.keys(UFS).map(Number);
  const codigos = new Set(defeito === 'sem-capital' ? CAPITAIS.slice(1) : CAPITAIS);
  for (let k = 1; codigos.size < total; k++) {
    for (const uf of ufs) {
      if (codigos.size >= total) break;
      const base = uf * 10000 + k;
      if (uf === 53 && k > 10) continue;
      const codigo = base * 10 + digitoVerificador(base);
      if (defeito === 'sem-capital' && codigo === CAPITAIS[0]) continue;
      codigos.add(codigo);
    }
  }
  const lista = [...codigos].sort((a, b) => a - b);
  const NOME_COM_APOSTROFO = lista[200];
  const CAPITAL_FEDERAL = CAPITAIS.find((c) => ufDoCodigo(c) === 'DF');
  const nomeDe = (/** @type {number} */ c) => (c === NOME_COM_APOSTROFO ? "Cidade D'Água" : `Município ${c}`);
  const api = lista.map((c) => ({
    'municipio-id': c, 'municipio-nome': nomeDe(c), 'UF-sigla': UFS[/** @type {keyof typeof UFS} */ (Math.floor(c / 100000))],
    'regiao-imediata-nome': c % 2 === 0 ? nomeDe(c) : 'Outra', 'regiao-intermediaria-nome': 'Outra',
  }));
  const registros = lista.map((c, i) => ({
    CD_MUN: String(c), NM_MUN: nomeDe(c), CT_LOCALID: 'Cidade', SCT_LOCALI: c === CAPITAL_FEDERAL ? 'Capital Federal' : 'Sede Municipal',
    LAT_LOCALI: (-10 + (i % 7)).toFixed(4), LONG_LOCAL: (-50 + (i % 11)).toFixed(4),
  }));
  if (defeito === 'sem-sede') registros.splice(5, 1);
  if (defeito === 'fora-do-brasil') registros[7].LAT_LOCALI = '48.8566';
  // Um município no formato do distrito estadual (sem SCT_LOCALI), e uma localidade que não é sede.
  const noronha = registros.find((r) => r.CD_MUN === String(lista[100]));
  if (noronha && defeito !== 'sem-sede') { noronha.CT_LOCALID = 'Distrito Estadual de distrito estadual'; noronha.SCT_LOCALI = ''; }
  registros.push({ CD_MUN: String(lista[0]), NM_MUN: 'Aldeia', CT_LOCALID: 'Aldeia', SCT_LOCALI: 'Agrupamento Indígena', LAT_LOCALI: '1.0000', LONG_LOCAL: '-1.0000' });
  const cabecalhoSidra = { NC: 'Nível', V: 'Valor', D1C: 'Município (Código)' };
  const censo = [cabecalhoSidra, ...lista.slice(defeito === 'sem-populacao' ? 3 : 1).map((c, i) => ({ V: String(1000 + i * 37), D1C: String(c) }))];
  censo.push({ V: '...', D1C: String(lista[0]) });
  const estimativa = [cabecalhoSidra, { V: '4321', D1C: String(lista[0]) }];
  const nLitoral = defeito === 'litoral-demais' ? 400 : 280;
  const mar = lista.slice(0, nLitoral).map((c) => ({ CD_MUN: String(c), NM_MUN: nomeDe(c) }));
  return {
    codigos: lista,
    comApostrofo: NOME_COM_APOSTROFO,
    arquivos: {
      'municipios.json': Buffer.from(JSON.stringify(api)),
      'Localidades_Brasil_shp.zip': montarZip([
        { nome: 'BR_localidades_2022.cpg', dados: 'UTF-8', metodo: 'stored' },
        { nome: 'BR_localidades_2022.dbf', dados: montarDbf(CAMPOS_LOCALIDADES, registros) },
      ]),
      'censo-2022.json': Buffer.from(JSON.stringify(censo)),
      'estimativa.json': Buffer.from(JSON.stringify(estimativa)),
      'Sedes_Municipios_Defrontantes_com_o_Mar_2024_shp.zip': montarZip([
        { nome: 'Sedes_Municipios_Defrontantes_com_o_Mar_2024.cpg', dados: 'UTF-8', metodo: 'stored' },
        { nome: 'Sedes_Municipios_Defrontantes_com_o_Mar_2024.dbf', dados: montarDbf(CAMPOS_MAR, mar) },
      ]),
    },
  };
}
