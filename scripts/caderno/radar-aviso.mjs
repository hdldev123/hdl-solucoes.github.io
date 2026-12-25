// Aviso por e-mail (Brevo) dos assuntos quentes do radar, com o kit de produção de Reel pronto.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { remetente, urlSite } from '../../api/_lib/brevo.js';
import { idDoAssunto, textoDaChave } from '../../api/_lib/caderno/radar.js';

const RAIZ_POSTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/caderno/posts');
const URL_BREVO = 'https://api.brevo.com/v3/smtp/email';
const TTL_AVISADO = 7 * 86400;
const MAX_POR_RODADA = 2;
const PRAZO_RODADA_MS = 5 * 60 * 1000;
const TTL_CONTADOR = 2 * 86400;
const BRT_MS = 3 * 3600 * 1000;
const PADRAO_RADAR = { avisoAtivo: true, destinatarios: [], limiteDia: 3, horaInicio: 7, horaFim: 22 };

const ROTULOS = {
  'recorte-quente': 'Recorte quente comentado',
  testei: 'Testei pra você',
  'explica-60s': 'Explica em 60 segundos',
  'opiniao-dev': 'Opinião de dev',
  'humor-dev': 'Humor de dev',
};
const NIVEIS = { quente: '🔥 Quente', morno: 'Morno', frio: 'Frio' };

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function urlSegura(u) {
  return /^https?:\/\//i.test(String(u || '')) ? esc(u) : '#';
}

export function configDoRadar(config) {
  return { ...PADRAO_RADAR, ...(config?.radar || {}) };
}

function haQuanto(desdeIso, agora) {
  const min = Math.max(0, Math.round((agora.getTime() - Date.parse(desdeIso)) / 60000));
  if (!Number.isFinite(min)) return 'há pouco';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  return h < 48 ? `há ${h} h` : `há ${Math.floor(h / 24)} dias`;
}

/** Texto das fontes do assunto (até `max`), no formato esperado pelo kit. */
export async function extrairTextosDoAssunto(assunto, { max = 3, extrair } = {}) {
  const fn = extrair || (await import('./extrair.mjs')).extrairCluster;
  const itens = (assunto.veiculos || []).map((v) => ({ url: v.url, titulo: v.titulo, fonteNome: v.nome, publicadoEm: v.publicadoEm }));
  const fontes = await fn({ itens }, { max });
  return fontes.map((f) => ({ nome: f.item.fonteNome, url: f.item.url, titulo: f.item.titulo, texto: f.texto }));
}

/** E-mail do aviso (puro): { assunto, html, texto }. */
export function montarEmailAviso(assunto, kit, { site = '', agora = new Date(), traducao = null } = {}) {
  const tituloPt = traducao?.titulo || '';
  const base = String(site || '').replace(/\/+$/, '');
  const rotulo = NIVEIS[assunto.nivel] || assunto.nivel;
  const quando = haQuanto(assunto.primeiroVisto, agora);
  const veic = assunto.veiculos || [];
  const linkPost = assunto.slug ? `${base}/caderno/${assunto.slug}` : '';
  const linkRadar = `${base}/admin/#/radar`;
  const fontes = veic.map((v) => `<li><a href="${urlSegura(v.url)}">${esc(v.nome)}</a> — ${esc(v.titulo)}</li>`).join('');

  let blocoKit;
  if (kit) {
    const roteiro = (kit.roteiro || []).map((c) => `<tr><td>${esc(c.cena)}</td><td>${esc(c.fala)}</td><td>${esc(c.tela)}</td><td>${esc(c.segundos)} s</td></tr>`).join('');
    const imagens = (kit.imagemOficial || []).map((i) => `<li><strong>${esc(i.onde)}</strong>: ${esc(i.dica)}</li>`).join('');
    blocoKit = `
<h2>Formato: ${esc(ROTULOS[kit.formato] || kit.formato)}</h2>
<p>${esc(kit.motivoFormato)}</p>
<h3>Ganchos</h3><ol>${(kit.ganchos || []).map((g) => `<li>${esc(g)}</li>`).join('')}</ol>
<h3>Roteiro (${esc(kit.duracaoSegundos)} s)</h3>
<table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse"><tr><th>Cena</th><th>Fala</th><th>Tela</th><th>Tempo</th></tr>${roteiro}</table>
<h3>Imagem oficial</h3><ul>${imagens}</ul>
<h3>Direitos</h3><p>${esc(kit.direitos)}</p>
<h3>Legenda</h3><pre style="white-space:pre-wrap;background:#f4f4f4;padding:12px">${esc(kit.legenda)}</pre>`;
  } else {
    blocoKit = '<p><em>O kit de produção não pôde ser gerado desta vez. Abra o Radar no CMS para tentar de novo.</em></p>';
  }

  const html = `<!doctype html><html lang="pt-BR"><body style="font-family:Arial,sans-serif;max-width:680px;margin:auto;color:#111">
<p><strong>${esc(rotulo)}</strong> · placar ${esc(assunto.placar)} · ${esc(assunto.nVeiculos)} veículos · apareceu ${esc(quando)}</p>
<h1>${esc(tituloPt || assunto.titulo)}</h1>
${tituloPt ? `<p style="color:#666;font-size:13px">Manchete original: ${esc(assunto.titulo)}</p>` : ''}
${tituloPt && traducao.resumo ? `<p>${esc(traducao.resumo)}</p>` : ''}
<h3>Fontes</h3><ul>${fontes}</ul>
${linkPost ? `<p>Matéria no Caderno: <a href="${urlSegura(linkPost)}">${esc(linkPost)}</a></p>` : ''}
${blocoKit}
<p><a href="${urlSegura(linkRadar)}">Abrir o Radar no CMS</a></p>
</body></html>`;

  const linhas = [
    `${rotulo} · placar ${assunto.placar} · ${assunto.nVeiculos} veículos · apareceu ${quando}`,
    tituloPt || assunto.titulo,
    ...(tituloPt ? [`Manchete original: ${assunto.titulo}`, ...(traducao.resumo ? ['', traducao.resumo] : [])] : []),
    '',
    'Fontes:',
    ...veic.map((v) => `- ${v.nome}: ${v.url}`),
  ];
  if (linkPost) linhas.push('', `Matéria no Caderno: ${linkPost}`);
  if (kit) {
    linhas.push('', `Formato: ${ROTULOS[kit.formato] || kit.formato} — ${kit.motivoFormato}`, '', 'Ganchos:', ...(kit.ganchos || []).map((g, i) => `${i + 1}. ${g}`), '', 'Roteiro:');
    for (const c of kit.roteiro || []) linhas.push(`${c.cena}. [${c.segundos} s] Fala: ${c.fala} | Tela: ${c.tela}`);
    linhas.push('', 'Imagem oficial:', ...(kit.imagemOficial || []).map((i) => `- ${i.onde}: ${i.dica}`), '', `Direitos: ${kit.direitos}`, '', 'Legenda:', kit.legenda);
  }
  linhas.push('', `Radar no CMS: ${linkRadar}`);
  return { assunto: `Assunto quente: ${tituloPt || assunto.titulo}`, html, texto: linhas.join('\n') };
}

async function lerPost(slug) {
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) return null;
  try {
    return JSON.parse(await readFile(path.join(RAIZ_POSTS, `${slug}.json`), 'utf8'));
  } catch {
    return null;
  }
}

async function obterKit(assunto, ctx) {
  const { redis, gerarKit, salvarKit, lerKit, extrairTextos, env, fetchFn, agora } = ctx;
  const existente = await lerKit(redis, assunto.chave);
  if (existente) return existente;
  const textos = await extrairTextos(assunto);
  const post = await lerPost(assunto.slug);
  const kit = await gerarKit(assunto, { post, textos, env, fetchFn, agora, orcamentoMs: 120_000 });
  try {
    await salvarKit(redis, kit);
  } catch (e) {
    console.warn(`AVISO: kit gerado mas não salvo: ${e?.message || e}`);
  }
  return kit;
}

const temVeiculoPt = (assunto) => (assunto.veiculos || []).some((v) => String(v?.idioma || '').toLowerCase().startsWith('pt'));

/** Tradução do assunto só em inglês: cache ou IA; qualquer falha mantém o original (null). */
async function obterTraducao(assunto, ctx) {
  if (temVeiculoPt(assunto)) return null;
  const { redis, traduzirAssunto, lerTraducao, salvarTraducao, env, fetchFn } = ctx;
  try {
    const existente = await lerTraducao(redis, assunto.chave);
    if (existente) return existente;
    const t = await traduzirAssunto(assunto, { env, fetchFn });
    try {
      await salvarTraducao(redis, assunto.chave, t);
    } catch (e) {
      console.warn(`AVISO: tradução gerada mas não salva: ${e?.message || e}`);
    }
    return t;
  } catch (e) {
    console.warn(`AVISO: tradução não gerada para "${assunto.titulo}": ${e?.mensagem || e?.message || e}`);
    return null;
  }
}

async function enviarEmail(email, destinatarios, { env, fetchFn }) {
  const resp = await fetchFn(URL_BREVO, {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: remetente(env), to: destinatarios.map((e) => ({ email: e })), subject: email.assunto, htmlContent: email.html, textContent: email.texto, tags: ['caderno-radar'] }),
    signal: AbortSignal.timeout(15000),
  });
  if (!resp.ok) throw new Error(`Brevo respondeu ${resp.status}`);
}

async function padraoPodeAvisar() {
  try {
    const m = await import('../../api/_lib/caderno/agenda.js');
    if (typeof m.podeAvisarRadar === 'function') return m.podeAvisarRadar;
  } catch { /* módulo indisponível: usa a regra local */ }
  return (config, { agora }) => {
    const r = configDoRadar(config);
    if (!r.avisoAtivo) return { pode: false, motivo: 'aviso desativado no CMS' };
    if (!r.destinatarios.length) return { pode: false, motivo: 'sem destinatários' };
    const h = new Date(agora.getTime() - BRT_MS).getUTCHours();
    return h >= r.horaInicio && h <= r.horaFim ? { pode: true, motivo: '' } : { pode: false, motivo: 'fora da janela de horário' };
  };
}

/** Avisa por e-mail cada assunto quente ainda não avisado. Nunca lança; devolve { enviados, motivo }. */
export async function avisarAssuntosQuentes({ redis, radar, config, env = process.env, agora = new Date(), fetchFn = globalThis.fetch, gerarKit, salvarKit, lerKit, extrairTextos, traduzirAssunto, lerTraducao, salvarTraducao, podeAvisarRadar, agoraMs = () => Date.now() } = {}) {
  const inicioMs = agoraMs();
  try {
    const cfg = configDoRadar(config);
    const quentes = (radar?.assuntos || []).filter((a) => a.nivel === 'quente');
    if (!quentes.length) return { enviados: 0, motivo: 'nenhum assunto quente' };
    if (!redis) {
      console.warn('AVISO: sem Redis; avisos do radar desativados.');
      return { enviados: 0, motivo: 'sem Redis' };
    }
    if (!env.BREVO_API_KEY) {
      console.warn('AVISO: BREVO_API_KEY não definida; aviso do radar não enviado.');
      return { enviados: 0, motivo: 'sem BREVO_API_KEY' };
    }
    const pode = podeAvisarRadar || (await padraoPodeAvisar());
    const { pode: liberado, motivo } = pode(config, { agora });
    if (!liberado) {
      console.log(`Radar: e-mail não enviado: ${motivo}.`); // horário ou aviso desligado: é o esperado
      return { enviados: 0, motivo };
    }
    const destinatarios = cfg.destinatarios;
    if (!destinatarios.length) {
      console.warn('AVISO: radar sem destinatários configurados; nada enviado.');
      return { enviados: 0, motivo: 'sem destinatários' };
    }

    if (!gerarKit || !salvarKit || !lerKit) {
      const kitMod = await import('../../api/_lib/caderno/kit.js');
      gerarKit ||= kitMod.gerarKit;
      salvarKit ||= kitMod.salvarKit;
      lerKit ||= kitMod.lerKit;
    }
    if (!traduzirAssunto || !lerTraducao || !salvarTraducao) {
      const trad = await import('../../api/_lib/caderno/traducao.js');
      traduzirAssunto ||= trad.traduzirAssunto;
      lerTraducao ||= trad.lerTraducao;
      salvarTraducao ||= trad.salvarTraducao;
    }
    extrairTextos ||= (a) => extrairTextosDoAssunto(a);
    const site = urlSite(env);
    const chaveContador = `caderno:radar:avisos:${new Date(agora.getTime() - BRT_MS).toISOString().slice(0, 10)}`;
    const ctx = { redis, gerarKit, salvarKit, lerKit, extrairTextos, traduzirAssunto, lerTraducao, salvarTraducao, env, fetchFn, agora };

    let enviados = 0;
    let parou = '';
    for (const assunto of quentes) {
      if (Number((await redis.get(chaveContador)) || 0) >= cfg.limiteDia) {
        parou = 'limite diário atingido';
        break;
      }
      if (enviados >= MAX_POR_RODADA) {
        parou = 'limite por rodada atingido';
        break;
      }
      if (agoraMs() - inicioMs >= PRAZO_RODADA_MS) {
        parou = 'prazo da rodada esgotado';
        break;
      }
      const chaveAvisado = `caderno:radar:avisado:${textoDaChave(assunto.chave)}`;
      const chavesUrl = [...new Set((assunto.veiculos || []).map((v) => v?.url).filter(Boolean))].map((url) => `caderno:radar:avisado-url:${idDoAssunto([{ url }])}`);
      let urlJaAvisada = false;
      for (const k of chavesUrl) {
        if (await redis.get(k)) { urlJaAvisada = true; break; }
      }
      if (urlJaAvisada) continue;
      const marcou = await redis.set(chaveAvisado, '1', { nx: true, ex: TTL_AVISADO });
      if (!marcou) continue;
      for (const k of chavesUrl) await redis.set(k, '1', { ex: TTL_AVISADO });
      try {
        let kit = null;
        try {
          kit = await obterKit(assunto, ctx);
        } catch (e) {
          console.warn(`AVISO: kit não gerado para "${assunto.titulo}": ${e?.mensagem || e?.message || e}`);
        }
        const traducao = await obterTraducao(assunto, ctx);
        await enviarEmail(montarEmailAviso(assunto, kit, { site, agora, traducao }), destinatarios, { env, fetchFn });
        enviados++;
        await redis.incr(chaveContador);
        await redis.expire(chaveContador, TTL_CONTADOR);
        console.log(`Radar: aviso enviado — ${assunto.titulo}`);
      } catch (e) {
        console.warn(`AVISO: falha ao avisar "${assunto.titulo}": ${e?.message || e}`);
        try {
          await redis.del(chaveAvisado);
          for (const k of chavesUrl) await redis.del(k);
        } catch { /* melhor esforço */ }
        parou = 'falha no envio';
        break;
      }
    }
    return { enviados, motivo: parou };
  } catch (e) {
    console.warn(`AVISO: aviso do radar falhou: ${e?.message || e}`);
    return { enviados: 0, motivo: 'erro inesperado' };
  }
}
