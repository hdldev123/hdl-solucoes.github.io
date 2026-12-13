// Fontes fixadas do dicionário de Colmeia (docs/jogos/colmeia/PLANO.md, seção 2.1). Nada aqui muda sem criar a v2 do dicionário (CM-07).
export const COMMIT_LEXICO = '315e063da1f89c89e2097c6e72428ebefb9ab1d1';
export const REVISAO_NILC = '6a0c2e7204cf769c46bc37d1f7dd0ad824602ff2';

const BASE_LEXICO = `https://raw.githubusercontent.com/LuceleneL/PortiLexicon-UD/${COMMIT_LEXICO}`;
const BASE_NILC = `https://huggingface.co/nilc-nlp/word2vec-skip-gram-300d/resolve/${REVISAO_NILC}`;

/** `sha256`: do arquivo baixado, conferido a cada uso (com ou sem download). */
export const FONTES = Object.freeze([
  { arquivo: 'NOUN.tsv', url: `${BASE_LEXICO}/NOUN.tsv`, sha256: '341e9f8b06d89a41808666199f7cb12bf7ef678eea68f0dcf42e0317b1cf9a34' },
  { arquivo: 'ADJ.tsv', url: `${BASE_LEXICO}/ADJ.tsv`, sha256: '6039c914c54481547289863e2fa48873465253fe5141478119b88b434cc5f200' },
  { arquivo: 'VERB.tsv', url: `${BASE_LEXICO}/VERB.tsv`, sha256: '3c3ccbf94e0c6e7a1673722f6adceb36e75fde7a70fd5a1dc0edc5b7bcc69342' },
  { arquivo: 'LICENSE', url: `${BASE_LEXICO}/LICENSE`, sha256: '938395de7af2c5d93635dde41c6b67e5e47f56ee341eb2fca6b0ed855518c653' },
  { arquivo: 'vocab.txt', url: `${BASE_NILC}/vocab.txt`, sha256: 'cc45a0639ce5240b559fb7186b558ce7574edb7738176936935e2cb3e534b576' },
]);
