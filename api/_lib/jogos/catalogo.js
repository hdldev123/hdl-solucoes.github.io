// Catálogo do Disco de Ouro no servidor: lido do arquivo publicado, validado e guardado em memória.
// A função inclui o arquivo pelo vercel.json (functions › includeFiles).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { indexarCatalogo, validarCatalogo } from '../../../src/jogos/disco-de-ouro/contrato.js';
import { emProducao } from './sessao.js';
import { reportarErro } from '../monitoramento.js';

const ARQUIVO = fileURLToPath(new URL('../../../public/jogos/disco-de-ouro/catalogo.v1.json', import.meta.url));
const RELER_FALHA_MS = 60 * 1000;
let cache = null;
let falhouEm = 0;

/**
 * Prepara um catálogo já lido. Em produção, rascunho não serve (D20: só o catálogo revisado recebe votos).
 * @returns {{ catalogo: any, indice: Map<string, { musica: any, ano: number }>, porAno: Map<number, string[]> } | null}
 */
export function prepararCatalogo(catalogo, env = process.env) {
  const v = validarCatalogo(catalogo, { modo: 'parcial' });
  if (!v.ok && !catalogo?.rascunho) {
    console.error('[jogos] catálogo inválido:', v.erros.slice(0, 5).join('; '));
    return null;
  }
  if (catalogo?.rascunho && emProducao(env)) {
    console.error('[jogos] catálogo em rascunho não recebe votos em produção.');
    return null;
  }
  const indice = indexarCatalogo(catalogo);
  const porAno = new Map();
  for (const [id, { ano }] of indice) (porAno.get(ano) || porAno.set(ano, []).get(ano)).push(id);
  return { catalogo, indice, porAno };
}

/** Catálogo em memória; uma falha fica guardada por 1 minuto, para não reler e validar a cada requisição. */
export function carregarCatalogoServidor(env = process.env, agora = Date.now()) {
  if (cache) return cache;
  if (falhouEm && agora - falhouEm < RELER_FALHA_MS) return null;
  try {
    cache = prepararCatalogo(JSON.parse(readFileSync(ARQUIVO, 'utf8')), env);
  } catch (erro) {
    console.error('[jogos] catálogo não carregou:', erro.message);
    cache = null;
  }
  if (!cache) {
    falhouEm = agora;
    reportarErro('Catálogo do Disco de Ouro indisponível. Veja o motivo no log.', { origem: 'jogos:catalogo' });
  }
  return cache;
}
