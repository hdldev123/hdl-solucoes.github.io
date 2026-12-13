// SHA-256 do dicionário v1 depois que o jogo foi publicado (CM-07). Enquanto for null, o script ainda pode trocar o dicionário.
// O PR de release grava aqui o `sha256` de DICIONARIO_V1; dali em diante o script recusa gerar outro texto para a v1 (a
// mudança vira v2 com `desde` num dia futuro).
/** @type {string | null} */
export const V1_PUBLICADO = null;
