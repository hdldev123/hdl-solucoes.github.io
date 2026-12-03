// Validação e normalização de documentos do CMS contra o esquema (src/cms/esquema.js).
//
// - validarDocumento(doc): modo ESTRITO, usado pela API antes de gravar. Devolve o documento
//   normalizado (só chaves conhecidas, textos aparados) e a lista de erros por caminho.
// - mesclarComPadrao(doc): modo TOLERANTE, usado pelo site e pela API pública. Nunca falha:
//   seção/campo ausente ou inválido cai no valor padrão. Garante que o site sempre renderiza.
//
// Segurança: o site só renderiza texto via React (escapado). O único vetor de XSS seria um
// href/src com esquema perigoso (javascript:, data:, vbscript:), então links e imagens passam
// por lista de permissão.
import { SECOES, PADRAO, valorVazio } from './esquema.js';
import { comExemplos } from './tokens.js';

const MAX_LINK = 500;
const MAX_TEXTO_PADRAO = 2000;
// Controle C0/C1 (exceto \n e \t) e caracteres de direção bidi usados em spoofing.
const RE_CONTROLE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F‪-‮⁦-⁩]/g;
const RE_EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

function limparTexto(valor, multilinha) {
  let s = String(valor).replace(/\r\n?/g, '\n').replace(RE_CONTROLE, '');
  if (!multilinha) s = s.replace(/[\n\t]+/g, ' ');
  return s.trim();
}

/** Link permitido: âncora, caminho relativo (não protocol-relative), https, mailto ou tel. */
export function linkSeguro(href) {
  if (typeof href !== 'string') return false;
  if (!href || href.length > MAX_LINK || /[\s<>"'`\\]/.test(href.replace(/%20/g, ''))) return false;
  if (/^#[\w\-./]*$/.test(href)) return true;
  if (/^\/(?!\/)[^\s]*$/.test(href)) return true;
  if (/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:[/?#][^\s]*)?$/i.test(href)) return true;
  if (/^mailto:[^\s@]+@[^\s@]+(?:\?[^\s]*)?$/i.test(href)) return true;
  if (/^tel:\+?[\d\s().-]{6,20}$/i.test(href)) return true;
  return false;
}

/** Imagem permitida: https:// ou caminho relativo do próprio site. */
export function imagemSegura(src) {
  if (typeof src !== 'string' || !src || src.length > MAX_LINK || /[\s<>"'`\\]/.test(src)) return false;
  return /^https:\/\/[a-z0-9.-]+(?::\d+)?\/[^\s]*$/i.test(src) || /^\/(?!\/)[^\s]*$/.test(src);
}

function rotuloDe(campo) {
  return campo.rotulo || campo.chave;
}

/**
 * Normaliza um valor de campo. Devolve { valor } ou { erro }.
 * `padrao` é o valor usado quando a entrada está ausente.
 */
function normalizarCampo(campo, entrada, padrao, estrito, caminho, erros) {
  const ausente = entrada === undefined || entrada === null;
  const falhar = (mensagem) => {
    if (estrito) erros.push({ caminho, mensagem });
    return padrao !== undefined ? clonar(padrao) : valorVazio(campo);
  };

  if (ausente) {
    if (estrito && campo.obrigatorio && !(typeof padrao === 'string' && padrao)) {
      erros.push({ caminho, mensagem: `${rotuloDe(campo)} é obrigatório.` });
    }
    return padrao !== undefined ? clonar(padrao) : valorVazio(campo);
  }

  switch (campo.tipo) {
    case 'texto':
    case 'textoLongo': {
      if (typeof entrada !== 'string' && typeof entrada !== 'number') return falhar(`${rotuloDe(campo)} deve ser texto.`);
      const s = limparTexto(entrada, campo.tipo === 'textoLongo');
      const max = campo.max ?? MAX_TEXTO_PADRAO;
      if (s.length > max) return falhar(`${rotuloDe(campo)} passa de ${max} caracteres.`);
      if (!s && campo.obrigatorio) return falhar(`${rotuloDe(campo)} é obrigatório.`);
      return s;
    }
    case 'booleano':
      if (typeof entrada !== 'boolean') return falhar(`${rotuloDe(campo)} deve ser verdadeiro ou falso.`);
      return entrada;
    case 'selecao': {
      const permitido = (campo.opcoes || []).some((o) => o.valor === entrada);
      if (!permitido) return falhar(`${rotuloDe(campo)}: opção inválida.`);
      return entrada;
    }
    case 'link': {
      if (typeof entrada !== 'string') return falhar(`${rotuloDe(campo)} deve ser um link.`);
      const s = entrada.trim();
      if (!s) {
        if (campo.obrigatorio) return falhar(`${rotuloDe(campo)} é obrigatório.`);
        return '';
      }
      // Marcadores ({email}) são validados com um valor de exemplo; o site troca pelo real.
      if (!linkSeguro(comExemplos(s))) return falhar(`${rotuloDe(campo)}: use #âncora, /caminho, https://, mailto: ou tel:.`);
      return s;
    }
    case 'email': {
      if (typeof entrada !== 'string') return falhar(`${rotuloDe(campo)} deve ser um e-mail.`);
      const s = entrada.trim();
      if (!s) {
        if (campo.obrigatorio) return falhar(`${rotuloDe(campo)} é obrigatório.`);
        return '';
      }
      if (s.length > 254 || !RE_EMAIL.test(s)) return falhar(`${rotuloDe(campo)}: e-mail inválido.`);
      return s;
    }
    case 'imagem': {
      if (typeof entrada !== 'string') return falhar(`${rotuloDe(campo)} deve ser uma URL.`);
      const s = entrada.trim();
      if (!s) return '';
      if (!imagemSegura(s)) return falhar(`${rotuloDe(campo)}: use uma URL https:// ou /caminho.`);
      return s;
    }
    case 'listaTexto': {
      if (!Array.isArray(entrada)) return falhar(`${rotuloDe(campo)} deve ser uma lista.`);
      const max = campo.max ?? MAX_TEXTO_PADRAO;
      const itens = [];
      for (let i = 0; i < entrada.length; i++) {
        const v = entrada[i];
        if (typeof v !== 'string') {
          if (estrito) erros.push({ caminho: `${caminho}[${i}]`, mensagem: 'Item deve ser texto.' });
          continue;
        }
        const s = limparTexto(v, Boolean(campo.multilinha));
        if (!s) continue;
        if (s.length > max) {
          if (estrito) erros.push({ caminho: `${caminho}[${i}]`, mensagem: `Item passa de ${max} caracteres.` });
          continue;
        }
        itens.push(s);
      }
      if (campo.maxItens && itens.length > campo.maxItens) {
        return falhar(`${rotuloDe(campo)}: no máximo ${campo.maxItens} itens.`);
      }
      return itens;
    }
    case 'lista': {
      if (!Array.isArray(entrada)) return falhar(`${rotuloDe(campo)} deve ser uma lista.`);
      if (campo.maxItens && entrada.length > campo.maxItens) {
        return falhar(`${rotuloDe(campo)}: no máximo ${campo.maxItens} itens.`);
      }
      if (campo.minItens && entrada.length < campo.minItens) {
        return falhar(`${rotuloDe(campo)}: no mínimo ${campo.minItens} itens.`);
      }
      const itens = [];
      entrada.forEach((item, i) => {
        const caminhoItem = `${caminho}[${i}]`;
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          if (estrito) erros.push({ caminho: caminhoItem, mensagem: 'Item inválido.' });
          return;
        }
        const errosItem = [];
        const saida = normalizarObjeto(campo.campos || [], item, {}, estrito, caminhoItem, errosItem);
        if (estrito) {
          erros.push(...errosItem);
          itens.push(saida);
        } else if (!itemQuebrado(campo.campos || [], item)) {
          // No modo tolerante, descarta item cujos campos obrigatórios não se sustentam.
          itens.push(saida);
        }
      });
      return itens;
    }
    default:
      return falhar(`${rotuloDe(campo)}: tipo de campo desconhecido.`);
  }
}

function itemQuebrado(campos, item) {
  const erros = [];
  normalizarObjeto(campos, item, {}, true, '', erros);
  return campos.some((c) => c.obrigatorio && erros.some((e) => e.caminho === `.${c.chave}` || e.caminho === c.chave));
}

function normalizarObjeto(campos, entrada, padrao, estrito, caminho, erros) {
  const saida = {};
  for (const campo of campos) {
    const caminhoCampo = caminho ? `${caminho}.${campo.chave}` : campo.chave;
    const valorPadrao = padrao && Object.prototype.hasOwnProperty.call(padrao, campo.chave)
      ? padrao[campo.chave]
      : undefined;
    saida[campo.chave] = normalizarCampo(campo, entrada?.[campo.chave], valorPadrao, estrito, caminhoCampo, erros);
  }
  return saida;
}

function clonar(v) {
  return v === undefined ? v : JSON.parse(JSON.stringify(v));
}

function normalizar(doc, estrito) {
  const erros = [];
  const entrada = doc && typeof doc === 'object' && !Array.isArray(doc) ? doc : {};
  if (estrito && entrada !== doc) erros.push({ caminho: '', mensagem: 'Documento inválido.' });
  const documento = {};
  for (const secao of SECOES) {
    const bruto = entrada[secao.id];
    const padraoSecao = PADRAO[secao.id] || {};
    if (bruto === undefined || bruto === null) {
      documento[secao.id] = clonar(padraoSecao);
      continue;
    }
    if (typeof bruto !== 'object' || Array.isArray(bruto)) {
      if (estrito) erros.push({ caminho: secao.id, mensagem: `Seção "${secao.rotulo}" inválida.` });
      documento[secao.id] = clonar(padraoSecao);
      continue;
    }
    // No modo estrito, campos ausentes da seção enviada também caem no padrão (evolução do esquema).
    documento[secao.id] = normalizarObjeto(secao.campos, bruto, padraoSecao, estrito, secao.id, erros);
  }
  return { documento, erros };
}

/** Modo estrito: { ok, documento, erros: [{ caminho, mensagem }] }. */
export function validarDocumento(doc) {
  const { documento, erros } = normalizar(doc, true);
  return { ok: erros.length === 0, documento, erros };
}

/** Modo tolerante: sempre devolve um documento completo e seguro para renderizar. */
export function mesclarComPadrao(doc) {
  return normalizar(doc, false).documento;
}

/** Lista as seções alteradas entre dois documentos (para o log de revisões). */
export function secoesAlteradas(antes, depois) {
  return SECOES
    .filter((s) => JSON.stringify(antes?.[s.id] ?? null) !== JSON.stringify(depois?.[s.id] ?? null))
    .map((s) => s.id);
}
