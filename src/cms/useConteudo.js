// Carregamento do conteúdo do CMS no site público.
// Estratégia: cache local para renderizar na hora, rede para atualizar, PADRAO como último recurso.

import { useEffect, useState } from 'react';
import { PADRAO } from './esquema.js';
import { mesclarComPadrao } from './validar.js';

const CHAVE_CACHE = 'hdl-cms-conteudo';
const TIMEOUT_REDE_MS = 4000;
// Primeira visita (sem cache): o fetch já saiu do index.html em paralelo ao bundle e costuma
// chegar antes; se demorar, libera a página com o PADRAO para não atrasar a pintura.
const ESPERA_SEM_CACHE_MS = 700;

/** Modo prévia: a URL traz ?cms-previa=1. */
export function emModoPrevia() {
  try {
    return new URLSearchParams(window.location.search).get('cms-previa') === '1';
  } catch {
    return false;
  }
}

function lerCache() {
  try {
    const bruto = window.localStorage.getItem(CHAVE_CACHE);
    if (!bruto) return null;
    const dado = JSON.parse(bruto);
    return dado && typeof dado === 'object' && dado.documento ? dado : null;
  } catch {
    return null;
  }
}

function gravarCache(revisao, documento) {
  try {
    window.localStorage.setItem(CHAVE_CACHE, JSON.stringify({ revisao, documento }));
  } catch {
    // Modo privado ou cota cheia: o cache é só uma otimização.
  }
}

/** fetch com timeout; devolve a Response ou null em qualquer falha de rede. */
async function buscarComTimeout(url, opcoes = {}) {
  const controlador = new AbortController();
  const timer = window.setTimeout(() => controlador.abort(), TIMEOUT_REDE_MS);
  try {
    return await fetch(url, { ...opcoes, signal: controlador.signal });
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Conteúdo publicado. Reaproveita a requisição disparada pelo index.html (window.__hdlCms)
 * quando existe. Devolve { documento, revisao } ou null em caso de falha.
 */
export async function carregarConteudoPublicado() {
  try {
    let dados = null;
    if (window.__hdlCms) {
      // Corrida contra o timeout para nunca ficar preso numa promessa pendente.
      dados = await Promise.race([
        window.__hdlCms,
        new Promise((resolve) => window.setTimeout(() => resolve(null), TIMEOUT_REDE_MS)),
      ]);
      // A promessa só vale uma vez; depois disso, busca normalmente.
      window.__hdlCms = null;
    }
    if (!dados) {
      // no-cache: revalida sempre; nunca usa uma cópia velha do cache HTTP do navegador.
      const resposta = await buscarComTimeout('/api/cms/publico', { cache: 'no-cache', headers: { Accept: 'application/json' } });
      dados = resposta && resposta.ok ? await resposta.json() : null;
    }
    if (!dados || typeof dados !== 'object' || !dados.documento) return null;
    return { documento: mesclarComPadrao(dados.documento), revisao: dados.revisao ?? null };
  } catch {
    return null;
  }
}

/** Rascunho para a prévia. Devolve { documento } ou null (sem sessão/porta, erro ou rede). */
async function carregarRascunho() {
  const resposta = await buscarComTimeout('/api/cms/rascunho', {
    cache: 'no-store',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  if (!resposta || !resposta.ok) return null;
  try {
    const dados = await resposta.json();
    return dados?.documento ? { documento: mesclarComPadrao(dados.documento) } : null;
  } catch {
    return null;
  }
}

export function useConteudo() {
  // Prévia só vale quando o rascunho carrega de fato (sessão válida no painel). Para qualquer
  // outra pessoa, ?cms-previa=1 não muda nada: sem faixa e com a manutenção valendo.
  const [previaSolicitada] = useState(emModoPrevia);
  const [previa, setPrevia] = useState(false);
  const [estado, setEstado] = useState(() => {
    const cache = previaSolicitada ? null : lerCache();
    return cache
      ? { conteudo: mesclarComPadrao(cache.documento), pronto: true }
      : { conteudo: PADRAO, pronto: false };
  });

  useEffect(() => {
    let cancelado = false;

    // Sem cache: espera um pouco pela rede e depois libera a página com o PADRAO.
    const timer = window.setTimeout(() => {
      if (!cancelado) setEstado((atual) => (atual.pronto ? atual : { ...atual, pronto: true }));
    }, ESPERA_SEM_CACHE_MS);

    const aplicar = (documento) => {
      if (!cancelado) setEstado({ conteudo: documento, pronto: true });
    };

    (async () => {
      if (previaSolicitada) {
        const rascunho = await carregarRascunho();
        if (rascunho?.documento) {
          if (!cancelado) setPrevia(true);
          aplicar(rascunho.documento);
          return;
        }
      }
      const publicado = await carregarConteudoPublicado();
      if (publicado) {
        if (!previaSolicitada) gravarCache(publicado.revisao, publicado.documento);
        aplicar(publicado.documento);
      } else if (!cancelado) {
        setEstado((atual) => (atual.pronto ? atual : { ...atual, pronto: true }));
      }
    })();

    return () => {
      cancelado = true;
      window.clearTimeout(timer);
    };
  }, [previaSolicitada]);

  return { conteudo: estado.conteudo, pronto: estado.pronto, previa };
}
