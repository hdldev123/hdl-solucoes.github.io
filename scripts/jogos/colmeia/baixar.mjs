// Download das fontes do dicionário (docs/jogos/colmeia/PLANO.md, seção 8): só https (também nos redirecionamentos), User-Agent genérico, tempo limite
// de 120 s por arquivo e teto de 150 MB. Os arquivos vão para fontes/ (fora do git).
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const TEMPO_LIMITE_MS = 120_000;
export const TETO_BYTES = 150 * 1024 * 1024;

/** @param {Buffer | Uint8Array} dados */
export const sha256De = (dados) => createHash('sha256').update(dados).digest('hex');

const MAX_REDIRECIONAMENTOS = 5;
const USER_AGENT = 'dicionario-colmeia/1';

/**
 * Baixa um arquivo. Só segue https (em cada salto, com limite de saltos), recusa pelo content-length acima do teto antes de
 * ler e corta a leitura em partes quando passa do teto.
 * @param {string} url @param {typeof fetch} [fetchFn]
 * @returns {Promise<Buffer>}
 */
export async function baixarArquivo(url, fetchFn = fetch) {
  let alvo = url;
  for (let salto = 0; salto <= MAX_REDIRECIONAMENTOS; salto++) {
    let destino;
    try { destino = new URL(alvo); } catch { throw new Error('Endereço inválido.'); }
    if (destino.protocol !== 'https:') throw new Error('Só https é aceito.');
    const r = await fetchFn(alvo, { signal: AbortSignal.timeout(TEMPO_LIMITE_MS), headers: { 'user-agent': USER_AGENT }, redirect: 'manual' });
    if (r.status >= 300 && r.status < 400) {
      const para = r.headers?.get?.('location');
      if (!para) throw new Error('Redirecionamento sem destino.');
      try { alvo = new URL(para, alvo).href; } catch { throw new Error('Redirecionamento inválido.'); }
      continue;
    }
    if (!r.ok) throw new Error(`Resposta ${r.status}.`);
    const declarado = Number(r.headers?.get?.('content-length') ?? 0);
    if (declarado > TETO_BYTES) throw new Error('Arquivo acima do teto.');
    const leitor = r.body?.getReader();
    if (!leitor) throw new Error('Resposta sem corpo.');
    /** @type {Uint8Array[]} */ const partes = [];
    let lido = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      lido += value.length;
      if (lido > TETO_BYTES) {
        await leitor.cancel();
        throw new Error('Arquivo acima do teto.');
      }
      partes.push(value);
    }
    return Buffer.concat(partes);
  }
  throw new Error('Redirecionamentos demais.');
}

/**
 * Baixa (ou só lê) as fontes em `pasta` e confere o SHA-256 de cada uma contra o fixado (quando há).
 * @param {{ pasta: string, fontes: readonly { arquivo: string, url: string, sha256: string | null }[], baixar: boolean, fetchFn?: typeof fetch }} p
 * @returns {Promise<{ textos: Record<string, string>, shas: Record<string, string> }>}
 */
export async function prepararFontes({ pasta, fontes, baixar, fetchFn }) {
  await mkdir(pasta, { recursive: true });
  /** @type {Record<string, string>} */ const textos = {};
  /** @type {Record<string, string>} */ const shas = {};
  for (const f of fontes) {
    const caminho = join(pasta, f.arquivo);
    let dados;
    if (baixar) {
      dados = await baixarArquivo(f.url, fetchFn);
      if (f.sha256 && f.sha256 !== sha256De(dados)) throw new Error(`SHA-256 de ${f.arquivo} diferente do fixado.`);
      await writeFile(caminho, dados);
    } else {
      try { dados = await readFile(caminho); } catch { throw new Error(`Fonte ausente: ${f.arquivo}. Rode sem --sem-baixar.`); }
    }
    const sha = sha256De(dados);
    if (f.sha256 && f.sha256 !== sha) throw new Error(`SHA-256 de ${f.arquivo} diferente do fixado.`);
    shas[f.arquivo] = sha;
    textos[f.arquivo] = dados.toString('utf8');
  }
  return { textos, shas };
}
