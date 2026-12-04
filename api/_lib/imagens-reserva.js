// Imagens de reserva do Caderno HDL, uma por editoria: usadas quando a notícia não tem foto da
// matéria-fonte nem do assunto na Wikimedia Commons, ou quando a foto não carrega.
// Todas são de licença livre (domínio público, CC0 ou CC BY/BY-SA) e exibem crédito.
// Compartilhado pela coleta (scripts/caderno), pelos slides (api/_lib) e pelo site (src/caderno).

const commons = (dados) => ({
  fonte: 'Wikimedia Commons',
  tipo: 'image/jpeg',
  reserva: true,
  ...dados,
  credito: `${dados.autor} / Wikimedia Commons (${dados.licenca})`,
});

export const IMAGENS_RESERVA = {
  ia: commons({
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/34/Valkyrie-robot-3.jpg/1280px-Valkyrie-robot-3.jpg',
    largura: 1280,
    altura: 1706,
    autor: 'NASA',
    licenca: 'domínio público',
    pagina: 'https://commons.wikimedia.org/wiki/File:Valkyrie-robot-3.jpg',
  }),
  seguranca: commons({
    url: 'https://upload.wikimedia.org/wikipedia/commons/4/48/Padlock_kl%C3%B3dka_ubt.JPG',
    largura: 800,
    altura: 600,
    autor: 'Tomasz Sienicki',
    licenca: 'CC BY-SA 3.0',
    pagina: 'https://commons.wikimedia.org/wiki/File:Padlock_kl%C3%B3dka_ubt.JPG',
  }),
  desenvolvimento: commons({
    url: 'https://upload.wikimedia.org/wikipedia/commons/7/7d/Coworking_space_S2M_Utrecht%2C_the_Netherlands.jpg',
    largura: 1920,
    altura: 984,
    autor: '21st Innovator',
    licenca: 'CC0',
    pagina: 'https://commons.wikimedia.org/wiki/File:Coworking_space_S2M_Utrecht,_the_Netherlands.jpg',
  }),
  nuvem: commons({
    url: 'https://upload.wikimedia.org/wikipedia/commons/2/26/Datove_centrum_TCP.jpg',
    largura: 1800,
    altura: 1201,
    autor: 'Eclipse55',
    licenca: 'CC BY-SA 4.0',
    pagina: 'https://commons.wikimedia.org/wiki/File:Datove_centrum_TCP.jpg',
  }),
  hardware: commons({
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a4/SEG_DVD_430_-_Printed_circuit_board-4276.jpg/1280px-SEG_DVD_430_-_Printed_circuit_board-4276.jpg',
    largura: 1280,
    altura: 960,
    autor: 'Raimond Spekking',
    licenca: 'CC BY-SA 4.0',
    pagina: 'https://commons.wikimedia.org/wiki/File:SEG_DVD_430_-_Printed_circuit_board-4276.jpg',
  }),
  mobile: commons({
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/7f/Instagram_app_on_smartphone_%28grass_background%29_%28cropped%29.jpg/1280px-Instagram_app_on_smartphone_%28grass_background%29_%28cropped%29.jpg',
    largura: 1280,
    altura: 1106,
    autor: 'Santeri Viinamäki',
    licenca: 'CC BY-SA 4.0',
    pagina: 'https://commons.wikimedia.org/wiki/File:Instagram_app_on_smartphone_(grass_background)_(cropped).jpg',
  }),
  negocios: commons({
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/99/New_York_Stock_Exchange_-_panoramio_%282%29.jpg/1280px-New_York_Stock_Exchange_-_panoramio_%282%29.jpg',
    largura: 1280,
    altura: 850,
    autor: 'TomasEE',
    licenca: 'CC BY 3.0',
    pagina: 'https://commons.wikimedia.org/wiki/File:New_York_Stock_Exchange_-_panoramio_(2).jpg',
  }),
  ciencia: commons({
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4a/Hubble_2009_close-up_2.jpg/1280px-Hubble_2009_close-up_2.jpg',
    largura: 1280,
    altura: 850,
    autor: 'NASA',
    licenca: 'domínio público',
    pagina: 'https://commons.wikimedia.org/wiki/File:Hubble_2009_close-up_2.jpg',
  }),
};

export const IMAGEM_RESERVA_PADRAO = commons({
  url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/85/Fiber_optic_illuminated.jpg/1280px-Fiber_optic_illuminated.jpg',
  largura: 1280,
  altura: 802,
  autor: 'Hustvedt',
  licenca: 'CC BY-SA 3.0',
  pagina: 'https://commons.wikimedia.org/wiki/File:Fiber_optic_illuminated.jpg',
});

/** Imagem de reserva da editoria (sempre devolve uma). */
export function imagemReserva(categoria) {
  return IMAGENS_RESERVA[categoria] || IMAGEM_RESERVA_PADRAO;
}

/** Texto de crédito de uma imagem do post: o crédito completo, se houver, ou a fonte. */
export function creditoImagem(imagem) {
  return String(imagem?.credito || imagem?.fonte || '').trim();
}
