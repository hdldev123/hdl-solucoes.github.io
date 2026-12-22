// Agenda do Caderno HDL: parâmetros de coleta e de postagem no Instagram, editáveis pelo CMS
// (tela "Agendamentos") e guardados no Redis. Lidos pelo agendador da Vercel, pela coleta
// (scripts/caderno/coletar.mjs) e pela publicação no Instagram (scripts/caderno/instagram.mjs).
//
// Relógio: a Vercel dispara o agendador de hora em hora (minuto 0, America/Sao_Paulo, 24h). Ele só
// aciona a coleta se ela estiver ativa e a hora estiver na janela. A coleta só publica se a última
// notícia tiver pelo menos `intervaloHoras`. O Instagram roda depois de cada coleta e só publica se
// estiver ativo e dentro da sua janela. Sem Redis ou sem configuração salva, vale o PADRAO (que
// reproduz o comportamento anterior: 06h–22h, 1 notícia a cada 3h30).
//
// Módulo sem dependências de Node além do cliente Redis recebido por parâmetro: roda na Vercel,
// nos scripts do GitHub Actions e nos testes.

export const CHAVE_CONFIG = 'caderno:agenda:config';
export const chaveInstagramPublicado = (slug) => `caderno:instagram:publicado:${slug}`;

// Brasil sem horário de verão desde 2019: Brasília = UTC-3 fixo.
const OFFSET_BRT_MS = -3 * 3600 * 1000;
// Minuto aproximado em que uma rodada publica (o agendador dispara no minuto 0; a coleta leva alguns minutos).
export const MINUTO_PREVISTO = 5;

// Newsletter: horários fixos do vercel.json ("0,30 7-9 * * *", America/Sao_Paulo). Só leitura.
export const NEWSLETTER_HORARIOS = ['07:00', '07:30', '08:00', '08:30', '09:00', '09:30'];

export const FORMATOS_INSTAGRAM = Object.freeze(['carrossel', 'reel']);
// Minuto (Brasília) em que o agendador dispara os horários fixos do Instagram.
export const MINUTO_INSTAGRAM = 30;

export const PADRAO = Object.freeze({
  coleta: Object.freeze({
    ativa: true, horaInicio: 6, horaFim: 22, intervaloHoras: 3.5, maxPorRodada: 1,
  }),
  // stories: publica também a arte da notícia nos Stories (a API da Meta não compartilha o post
  // em si: isso só pelo app, em "Adicionar post ao seu story").
  instagram: Object.freeze({
    ativo: true,
    horaInicio: 6,
    horaFim: 22,
    stories: true,
    // Horários fixos de carrossel (HH:30 de Brasília); o Reel automático é opcional. Lista vazia = modo antigo.
    horarios: Object.freeze([
      Object.freeze({ hora: 7, formato: 'carrossel' }),
      Object.freeze({ hora: 19, formato: 'carrossel' }),
    ]),
    trialReels: true,
  }),
  // Radar de assunto quente: aviso por e-mail ao plantão.
  radar: Object.freeze({
    avisoAtivo: true,
    destinatarios: Object.freeze([]),
    limiteDia: 3,
    horaInicio: 7,
    horaFim: 22,
  }),
});

export const LIMITES = Object.freeze({
  intervaloHoras: { min: 1, max: 24, passo: 0.5 },
  maxPorRodada: { min: 1, max: 3 },
  hora: { min: 0, max: 23 },
  horarios: { max: 6 },
  radar: { destinatarios: 10, limiteDia: { min: 1, max: 10 } },
});

const copiaHorarios = (lista) => lista.map((h) => ({ hora: h.hora, formato: h.formato }));
const copiaPadrao = () => ({
  coleta: { ...PADRAO.coleta },
  instagram: { ...PADRAO.instagram, horarios: copiaHorarios(PADRAO.instagram.horarios) },
  radar: { ...PADRAO.radar, destinatarios: [...PADRAO.radar.destinatarios] },
});

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

function validarDestinatarios(valor, erros) {
  const campo = 'radar.destinatarios';
  if (!Array.isArray(valor)) {
    erros.push({ campo, mensagem: 'Os e-mails do plantão precisam ser uma lista.' });
    return [];
  }
  if (valor.length > LIMITES.radar.destinatarios) {
    erros.push({ campo, mensagem: `No máximo ${LIMITES.radar.destinatarios} e-mails no plantão.` });
  }
  const vistos = new Set();
  const saida = [];
  for (const item of valor) {
    const email = typeof item === 'string' ? item.trim().toLowerCase() : '';
    if (!email || email.length > 254 || !EMAIL.test(email)) {
      erros.push({ campo, mensagem: `E-mail inválido: ${typeof item === 'string' ? item.trim() || '(vazio)' : '(vazio)'}.` });
    } else if (vistos.has(email)) {
      erros.push({ campo, mensagem: `E-mail repetido: ${email}.` });
    } else {
      vistos.add(email);
      saida.push(email);
    }
  }
  return saida;
}

/* ---------- Validação ---------- */

function hora(valor, campo, erros) {
  if (!Number.isInteger(valor) || valor < LIMITES.hora.min || valor > LIMITES.hora.max) {
    erros.push({ campo, mensagem: 'Hora inválida (use de 0 a 23).' });
    return null;
  }
  return valor;
}

function validarHorarios(valor, erros) {
  const campo = 'instagram.horarios';
  if (!Array.isArray(valor)) {
    erros.push({ campo, mensagem: 'Os horários fixos precisam ser uma lista.' });
    return [];
  }
  if (valor.length > LIMITES.horarios.max) {
    erros.push({ campo, mensagem: `No máximo ${LIMITES.horarios.max} horários fixos por dia.` });
  }
  const vistas = new Set();
  const saida = [];
  valor.forEach((item, n) => {
    const posicao = `Horário ${n + 1}`;
    if (!item || typeof item !== 'object') {
      erros.push({ campo, mensagem: `${posicao}: formato inválido.` });
      return;
    }
    if (!Number.isInteger(item.hora) || item.hora < LIMITES.hora.min || item.hora > LIMITES.hora.max) {
      erros.push({ campo, mensagem: `${posicao}: hora inválida (use de 0 a 23).` });
      return;
    }
    if (!FORMATOS_INSTAGRAM.includes(item.formato)) {
      erros.push({ campo, mensagem: `${posicao}: escolha Carrossel ou Reel.` });
      return;
    }
    if (vistas.has(item.hora)) {
      erros.push({ campo, mensagem: `Há mais de um horário às ${hh(item.hora)}: use cada hora uma só vez.` });
      return;
    }
    vistas.add(item.hora);
    saida.push({ hora: item.hora, formato: item.formato });
  });
  return saida.sort((a, b) => a.hora - b.hora);
}

/**
 * Valida a configuração vinda do CMS. Campos ausentes assumem o padrão.
 * @returns { ok, erros: [{campo, mensagem}], config }
 */
export function validarConfig(entrada) {
  const erros = [];
  const base = copiaPadrao();
  if (!entrada || typeof entrada !== 'object') {
    return { ok: false, erros: [{ campo: '', mensagem: 'Configuração inválida.' }], config: base };
  }
  const c = { ...base.coleta, ...(entrada.coleta || {}) };
  const i = { ...base.instagram, ...(entrada.instagram || {}) };

  if (typeof c.ativa !== 'boolean') erros.push({ campo: 'coleta.ativa', mensagem: 'Use verdadeiro ou falso.' });
  if (typeof i.ativo !== 'boolean') erros.push({ campo: 'instagram.ativo', mensagem: 'Use verdadeiro ou falso.' });
  if (typeof i.stories !== 'boolean') erros.push({ campo: 'instagram.stories', mensagem: 'Use verdadeiro ou falso.' });
  const ci = hora(c.horaInicio, 'coleta.horaInicio', erros);
  const cf = hora(c.horaFim, 'coleta.horaFim', erros);
  if (ci !== null && cf !== null && ci > cf) erros.push({ campo: 'coleta.horaFim', mensagem: 'O fim precisa ser igual ou depois do início.' });
  const ii = hora(i.horaInicio, 'instagram.horaInicio', erros);
  const iff = hora(i.horaFim, 'instagram.horaFim', erros);
  if (ii !== null && iff !== null && ii > iff) erros.push({ campo: 'instagram.horaFim', mensagem: 'O fim precisa ser igual ou depois do início.' });

  if (typeof i.trialReels !== 'boolean') erros.push({ campo: 'instagram.trialReels', mensagem: 'Use verdadeiro ou falso.' });
  const horarios = validarHorarios(i.horarios, erros);

  const r = { ...base.radar, ...(entrada.radar && typeof entrada.radar === 'object' ? entrada.radar : {}) };
  if (typeof r.avisoAtivo !== 'boolean') erros.push({ campo: 'radar.avisoAtivo', mensagem: 'Use verdadeiro ou falso.' });
  const destinatarios = validarDestinatarios(r.destinatarios, erros);
  const lim = LIMITES.radar.limiteDia;
  if (!Number.isInteger(r.limiteDia) || r.limiteDia < lim.min || r.limiteDia > lim.max) {
    erros.push({ campo: 'radar.limiteDia', mensagem: `De ${lim.min} a ${lim.max} avisos por dia.` });
  }
  const ri = hora(r.horaInicio, 'radar.horaInicio', erros);
  const rf = hora(r.horaFim, 'radar.horaFim', erros);
  if (ri !== null && rf !== null && ri > rf) erros.push({ campo: 'radar.horaFim', mensagem: 'O fim precisa ser igual ou depois do início.' });

  const { min, max, passo } = LIMITES.intervaloHoras;
  if (typeof c.intervaloHoras !== 'number' || !Number.isFinite(c.intervaloHoras) || c.intervaloHoras < min || c.intervaloHoras > max
    || Math.abs(c.intervaloHoras / passo - Math.round(c.intervaloHoras / passo)) > 1e-9) {
    erros.push({ campo: 'coleta.intervaloHoras', mensagem: `Intervalo entre ${min}h e ${max}h, em passos de ${passo * 60} min.` });
  }
  if (!Number.isInteger(c.maxPorRodada) || c.maxPorRodada < LIMITES.maxPorRodada.min || c.maxPorRodada > LIMITES.maxPorRodada.max) {
    erros.push({ campo: 'coleta.maxPorRodada', mensagem: `De ${LIMITES.maxPorRodada.min} a ${LIMITES.maxPorRodada.max} notícias por rodada.` });
  }

  const config = {
    coleta: {
      ativa: c.ativa, horaInicio: c.horaInicio, horaFim: c.horaFim, intervaloHoras: c.intervaloHoras, maxPorRodada: c.maxPorRodada,
    },
    instagram: {
      ativo: i.ativo, horaInicio: i.horaInicio, horaFim: i.horaFim, stories: i.stories, horarios, trialReels: i.trialReels,
    },
    radar: {
      avisoAtivo: r.avisoAtivo, destinatarios, limiteDia: r.limiteDia, horaInicio: r.horaInicio, horaFim: r.horaFim,
    },
  };
  return { ok: erros.length === 0, erros, config };
}

/** Configuração salva (possivelmente antiga ou parcial) mesclada com o padrão; inválida → padrão. */
export function normalizarConfig(salva) {
  if (!salva || typeof salva !== 'object') return copiaPadrao();
  const { ok, config } = validarConfig(salva);
  return ok ? config : copiaPadrao();
}

/* ---------- Redis ---------- */

/**
 * Lê a configuração do Redis. Sem Redis, sem chave ou com erro de leitura, devolve o padrão (a
 * agenda nunca para por falta de configuração). `meta` traz quem/quando salvou, se houver.
 */
export async function lerConfig(redis) {
  if (!redis) return { ...copiaPadrao(), meta: null };
  try {
    const bruto = await redis.get(CHAVE_CONFIG);
    const salvo = typeof bruto === 'string' ? JSON.parse(bruto) : bruto;
    const config = normalizarConfig(salvo);
    const meta = salvo?.meta && typeof salvo.meta === 'object' ? salvo.meta : null;
    return { ...config, meta };
  } catch {
    return { ...copiaPadrao(), meta: null };
  }
}

/** Valida e grava. Lança Error com `.erros` se inválida. Devolve a configuração gravada. */
export async function salvarConfig(redis, entrada, { quem = '', agora = new Date() } = {}) {
  const { ok, erros, config } = validarConfig(entrada);
  if (!ok) {
    const e = new Error('Configuração inválida.');
    e.erros = erros;
    throw e;
  }
  const meta = { atualizadoEm: new Date(agora).toISOString(), atualizadoPor: quem };
  await redis.set(CHAVE_CONFIG, JSON.stringify({ ...config, meta }));
  return { ...config, meta };
}

/* ---------- Horários (Brasília) ---------- */

/** Hora (0-23) em Brasília. */
export function horaBrt(data) {
  return new Date(new Date(data).getTime() + OFFSET_BRT_MS).getUTCHours();
}

/** A hora de `data` (Brasília) está dentro da janela [horaInicio, horaFim]? */
export function dentroDaJanela(data, { horaInicio, horaFim }) {
  const h = horaBrt(data);
  return h >= horaInicio && h <= horaFim;
}

const inicioDaHora = (t) => Math.floor(t / 3600000) * 3600000;
const hh = (h) => `${String(h).padStart(2, '0')}h`;

/**
 * Pode publicar agora? (portão usado pela coleta agendada)
 * @returns { pode, motivo }
 */
export function podeColetar(config, { agora = new Date(), ultimaPublicacao = null } = {}) {
  const c = config.coleta;
  if (!c.ativa) return { pode: false, motivo: 'Coleta desativada no CMS (Agendamentos).' };
  if (!dentroDaJanela(agora, c)) {
    return { pode: false, motivo: `Fora da janela da coleta (${hh(c.horaInicio)}–${hh(c.horaFim)} de Brasília).` };
  }
  const ultima = Date.parse(ultimaPublicacao);
  if (Number.isFinite(ultima)) {
    const idade = new Date(agora).getTime() - ultima;
    const minimo = c.intervaloHoras * 3600000;
    if (idade < minimo) {
      const faltam = Math.ceil((minimo - idade) / 60000);
      return { pode: false, motivo: `Última notícia há ${Math.floor(idade / 60000)} min; o intervalo mínimo é ${c.intervaloHoras}h (faltam ${faltam} min).` };
    }
  }
  return { pode: true, motivo: '' };
}

/**
 * Próximas publicações previstas da coleta: rodadas de hora em hora dentro da janela, cada uma
 * pelo menos `intervaloHoras` depois da anterior (supõe que cada rodada elegível publica).
 * Devolve ISO strings (no minuto MINUTO_PREVISTO). Vazio se a coleta estiver desativada.
 */
export function proximasColetas(config, { agora = new Date(), ultimaPublicacao = null, quantidade = 6 } = {}) {
  const c = config.coleta;
  if (!c.ativa) return [];
  const intervalo = c.intervaloHoras * 3600000;
  const agoraMs = new Date(agora).getTime();
  const ult = Date.parse(ultimaPublicacao);
  let minimo = Number.isFinite(ult) ? ult + intervalo : agoraMs;
  const saida = [];
  let h = inicioDaHora(agoraMs);
  // No máximo 8 dias de horas: suficiente para qualquer janela/intervalo válidos.
  for (let passo = 0; passo < 24 * 8 && saida.length < quantidade; passo += 1, h += 3600000) {
    const t = h + MINUTO_PREVISTO * 60000;
    if (t <= agoraMs || t < minimo || !dentroDaJanela(t, c)) continue;
    saida.push(new Date(t).toISOString());
    minimo = t + intervalo;
  }
  return saida;
}

/** Próxima atualização do Caderno (para o site): a primeira das próximas coletas, ou null. */
export function proximaAtualizacao(config, opcoes = {}) {
  return proximasColetas(config, { ...opcoes, quantidade: 1 })[0] || null;
}

/**
 * Próximas postagens previstas no Instagram. O Instagram roda logo depois de cada rodada da coleta
 * (de hora em hora, na janela da coleta) e posta 1 notícia por rodada, se estiver na sua janela.
 * `pendentes` = notícias já publicadas no Caderno e ainda não postadas (vão primeiro).
 */
export function proximasPostagens(config, opcoes = {}) {
  return proximasPostagensDetalhadas(config, opcoes).map((p) => p.iso);
}

/** Modo antigo: sem horários fixos, publica um carrossel depois de cada coleta. */
export function modoAntigo(config) {
  return !(config.instagram.horarios || []).length;
}

/** Formato do slot cuja hora (Brasília) é a de `agora`, ou null. */
export function formatoDoHorario(config, agora = new Date()) {
  const h = horaBrt(agora);
  return (config.instagram.horarios || []).find((s) => s.hora === h)?.formato ?? null;
}

/** Igual a proximasPostagens, mas devolve [{ iso, formato }]. */
export function proximasPostagensDetalhadas(config, opcoes = {}) {
  if (!modoAntigo(config)) {
    const { agora = new Date(), quantidade = 4 } = opcoes;
    if (!config.instagram.ativo) return [];
    const agoraMs = new Date(agora).getTime();
    const saida = [];
    let h = inicioDaHora(agoraMs);
    for (let passo = 0; passo < 24 * 8 && saida.length < quantidade; passo += 1, h += 3600000) {
      const t = h + MINUTO_INSTAGRAM * 60000;
      if (t <= agoraMs) continue;
      const slot = config.instagram.horarios.find((s) => s.hora === horaBrt(t));
      if (slot) saida.push({ iso: new Date(t).toISOString(), formato: slot.formato });
    }
    return saida;
  }
  return proximasPostagensAntigo(config, opcoes).map((iso) => ({ iso, formato: 'carrossel' }));
}

function proximasPostagensAntigo(config, { agora = new Date(), ultimaPublicacao = null, pendentes = 0, quantidade = 4 } = {}) {
  const ig = config.instagram;
  const c = config.coleta;
  if (!ig.ativo || !c.ativa) return [];
  const previstas = proximasColetas(config, { agora, ultimaPublicacao, quantidade: quantidade + 2 });
  const agoraMs = new Date(agora).getTime();
  // Primeira rodada (minuto ~10) a partir de `desde` que caia nas duas janelas.
  const rodadaNaJanela = (desde) => {
    let h = inicioDaHora(desde);
    for (let passo = 0; passo < 24 * 8; passo += 1, h += 3600000) {
      const t = h + (MINUTO_PREVISTO + 5) * 60000;
      if (t >= desde && t > agoraMs && dentroDaJanela(t, ig) && dentroDaJanela(t, c)) return t;
    }
    return null;
  };
  const saida = [];
  let ultima = agoraMs - 3600000;
  for (let k = 0; k < pendentes && saida.length < quantidade; k += 1) {
    const t = rodadaNaJanela(ultima + 3600000);
    if (t === null) break;
    saida.push(new Date(t).toISOString());
    ultima = t;
  }
  for (const iso of previstas) {
    if (saida.length >= quantidade) break;
    const desde = Math.max(Date.parse(iso), saida.length ? ultima + 3600000 : 0);
    const t = rodadaNaJanela(desde);
    if (t === null) continue;
    saida.push(new Date(t).toISOString());
    ultima = t;
  }
  return saida;
}

/**
 * Stories automáticos ligados? Valem as duas chaves: a do CMS (instagram.stories) e a variável
 * INSTAGRAM_STORIES do GitHub (só desliga com 'false').
 */
export function storiesLigados(config, env = {}) {
  return config.instagram.stories !== false && env.INSTAGRAM_STORIES !== 'false';
}

/** O Instagram pode publicar agora? */
export function podePostarInstagram(config, { agora = new Date() } = {}) {
  if (!config.instagram.ativo) return { pode: false, motivo: 'Postagem no Instagram desativada no CMS (Agendamentos).' };
  if (!dentroDaJanela(agora, config.instagram)) {
    const { horaInicio, horaFim } = config.instagram;
    return { pode: false, motivo: `Fora da janela do Instagram (${hh(horaInicio)}–${hh(horaFim)} de Brasília).` };
  }
  return { pode: true, motivo: '' };
}

/** O radar pode avisar o plantão agora? */
export function podeAvisarRadar(config, { agora = new Date() } = {}) {
  const r = config.radar || PADRAO.radar;
  if (!r.avisoAtivo) return { pode: false, motivo: 'Aviso do radar desligado no CMS (Agendamentos).' };
  if (!(r.destinatarios || []).length) return { pode: false, motivo: 'Nenhum destinatário cadastrado no plantão do radar.' };
  if (!dentroDaJanela(agora, r)) {
    return { pode: false, motivo: `Fora da janela do aviso (${hh(r.horaInicio)}–${hh(r.horaFim)} de Brasília).` };
  }
  return { pode: true, motivo: '' };
}

/** Próximos envios previstos da newsletter (horários fixos), a partir de `agora`. */
export function proximasNewsletters(agora = new Date(), quantidade = 3) {
  const saida = [];
  const agoraMs = new Date(agora).getTime();
  const hojeBrt = new Date(agoraMs + OFFSET_BRT_MS);
  const meiaNoite = Date.UTC(hojeBrt.getUTCFullYear(), hojeBrt.getUTCMonth(), hojeBrt.getUTCDate()) - OFFSET_BRT_MS;
  for (let dia = 0; dia < 3 && saida.length < quantidade; dia += 1) {
    for (const hm of NEWSLETTER_HORARIOS) {
      const [h, m] = hm.split(':').map(Number);
      const t = meiaNoite + dia * 86400000 + (h * 60 + m) * 60000;
      if (t > agoraMs && saida.length < quantidade) saida.push(new Date(t).toISOString());
    }
  }
  return saida;
}
