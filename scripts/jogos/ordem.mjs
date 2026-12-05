// Ordem determinística dos itens de uma fila (docs/jogos/diario/PLANO.md, seção 4.10).
// Sem a chave não dá para calcular a ordem; com a mesma chave e os mesmos itens, ela é sempre a mesma,
// então gerar a fila de novo não muda um dia já publicado. É o embaralhamento sem viés do ordem.mjs do
// Primeiro Acorde, com uma subchave HKDF por jogo para a ordem não depender do uso da chave em outro lugar.
import { createHmac, hkdfSync } from 'node:crypto';

/** Subchave do jogo para a ordem (32 bytes). @param {Buffer | string} chave base64 de 32 bytes ou Buffer @param {string} slug */
export function subchaveDaOrdem(chave, slug) {
  const bruta = typeof chave === 'string' ? Buffer.from(chave, 'base64') : chave;
  return Buffer.from(hkdfSync('sha256', bruta, Buffer.alloc(0), `hdl-jogos:ordem:${slug}:v1`, 32));
}

/** Bytes pseudoaleatórios do HMAC; quando um bloco acaba, encadeia outro HMAC. */
function* bytesDoHmac(segredo, mensagem) {
  for (let bloco = 0; ; bloco++) {
    const resumo = createHmac('sha256', segredo).update(bloco === 0 ? mensagem : `${mensagem}#${bloco}`).digest();
    yield* resumo;
  }
}

const LIMITE_32 = 2 ** 32;

/** Próximo inteiro de 32 bits (big-endian) do fluxo de bytes. */
function proximos4(bytes) {
  let v = 0;
  for (let k = 0; k < 4; k++) v = v * 256 + bytes.next().value;
  return v;
}

/**
 * Embaralha os itens de forma determinística a partir da chave, do jogo e do rótulo (por exemplo, o dia e o conteúdo).
 * @template T
 * @param {Buffer | string} chave chave das filas (base64 de 32 bytes)
 * @param {string} slug jogo: entra na subchave
 * @param {string} rotulo identifica o sorteio (dia e itens); o mesmo rótulo dá a mesma ordem
 * @param {T[]} itens
 * @returns {{ itens: T[], indices: number[] }} `indices[i]` é a posição original do item que ficou na posição i
 */
export function ordenarComChave(chave, slug, rotulo, itens) {
  const bytes = bytesDoHmac(subchaveDaOrdem(chave, slug), `${slug}:ordem:${rotulo}`);
  const indices = itens.map((_, i) => i);
  for (let i = indices.length - 1; i >= 1; i--) {
    const faixa = i + 1;
    // 4 bytes por sorteio, com rejeição: com 1 byte, faixas acima de 256 nunca sairiam do laço.
    const limite = LIMITE_32 - (LIMITE_32 % faixa);
    let v;
    do v = proximos4(bytes); while (v >= limite);
    const j = v % faixa;
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return { itens: indices.map((i) => itens[i]), indices };
}
