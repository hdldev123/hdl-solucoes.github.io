// Lógica pura da tela "Agendamentos" (sem JSX, sem DOM): rótulos, horários em Brasília,
// tempo relativo, agrupamento por dia e estado das execuções. Testada em agendaLogica.test.mjs.

const TZ = 'America/Sao_Paulo';

const fmtDia = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
});
const fmtHora = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const fmtDiaCurto = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TZ, weekday: 'short', day: '2-digit', month: '2-digit',
});
const fmtCompleta = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export const rotuloHora = (h) => `${String(h).padStart(2, '0')}h`;

/** 1 -> "1h", 1.5 -> "1h30", 3.5 -> "3h30". */
export function rotuloIntervalo(horas) {
  const total = Math.round(Number(horas) * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

/** Opções do select de intervalo, de min a max em passos de `passo` horas. */
export function opcoesIntervalo({ min, max, passo }) {
  const lista = [];
  for (let v = min; v <= max + 1e-9; v += passo) lista.push(Math.round(v * 100) / 100);
  return lista;
}

export const horasDoDia = () => Array.from({ length: 24 }, (_, h) => h);

const dataValida = (iso) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
};

export function horaBrasilia(iso) {
  const t = dataValida(iso);
  return t === null ? '—' : fmtHora.format(new Date(t));
}

export function dataHoraBrasilia(iso) {
  const t = dataValida(iso);
  return t === null ? '—' : fmtCompleta.format(new Date(t)).replace(',', '');
}

/** "em 2 h 15 min", "em 45 min", "agora"; passado: "há 20 min". */
export function tempoRelativo(iso, agora) {
  const t = dataValida(iso);
  const base = dataValida(agora);
  if (t === null || base === null) return '';
  const diff = t - base;
  const min = Math.round(Math.abs(diff) / 60000);
  if (min < 1) return 'agora';
  const h = Math.floor(min / 60);
  const m = min % 60;
  let texto;
  if (h >= 48) texto = `${Math.floor(h / 24)} dias`;
  else if (h === 0) texto = `${m} min`;
  else texto = m ? `${h} h ${m} min` : `${h} h`;
  return diff >= 0 ? `em ${texto}` : `há ${texto}`;
}

/** Chave AAAA-MM-DD do dia em Brasília. */
export const chaveDia = (iso) => fmtDia.format(new Date(iso));

export function rotuloDia(iso, agora) {
  const hoje = chaveDia(agora);
  const amanha = chaveDia(new Date(Date.parse(agora) + 86400000).toISOString());
  const k = chaveDia(iso);
  if (k === hoje) return 'Hoje';
  if (k === amanha) return 'Amanhã';
  return fmtDiaCurto.format(new Date(iso)).replace(',', '');
}

export const ROTULOS_TIPO = {
  coleta: 'Coleta de notícia',
  instagram: 'Post no Instagram',
  newsletter: 'Newsletter',
};

export const ROTULOS_FORMATO = { carrossel: 'Carrossel', reel: 'Reel automático' };
/** Rótulos do painel de desempenho: inclui o Reel autoral, que não é um horário fixo. */
export const ROTULOS_FORMATO_DESEMPENHO = { ...ROTULOS_FORMATO, 'reel-autoral': 'Reel autoral' };

/** Rótulo de um item do cronograma: "Carrossel no Instagram", "Reel no Instagram" ou o rótulo do tipo. */
export function rotuloItem(item) {
  if (item.tipo === 'instagram' && ROTULOS_FORMATO[item.formato]) return `${ROTULOS_FORMATO[item.formato]} no Instagram`;
  return ROTULOS_TIPO[item.tipo];
}

const fmtNumero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const fmtPercentual = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** 1234.5 -> "1.235". */
export const formatarNumero = (v) => fmtNumero.format(Number.isFinite(v) ? v : 0);

const fmtSegundos = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** 12.4 -> "12,4 s"; sem valor -> "—". */
export const formatarSegundos = (v) => (Number.isFinite(v) ? `${fmtSegundos.format(v)} s` : '—');

/** Fração 0-1 -> "2,5%". */
export const formatarPercentual = (v) => `${fmtPercentual.format((Number.isFinite(v) ? v : 0) * 100)}%`;

/** Mistura coletas, posts e newsletters em ordem cronológica. */
export function montarCronograma(previsao = {}) {
  const itens = [];
  for (const tipo of ['coleta', 'instagram', 'newsletter']) {
    if (tipo === 'instagram' && Array.isArray(previsao.instagramDetalhada)) {
      for (const { iso, formato } of previsao.instagramDetalhada) itens.push({ iso, tipo, formato });
      continue;
    }
    const lista = tipo === 'coleta' ? previsao.coletas : previsao[tipo];
    for (const iso of lista || []) itens.push({ iso, tipo });
  }
  const ordem = { coleta: 0, instagram: 1, newsletter: 2 };
  return itens.sort((a, b) => Date.parse(a.iso) - Date.parse(b.iso) || ordem[a.tipo] - ordem[b.tipo]);
}

/** [{ chave, rotulo, itens }] agrupado por dia de Brasília, mantendo a ordem. */
export function agruparPorDia(itens, agora) {
  const grupos = [];
  for (const item of itens) {
    const chave = chaveDia(item.iso);
    let g = grupos[grupos.length - 1];
    if (!g || g.chave !== chave) {
      g = { chave, rotulo: rotuloDia(item.iso, agora), itens: [] };
      grupos.push(g);
    }
    g.itens.push(item);
  }
  return grupos;
}

/** Situação de uma execução do GitHub Actions: { texto, tipo } (tipo = variante do Selo). */
export function estadoExecucao(status, conclusao) {
  if (status && status !== 'completed') {
    return status === 'queued' || status === 'waiting' || status === 'pending'
      ? { texto: 'Na fila', tipo: 'info' }
      : { texto: 'Em andamento', tipo: 'info' };
  }
  switch (conclusao) {
    case 'success': return { texto: 'Sucesso', tipo: 'ok' };
    case 'failure': case 'timed_out': case 'startup_failure': return { texto: 'Falhou', tipo: 'erro' };
    case 'cancelled': return { texto: 'Cancelada', tipo: 'aviso' };
    case 'skipped': return { texto: 'Pulada', tipo: 'neutro' };
    case 'neutral': return { texto: 'Neutra', tipo: 'neutro' };
    case 'action_required': return { texto: 'Requer ação', tipo: 'aviso' };
    default: return { texto: 'Desconhecido', tipo: 'neutro' };
  }
}

export const ROTULOS_FLUXO = { coleta: 'Coleta', instagram: 'Instagram' };
export const ROTULOS_EVENTO = {
  schedule: 'agendada', workflow_dispatch: 'manual', workflow_run: 'encadeada', push: 'push',
};

/** Situação de uma notícia no Instagram: { texto, tipo }. */
export function estadoInstagram(item, agora) {
  if (item.instagram?.publicado) {
    return {
      texto: item.instagram.publicadoEm ? `Postado às ${horaBrasilia(item.instagram.publicadoEm)}` : 'Postado',
      tipo: 'ok',
    };
  }
  const idade = Date.parse(agora) - Date.parse(item.publicadoEm);
  return idade <= 12 * 3600 * 1000 ? { texto: 'Pendente', tipo: 'aviso' } : { texto: 'Não postado', tipo: 'neutro' };
}

const juntarLista = (itens) => (itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}` : itens[0]);

/** Linhas que descrevem, em linguagem simples, o que a configuração do Instagram faz num dia. */
export function resumoDiaInstagram(ig = {}) {
  if (!ig.ativo) return ['A postagem no Instagram está desligada: nada sai no Instagram.'];
  const janela = `entre ${rotuloHora(ig.horaInicio)} e ${rotuloHora(ig.horaFim)}`;
  const horarios = [...(ig.horarios || [])].sort((a, b) => a.hora - b.hora);
  const linhas = [];
  if (horarios.length === 0) {
    linhas.push(`Um carrossel depois de cada coleta, ${janela}.`);
  } else {
    const grupos = new Map();
    for (const { hora, formato } of horarios) {
      const chave = formato === 'reel' ? 'reel' : 'carrossel';
      grupos.set(chave, [...(grupos.get(chave) || []), `às ${rotuloHora(hora)}30`]);
    }
    const frases = [...grupos].map(([formato, horas]) => {
      const teste = formato === 'reel' && ig.trialReels !== false ? ' (como teste)' : '';
      return `${ROTULOS_FORMATO[formato]} ${juntarLista(horas)}${teste}`;
    });
    linhas.push(`${frases.join('; ')}.`);
  }
  linhas.push(ig.stories !== false ? `Story de cada notícia nova ${janela}.` : 'Sem Stories automáticos.');
  return linhas;
}
