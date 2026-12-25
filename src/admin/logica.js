// Lógica pura do painel (sem JSX, sem DOM): roteamento por hash, erros por caminho,
// manipulação de listas, formatação. Testada em logica.test.mjs.
import { SECOES_POR_ID } from '../cms/esquema.js';

/* ---------------- Rotas ---------------- */

const ROTAS_SIMPLES = ['conteudo', 'estrutura', 'configuracao', 'revisoes', 'midia', 'pessoas', 'registro', 'agendamentos', 'datas', 'radar', 'conta'];

/** '#/editar/hero' -> { nome: 'editar', param: 'hero' }. Hash desconhecido vira 'naoEncontrada'. */
/** Endereço completo de uma URL da biblioteca (as da loja privada são caminhos como /api/cms/midia-arquivo?p=...). */
export function urlAbsoluta(url, origem) {
  try {
    return new URL(String(url || ''), origem).href;
  } catch {
    return String(url || '');
  }
}

export function parseHash(hash) {
  const limpo = String(hash || '').replace(/^#\/?/, '').replace(/\/+$/, '');
  if (!limpo) return { nome: 'inicio', param: null };
  const [nome, ...resto] = limpo.split('/');
  let param = null;
  if (resto.length) {
    try { param = decodeURIComponent(resto.join('/')); } catch { return { nome: 'naoEncontrada', param: null }; }
  }
  if (nome === 'editar' && param) return { nome: 'editar', param };
  if (nome === 'revisoes' && param) return { nome: 'revisao', param };
  if (ROTAS_SIMPLES.includes(nome) && !param) return { nome, param: null };
  return { nome: 'naoEncontrada', param: null };
}

export function hashPara(nome, param) {
  if (nome === 'inicio') return '#/';
  if (nome === 'editar') return `#/editar/${encodeURIComponent(param)}`;
  if (nome === 'revisao') return `#/revisoes/${encodeURIComponent(param)}`;
  return `#/${nome}`;
}

/* ---------------- Erros por caminho ---------------- */

/** [{caminho, mensagem}] -> { caminho: [mensagens] } */
export function agruparErros(erros) {
  const mapa = {};
  for (const e of erros || []) {
    (mapa[e.caminho] ||= []).push(e.mensagem);
  }
  return mapa;
}

/** Erros cujo caminho é o prefixo ou está abaixo dele ("a.b" cobre "a.b[0].c"). */
export function errosSob(erros, prefixo) {
  return (erros || []).filter((e) => e.caminho === prefixo
    || e.caminho.startsWith(`${prefixo}.`)
    || e.caminho.startsWith(`${prefixo}[`));
}

/** Seção (id) à qual pertence um caminho de erro. */
export function secaoDoCaminho(caminho) {
  return String(caminho).split(/[.[]/)[0];
}

export const caminhoCampo = (base, chave) => (base ? `${base}.${chave}` : chave);
export const caminhoItem = (base, i) => `${base}[${i}]`;
export const idDoCampo = (caminho) => `adm-f-${String(caminho).replace(/[^\w]+/g, '-').replace(/-+$/, '')}`;

/* ---------------- Listas ---------------- */

export function moverItem(lista, de, para) {
  if (de === para || de < 0 || para < 0 || de >= lista.length || para >= lista.length) return lista;
  const copia = lista.slice();
  const [item] = copia.splice(de, 1);
  copia.splice(para, 0, item);
  return copia;
}

export function removerItem(lista, indice) {
  if (indice < 0 || indice >= lista.length) return lista;
  return lista.filter((_, i) => i !== indice);
}

export function atualizarItem(lista, indice, novo) {
  return lista.map((v, i) => (i === indice ? novo : v));
}

// Chaves estáveis para itens de lista (itens não têm id): sobrevivem a mover/editar.
const chaves = new WeakMap();
let contador = 0;
export function chaveItem(item) {
  if (item === null || typeof item !== 'object') return String(item);
  if (!chaves.has(item)) chaves.set(item, `i${++contador}`);
  return chaves.get(item);
}
/** Faz `novo` herdar a chave de `antigo` (ao editar um subcampo, o objeto é recriado). */
export function herdarChave(novo, antigo) {
  if (antigo && typeof antigo === 'object') chaves.set(novo, chaveItem(antigo));
  return novo;
}

/** Título do item = primeiro campo de texto preenchido; senão "Rótulo N". */
export function tituloDoItem(campoLista, item, indice) {
  const candidato = (campoLista.campos || []).find((c) => (c.tipo === 'texto' || c.tipo === 'textoLongo')
    && typeof item?.[c.chave] === 'string' && item[c.chave].trim());
  if (candidato) {
    const t = item[candidato.chave].trim().replace(/\s+/g, ' ');
    return t.length > 70 ? `${t.slice(0, 69)}…` : t;
  }
  return `${campoLista.rotuloItem || 'Item'} ${indice + 1}`;
}

/* ---------------- Comparação ---------------- */

export const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/* ---------------- Formatação ---------------- */

const fmtData = typeof Intl !== 'undefined'
  ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  : null;

export function formatarData(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return fmtData ? fmtData.format(d) : d.toISOString();
}

export function formatarTamanho(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0).replace('.', ',')} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

export function formatarEspera(segundos) {
  const s = Math.max(1, Math.ceil(Number(segundos) || 0));
  if (s < 60) return `${s} segundo${s === 1 ? '' : 's'}`;
  const m = Math.ceil(s / 60);
  return `${m} minuto${m === 1 ? '' : 's'}`;
}

export function rotuloSecao(id) {
  return SECOES_POR_ID[id]?.rotulo || id;
}

export function rotulosSecoes(ids) {
  return (ids || []).map(rotuloSecao);
}

export const ROTULOS_ACAO = {
  instalar: 'Instalação do painel',
  entrar: 'Entrada',
  'entrar-falha': 'Falha de entrada',
  sair: 'Saída',
  senha: 'Troca de senha',
  rascunho: 'Rascunho salvo',
  publicar: 'Publicação',
  descartar: 'Rascunho descartado',
  reverter: 'Reversão',
  'usuario-criar': 'Pessoa adicionada',
  'usuario-atualizar': 'Pessoa atualizada',
  'usuario-senha': 'Senha de pessoa redefinida',
  'usuario-desativar': 'Pessoa desativada',
  'usuario-ativar': 'Pessoa reativada',
  'midia-enviar': 'Imagem enviada',
  'midia-remover': 'Imagem removida',
  'agenda-salvar': 'Alterou os agendamentos',
  'data-criar': 'Criou uma data comemorativa',
  'data-salvar': 'Alterou uma data comemorativa',
  'data-excluir': 'Excluiu uma data comemorativa',
  'radar-kit': 'Gerou um kit de Reel no radar',
  '2fa-cadastrar': 'Verificação em 2 etapas cadastrada',
  'usuario-zerar-2fa': 'Verificação em 2 etapas redefinida',
};

export const rotuloAcao = (acao) => ROTULOS_ACAO[acao] || acao;

export const ROTULOS_ESTADO = { rascunho: 'Rascunho', publicada: 'Publicada', revertida: 'Revertida' };

/* ---------------- Mídia ---------------- */

export const TIPOS_IMAGEM = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];
export const MAX_BYTES_MIDIA = 4 * 1024 * 1024;

/** Devolve mensagem de erro ou null. */
export function validarArquivoMidia(arquivo) {
  if (!arquivo) return 'Nenhum arquivo selecionado.';
  if (!TIPOS_IMAGEM.includes(arquivo.type)) return `"${arquivo.name}": use PNG, JPEG, WebP, GIF ou AVIF (SVG não é aceito).`;
  if (arquivo.size > MAX_BYTES_MIDIA) return `"${arquivo.name}" tem ${formatarTamanho(arquivo.size)}; o limite é 4 MB.`;
  if (arquivo.size === 0) return `"${arquivo.name}" está vazio.`;
  return null;
}

export function emailValido(s) {
  return /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/.test(String(s || '').trim());
}

/** Linhas legíveis para uma lista de erros de validação ("Seção: mensagem"). */
export function linhasDeErros(erros, limite = 8) {
  const linhas = (erros || []).map((e) => `${rotuloSecao(secaoDoCaminho(e.caminho))}: ${e.mensagem}`);
  return linhas.length > limite ? [...linhas.slice(0, limite), `…e mais ${linhas.length - limite}.`] : linhas;
}
