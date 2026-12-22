// Monta o HTML (e assunto/preview/texto) do resumo diário e do resumo mensal do Caderno HDL.
// E-mail robusto: tabelas, estilos inline, 600px, sem JS, sem imagens obrigatórias.
//
// O envio é em lote (Brevo): o HTML é igual para o grupo e os links de cada assinante vêm de
// placeholders `{{ params.X }}` preenchidos por versão. Eles NUNCA passam por `esc()`.
import { notaRelevancia, zonaDe } from '../../src/caderno/relevancia.js';

export const ROTULOS = {
  ia: 'Inteligência Artificial',
  seguranca: 'Segurança',
  desenvolvimento: 'Desenvolvimento',
  nuvem: 'Nuvem & Infra',
  hardware: 'Hardware',
  mobile: 'Mobile',
  negocios: 'Negócios & Startups',
  ciencia: 'Ciência & Espaço',
};

/** Placeholders de params por assinante usados no HTML e no texto. */
export const P = {
  prefs: '{{ params.LINK_PREFS }}',
  pausar: '{{ params.LINK_PAUSAR }}',
  cancelar: '{{ params.LINK_CANCELAR }}',
  des: (i) => `{{ params.DES_${i} }}`,
};

const MARINHO = '#111926';
const AMBAR = '#F9BC20';
const FUNDO = '#F7F7F4';
const TITULO = "'Sora','Segoe UI',Arial,sans-serif";
const TEXTO = "'Inter','Segoe UI',Arial,sans-serif";
const UTM_DIARIO = 'utm_source=newsletter&utm_medium=email&utm_campaign=resumo-diario';
const URL_INSTAGRAM = 'https://www.instagram.com/hdlsolucoes/?utm_source=newsletter&utm_medium=email&utm_campaign=caderno';
const UTM_MENSAL = 'utm_source=newsletter&utm_medium=email&utm_campaign=resumo-mensal';

export function esc(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    // O Brevo processa `{{ }}` e `{% %}` no htmlContent quando há params: chaves vindas de notícia viram entidades.
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;');
}

/** Texto puro e assunto não têm entidades: chaves de notícia viram parênteses (mesmo motivo do `esc`). */
export function semChaves(valor) {
  return String(valor ?? '').replace(/\{/g, '(').replace(/\}/g, ')');
}

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

/** Data em BRT (UTC-3, sem horário de verão). */
export function partesBRT(data) {
  const d = new Date(data.getTime() - 3 * 3600 * 1000);
  return { dia: d.getUTCDate(), mes: d.getUTCMonth() + 1, ano: d.getUTCFullYear(), semana: d.getUTCDay() };
}

export function dataPorExtenso(data) {
  const p = partesBRT(data);
  return `${DIAS[p.semana]}, ${p.dia} de ${MESES[p.mes - 1]} de ${p.ano}`;
}

function url(site, caminho, utm) {
  const sep = caminho.includes('?') ? '&' : '?';
  return `${site}${caminho}${sep}${utm}`;
}

export function montarAssunto(posts) {
  const extras = posts.length - 1;
  let assunto = `Caderno HDL: ${semChaves(posts[0].titulo)}`;
  if (extras > 0) assunto += ` e mais ${extras} ${extras === 1 ? 'notícia' : 'notícias'}`;
  return assunto;
}

function meta(post) {
  const n = post.fontes?.length || 0;
  const partes = [];
  if (post.tempoLeitura) partes.push(`${post.tempoLeitura} min de leitura`);
  if (n) partes.push(`${n} ${n === 1 ? 'fonte' : 'fontes'}`);
  return partes.join(' · ');
}

function pilula(post, mostrarZona) {
  const rotulo = ROTULOS[post.categoria] || post.categoria || 'Tecnologia';
  const base = `display:inline-block;font-family:${TEXTO};font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;line-height:1;padding:6px 10px;border-radius:999px;`;
  let html = `<span class="pilula" style="${base}background-color:#FFF4D1;color:#5C4300;">${esc(rotulo)}</span>`;
  if (mostrarZona) {
    const zona = zonaDe(notaRelevancia(post));
    if (zona.id !== 'tudo') {
      html += ` <span class="pilula-zona" style="${base}background-color:#E4E9F2;color:${MARINHO};">${esc(zona.nome)}</span>`;
    }
  }
  return html;
}

function botao(href, texto) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background-color:${AMBAR};border-radius:8px;"><a href="${esc(href)}" style="display:inline-block;padding:12px 22px;font-family:${TEXTO};font-size:14px;font-weight:700;color:${MARINHO};text-decoration:none;border-radius:8px;">${esc(texto)}</a></td></tr></table>`;
}

function linkDesinteresse(i, comLinks) {
  if (!comLinks) return '';
  return `<p style="margin:10px 0 0 0;font-family:${TEXTO};font-size:12px;"><a href="${P.des(i)}" class="suave" style="color:#6B7280;text-decoration:underline;">Isso não me interessou</a></p>`;
}

function cartaoDestaque(post, i, { site, utm, rotulo, zona, comLinks }) {
  const href = url(site, `/caderno/${post.slug}/`, utm);
  return `<tr><td style="padding:0 0 20px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="cartao" style="background-color:#FFFFFF;border:1px solid #E7E5DD;border-radius:14px;">
<tr><td style="height:6px;line-height:6px;font-size:0;background-color:${AMBAR};border-radius:14px 14px 0 0;">&nbsp;</td></tr>
<tr><td style="padding:26px 28px 28px 28px;">
<p class="suave" style="margin:0 0 14px 0;font-family:${TEXTO};font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#8A6500;">${esc(rotulo)}</p>
<p style="margin:0 0 16px 0;">${pilula(post, zona)}</p>
<h2 class="txt-forte" style="margin:0 0 12px 0;font-family:${TITULO};font-size:25px;line-height:1.25;font-weight:700;color:${MARINHO};"><a href="${esc(href)}" class="txt-forte" style="color:${MARINHO};text-decoration:none;">${esc(post.titulo)}</a></h2>
<p class="txt" style="margin:0 0 18px 0;font-family:${TEXTO};font-size:16px;line-height:1.6;color:#3A4352;">${esc(post.resumo || post.subtitulo)}</p>
<p class="suave" style="margin:0 0 20px 0;font-family:${TEXTO};font-size:13px;color:#6B7280;">${esc(meta(post))}</p>
${botao(href, 'Ler notícia completa')}
${linkDesinteresse(i, comLinks)}
</td></tr></table></td></tr>`;
}

function cartaoComum(post, i, { site, utm, zona, comLinks }) {
  const href = url(site, `/caderno/${post.slug}/`, utm);
  return `<tr><td style="padding:0 0 14px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="cartao" style="background-color:#FFFFFF;border:1px solid #E7E5DD;border-radius:12px;">
<tr><td style="padding:20px 24px 22px 24px;">
<p style="margin:0 0 12px 0;">${pilula(post, zona)}</p>
<h3 class="txt-forte" style="margin:0 0 8px 0;font-family:${TITULO};font-size:18px;line-height:1.35;font-weight:700;color:${MARINHO};"><a href="${esc(href)}" class="txt-forte" style="color:${MARINHO};text-decoration:none;">${esc(post.titulo)}</a></h3>
<p class="txt" style="margin:0 0 12px 0;font-family:${TEXTO};font-size:14px;line-height:1.6;color:#3A4352;">${esc(post.resumo || post.subtitulo)}</p>
<p class="suave" style="margin:0;font-family:${TEXTO};font-size:13px;color:#6B7280;">${esc(meta(post))} &nbsp;·&nbsp; <a href="${esc(href)}" class="link" style="color:#8A5A00;font-weight:700;text-decoration:underline;">Ler notícia completa &rarr;</a></p>
${linkDesinteresse(i, comLinks)}
</td></tr></table></td></tr>`;
}

function caixaPorQue(htmlInterno) {
  return `<tr><td style="padding:0 0 18px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="caixa" style="background-color:#FFF8E1;border:1px solid #F3DFA2;border-radius:10px;">
<tr><td style="padding:14px 18px;">
<p class="txt-caixa" style="margin:0 0 4px 0;font-family:${TEXTO};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#8A6500;">Por que este e-mail chegou</p>
<p class="txt-caixa" style="margin:0;font-family:${TEXTO};font-size:14px;line-height:1.5;color:#3A4352;">${htmlInterno}</p>
</td></tr></table></td></tr>`;
}

function linkTexto(href, texto) {
  return `<a href="${href}" class="link" style="color:#8A5A00;font-weight:700;text-decoration:underline;">${esc(texto)}</a>`;
}

function montarHtml({ assunto, previewText, subtitulo, quando, intro, porQue, cartoes, site, utm }) {
  const todas = url(site, '/caderno/', utm);
  const lk = (href, t) => `<a href="${href}" class="suave" style="color:#6B7280;text-decoration:underline;">${esc(t)}</a>`;
  return `<!DOCTYPE html>
<html lang="pt-BR" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(assunto)}</title>
<style>
@media (max-width:620px){.container{width:100%!important}.pad{padding-left:16px!important;padding-right:16px!important}}
@media (prefers-color-scheme:dark){
body,.fundo{background-color:#0B1018!important}
.cartao{background-color:#182130!important;border-color:#2A3446!important}
.caixa{background-color:#2A2410!important;border-color:#4A3E16!important}
.txt{color:#C9D1DE!important}
.txt-caixa{color:#E5E9F0!important}
.txt-forte,.txt-forte a{color:#FFFFFF!important}
.suave{color:#98A2B3!important}
.link{color:#F9BC20!important}
.pilula{background-color:#3A2F0E!important;color:#F9D870!important}
.pilula-zona{background-color:#2A3446!important;color:#E5E9F0!important}
}
</style>
</head>
<body class="fundo" style="margin:0;padding:0;background-color:${FUNDO};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${FUNDO};">${esc(previewText)}&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="fundo" style="background-color:${FUNDO};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="container" style="width:600px;max-width:100%;">
<tr><td class="pad" style="background-color:${MARINHO};border-radius:14px;border-top:4px solid ${AMBAR};padding:28px 32px 26px 32px;">
<p style="margin:0 0 6px 0;font-family:${TITULO};font-size:26px;line-height:1.1;font-weight:800;color:#FFFFFF;">Caderno <span style="color:${AMBAR};">HDL</span></p>
<p style="margin:0 0 14px 0;font-family:${TEXTO};font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#9AA6B8;">${esc(subtitulo)}</p>
<p style="margin:0;font-family:${TEXTO};font-size:14px;color:#E5E9F0;">${esc(quando)}</p>
</td></tr>
<tr><td style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
${caixaPorQue(porQue)}
<tr><td class="pad" style="padding:0 4px 16px 4px;"><p class="txt" style="margin:0;font-family:${TEXTO};font-size:15px;line-height:1.5;color:#3A4352;">${esc(intro)}</p></td></tr>
${cartoes}
<tr><td align="center" style="padding:10px 0 26px 0;">
<a href="${esc(todas)}" class="link" style="font-family:${TEXTO};font-size:14px;font-weight:700;color:#8A5A00;text-decoration:underline;">Ver todas as notícias &rarr;</a>
</td></tr>
<tr><td class="pad" style="border-top:1px solid #E1DFD6;padding:22px 8px 8px 8px;">
<p class="txt" style="margin:0 0 14px 0;font-family:${TEXTO};font-size:14px;line-height:1.6;color:#3A4352;">Siga o Caderno no Instagram: <a href="${esc(URL_INSTAGRAM)}" class="link" style="color:#8A5A00;font-weight:700;text-decoration:underline;">@hdlsolucoes</a></p>
<p class="suave" style="margin:0 0 10px 0;font-family:${TEXTO};font-size:12px;line-height:1.6;color:#6B7280;">No máximo um e-mail por dia, só com o que passa do seu filtro.</p>
<p class="suave" style="margin:0 0 10px 0;font-family:${TEXTO};font-size:12px;line-height:1.6;color:#6B7280;">Textos produzidos com IA a partir das fontes citadas em cada notícia.</p>
<p class="suave" style="margin:0;font-family:${TEXTO};font-size:12px;line-height:1.8;color:#6B7280;">${lk(P.prefs, 'Mudar meu nível')} &nbsp;·&nbsp; ${lk(P.prefs, 'Escolher assuntos')} &nbsp;·&nbsp; ${lk(P.pausar, 'Pausar por 2 semanas')} &nbsp;·&nbsp; ${lk(P.cancelar, 'Cancelar')}</p>
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}

function montarTextoPuro({ cabecalho, porQue, posts, site, utm, comLinks, zona }) {
  const linhas = [cabecalho, '', `Por que este e-mail chegou: ${porQue}`, ''];
  posts.forEach((p, i) => {
    const rot = semChaves(ROTULOS[p.categoria] || p.categoria || 'Tecnologia');
    const z = zona ? zonaDe(notaRelevancia(p)) : null;
    const chips = [rot, z && z.id !== 'tudo' ? z.nome : null].filter(Boolean).join(' · ');
    linhas.push(`${i + 1}. ${semChaves(p.titulo)} [${chips}]`);
    const resumo = semChaves(p.resumo || p.subtitulo);
    if (resumo) linhas.push(resumo);
    linhas.push(`Ler: ${semChaves(url(site, `/caderno/${p.slug}/`, utm))}`);
    if (comLinks) linhas.push(`Isso não me interessou: ${P.des(i)}`);
    linhas.push('');
  });
  linhas.push(
    `Ver todas as notícias: ${semChaves(url(site, '/caderno/', utm))}`,
    '',
    `Siga o Caderno no Instagram: @hdlsolucoes ${URL_INSTAGRAM}`,
    '',
    'No máximo um e-mail por dia, só com o que passa do seu filtro.',
    `Mudar meu nível ou escolher assuntos: ${P.prefs}`,
    `Pausar por 2 semanas: ${P.pausar}`,
    `Cancelar: ${P.cancelar}`,
  );
  return linhas.join('\n');
}

/** Frase da caixa "Por que este e-mail chegou" do diário: [texto simples, html]. */
function porQueDiario(n, nivel) {
  if (nivel > 0) {
    const zona = zonaDe(nivel).nome;
    const t = n === 1 ? `1 notícia passou do seu nível ${zona} hoje.` : `${n} notícias passaram do seu nível ${zona} hoje.`;
    return { texto: t, html: esc(t) };
  }
  const t = 'Você recebe todas as notícias do dia (nível Tudo). Quer menos e-mails? Suba o seu nível.';
  return {
    texto: `${t} ${P.prefs}`,
    html: `Você recebe todas as notícias do dia (nível Tudo). Quer menos e-mails? ${linkTexto(P.prefs, 'Suba o seu nível')}.`,
  };
}

/**
 * Resumo diário. `prefs` = { nivel } (nível 0 = Tudo). `comLinks`: inclui "Isso não me interessou"
 * ({{ params.DES_0..4 }}), que exige tokens gerados no envio.
 */
export function montarEmailResumo({ posts, site, data, prefs = { nivel: 0 }, comLinks = false }) {
  if (!posts?.length) throw new Error('montarEmailResumo exige ao menos um post.');
  const base = String(site).replace(/\/+$/, '');
  const nivel = Number(prefs?.nivel) || 0;
  const assunto = montarAssunto(posts);
  const previewText = String(posts[0].resumo || posts[0].subtitulo || '').slice(0, 150);
  const quando = dataPorExtenso(data);
  const n = posts.length;
  const intro = n === 1 ? 'A notícia de tecnologia que importa hoje.' : `As ${n} notícias de tecnologia que importam hoje.`;
  const zona = nivel > 0;
  const opc = { site: base, utm: UTM_DIARIO, zona, comLinks };
  const cartoes = posts.map((p, i) => (i === 0 ? cartaoDestaque(p, i, { ...opc, rotulo: 'Destaque do dia' }) : cartaoComum(p, i, opc))).join('\n');
  const porQue = porQueDiario(n, nivel);
  const html = montarHtml({ assunto, previewText, subtitulo: 'Resumo diário de tecnologia', quando, intro, porQue: porQue.html, cartoes, site: base, utm: UTM_DIARIO });
  const texto = montarTextoPuro({ cabecalho: `Caderno HDL - ${quando}\n${intro}`, porQue: porQue.texto, posts, site: base, utm: UTM_DIARIO, comLinks, zona });
  return { assunto, previewText, html, texto };
}

/** Resumo mensal: `mes` 1-12 e `ano` são do mês dos destaques (o anterior ao do envio). */
export function montarEmailMensal({ posts, site, mes, ano, comLinks = false }) {
  if (!posts?.length) throw new Error('montarEmailMensal exige ao menos um post.');
  const base = String(site).replace(/\/+$/, '');
  const nomeMes = MESES[mes - 1];
  const assunto = `Caderno HDL: os destaques de ${nomeMes}`;
  const previewText = String(posts[0].titulo || '').slice(0, 150);
  const quando = `${nomeMes} de ${ano}`;
  const n = posts.length;
  const intro = n === 1 ? `A notícia que mais se destacou em ${nomeMes}.` : `As ${n} notícias que mais se destacaram em ${nomeMes}.`;
  const opc = { site: base, utm: UTM_MENSAL, zona: true, comLinks };
  const cartoes = posts.map((p, i) => (i === 0 ? cartaoDestaque(p, i, { ...opc, rotulo: 'Destaque do mês' }) : cartaoComum(p, i, opc))).join('\n');
  const t1 = `Seu filtro está bem restrito, então mandamos os destaques de ${nomeMes}.`;
  const porQueHtml = `${esc(t1)} Você pode ${linkTexto(P.prefs, 'desligar este resumo')}.`;
  const html = montarHtml({ assunto, previewText, subtitulo: 'Destaques do mês', quando, intro, porQue: porQueHtml, cartoes, site: base, utm: UTM_MENSAL });
  const texto = montarTextoPuro({
    cabecalho: `Caderno HDL - destaques de ${nomeMes} de ${ano}\n${intro}`,
    porQue: `${t1} Você pode desligar este resumo: ${P.prefs}`,
    posts,
    site: base,
    utm: UTM_MENSAL,
    comLinks,
    zona: true,
  });
  return { assunto, previewText, html, texto };
}
