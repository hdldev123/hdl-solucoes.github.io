// Ordem das opções do Primeiro Acorde (docs/jogos/primeiro-acorde/PLANO.md, seção 4.4.5).
// Sem a chave da fila não dá para calcular qual opção é a certa (PA-D6); com a mesma chave e as mesmas
// opções, a ordem é sempre a mesma (PA-D21: gerar de novo não muda um dia já publicado).
import { createHmac } from 'node:crypto';
import { chaveTituloArtista } from '../../../src/jogos/disco-de-ouro/contrato.js';

/** Bytes pseudoaleatórios do HMAC; se acabarem (quase impossível), encadeia outro HMAC. */
function* bytesDoHmac(segredo, mensagem) {
  for (let bloco = 0; ; bloco++) {
    const resumo = createHmac('sha256', segredo).update(bloco === 0 ? mensagem : `${mensagem}#${bloco}`).digest();
    yield* resumo;
  }
}

/**
 * Embaralha `[resposta, d1, d2, d3]` de forma determinística a partir da chave e do dia.
 * @template {{ titulo: string, artista: string }} T
 * @param {Buffer | string} segredo
 * @param {number} numeroDoDia
 * @param {T[]} opcoes a resposta vem primeiro
 * @returns {{ opcoes: T[], correta: number }}
 */
export function ordenarOpcoes(segredo, numeroDoDia, opcoes) {
  const mensagem = `primeiro-acorde:ordem:${numeroDoDia}:${opcoes.map((o) => chaveTituloArtista(o.titulo, o.artista)).join('|')}`;
  const bytes = bytesDoHmac(segredo, mensagem);
  const indices = opcoes.map((_, i) => i);
  for (let i = indices.length - 1; i >= 1; i--) {
    const faixa = i + 1;
    const limite = 256 - (256 % faixa);
    let b;
    do b = bytes.next().value; while (b >= limite);
    const j = b % faixa;
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return { opcoes: indices.map((i) => opcoes[i]), correta: indices.indexOf(0) };
}
