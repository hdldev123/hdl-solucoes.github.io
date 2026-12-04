/* Grade de reserva da coleta: a Vercel dispara de hora em hora e a coleta publica por volta do
   minuto 5, dentro da janela padrão de 06h a 22h (Brasília). Só vale quando o índice não traz
   uma próxima atualização futura (o valor real vem do CMS). Módulo puro (sem JSX/import.meta). */

export const MINUTO_PREVISTO = 5;
export const HORA_BRT_INICIO = 6;
export const HORA_BRT_FIM = 22;
const OFFSET_BRT_H = 3;

/** Próxima hora cheia + MINUTO_PREVISTO dentro da janela padrão, estritamente após `agora`. Retorna Date. */
export function proximaRodada(agora = new Date()) {
  const base = new Date(agora).getTime();
  const inicioHora = Math.floor(base / 3600000) * 3600000;
  for (let h = 0; h <= 48; h += 1) {
    const t = inicioHora + h * 3600000 + MINUTO_PREVISTO * 60000;
    const horaBrt = new Date(t - OFFSET_BRT_H * 3600000).getUTCHours();
    if (t > base && horaBrt >= HORA_BRT_INICIO && horaBrt <= HORA_BRT_FIM) return new Date(t);
  }
  /* inalcançável: a janela se repete todo dia */
  return new Date(base + 3600000);
}

/** Usa `iso` se estiver no futuro; senão calcula pela grade. Retorna Date. */
export function proximaAtualizacaoEfetiva(iso, agora = new Date()) {
  const t = Date.parse(iso);
  if (!Number.isNaN(t) && t > agora.getTime()) return new Date(t);
  return proximaRodada(agora);
}

const fmtHoraBrt = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit',
});
const fmtDiaBrt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
});

/** "por volta das 14h07" ou "amanhã por volta das 06h07" (Brasília). */
export function rotuloProximaAtualizacao(iso, agora = new Date()) {
  const alvo = proximaAtualizacaoEfetiva(iso, agora);
  const [h, m] = fmtHoraBrt.format(alvo).split(':');
  const hora = `${h}h${m}`;
  const amanha = fmtDiaBrt.format(alvo) !== fmtDiaBrt.format(agora);
  return amanha ? `amanhã por volta das ${hora}` : `por volta das ${hora}`;
}

const duracao = (horas) => {
  const h = Math.floor(horas);
  const m = Math.round((horas - h) * 60);
  if (!h) return `${m} min`;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h} ${h === 1 ? 'hora' : 'horas'}`;
};

/**
 * Texto do ritmo do Caderno a partir do resumo `index.agenda` (configurado no CMS):
 * "Atualizado a cada 3h30, das 6h às 22h" | "Atualizações pausadas". Sem resumo, o padrão.
 */
export function textoRitmo(agenda) {
  const a = agenda && typeof agenda === 'object' ? agenda : {};
  if (a.ativa === false) return 'Atualizações pausadas';
  const inicio = Number.isInteger(a.horaInicio) ? a.horaInicio : HORA_BRT_INICIO;
  const fim = Number.isInteger(a.horaFim) ? a.horaFim : HORA_BRT_FIM;
  const intervalo = Number.isFinite(a.intervaloHoras) && a.intervaloHoras > 0 ? a.intervaloHoras : 3.5;
  return `Atualizado a cada ${duracao(intervalo)}, das ${inicio}h às ${fim}h`;
}
