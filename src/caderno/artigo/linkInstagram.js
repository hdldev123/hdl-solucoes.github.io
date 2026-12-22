export const PERFIL_INSTAGRAM = 'https://www.instagram.com/hdlsolucoes/';

export function urlSeguirInstagram(origem = 'site', meio = 'artigo', campanha = 'caderno') {
  const q = new URLSearchParams({ utm_source: origem, utm_medium: meio, utm_campaign: campanha });
  return `${PERFIL_INSTAGRAM}?${q.toString()}`;
}
