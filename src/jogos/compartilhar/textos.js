// @ts-check
// Textos e endereços comuns às imagens de compartilhamento dos jogos.
// D23 revisto pelo dev em 2026-12-05: a imagem traz o link do jogo, sem logo nem frase comercial da HDL.

export const DOMINIO = 'hdlsolucoes.dev.br';
export const ORIGEM = `https://www.${DOMINIO}`;

/** Endereço curto para desenhar na imagem (sem https nem www). @param {string} rota ex.: '/jogos/primeiro-acorde/' */
export function enderecoCurto(rota) {
  return `${DOMINIO}${rota}`.replace(/\/+$/, '');
}

/** Link completo para a legenda do compartilhamento. @param {string} rota */
export function linkCompleto(rota) {
  return `${ORIGEM}${rota}`;
}

export const TEXTOS_COMPARTILHAR = {
  titulo: 'Compartilhar',
  gerando: 'Gerando a imagem…',
  compartilhar: 'Compartilhar',
  baixar: 'Baixar imagem',
  copiarTexto: 'Copiar texto',
  fechar: 'Fechar',
  falhou: 'Não deu para gerar a imagem.',
  compartilhado: 'Imagem compartilhada.',
  compartilhadoComLink: 'Imagem compartilhada. O link do jogo está copiado.',
  linkCopiado: 'Link do jogo copiado.',
  dicaLink: 'Ao compartilhar ou baixar, o link do jogo é copiado. Nos stories do Instagram, toque na figurinha Link e cole.',
  copiado: 'Texto copiado.',
  compartilharFalhou: 'Não deu para compartilhar. Baixe a imagem e poste nos stories.',
  copiarFalhou: 'Não deu para copiar o texto.',
  dica: 'Pronta para stories do Instagram, status do WhatsApp e Facebook.',
  credito: 'Prévias e capas: Deezer',
};
