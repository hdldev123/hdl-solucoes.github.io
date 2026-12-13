// @ts-check
// Download das fontes do Termômetro (docs/jogos/termometro/PLANO.md, seção 8.1). Só roda na máquina de quem gera.
// Só https e só hosts conhecidos (inclusive nos redirecionamentos), tempo limite, teto de tamanho e `User-Agent` genérico. Nada vai para o git:
// tudo cai em scripts/jogos/termometro/fontes/.

export const PASTA_FONTES = 'scripts/jogos/termometro/fontes';
const TEMPO_LIMITE_MS = 10 * 60 * 1000;
const MAX_REDIRECIONAMENTOS = 5;
/** Hosts aceitos nos redirecionamentos: os das URLs fixas e as CDNs do Hugging Face (arquivos grandes saem de cdn-lfs.huggingface.co ou de *.hf.co). */
const HOSTS_EXATOS = new Set(['huggingface.co', 'raw.githubusercontent.com']);
const SUFIXOS_ACEITOS = ['.huggingface.co', '.hf.co'];
/** @param {string} host */
export const hostAceito = (host) => HOSTS_EXATOS.has(host) || SUFIXOS_ACEITOS.some((s) => host.endsWith(s));
const USER_AGENT = 'Mozilla/5.0 (compatible; atualizador-de-fontes)';

/** Revisão fixada do modelo do NILC (word2vec skip-gram 300d, CC BY 4.0). */
export const REVISAO_MODELO = '6a0c2e7204cf769c46bc37d1f7dd0ad824602ff2';
/** Commit fixado do PortiLexicon-UD (MIT). */
export const COMMIT_PORTILEXICON = '315e063da1f89c89e2097c6e72428ebefb9ab1d1';
export const LINHAS_DO_MODELO = 929606;
export const DIMENSOES = 300;
/** Só as primeiras 100 mil linhas da matriz (as palavras mais frequentes) vão para o jogo. */
export const LINHAS_BAIXADAS = 100000;

const URL_MODELO = `https://huggingface.co/nilc-nlp/word2vec-skip-gram-300d/resolve/${REVISAO_MODELO}`;
const URL_LEXICO = `https://raw.githubusercontent.com/LuceleneL/PortiLexicon-UD/${COMMIT_PORTILEXICON}`;

/** Arquivos baixados por inteiro: nome em fontes/, endereço e teto de tamanho. */
export const ARQUIVOS = Object.freeze([
  { arquivo: 'NOUN.tsv', url: `${URL_LEXICO}/NOUN.tsv`, maximo: 20 * 1024 * 1024 },
  { arquivo: 'ADJ.tsv', url: `${URL_LEXICO}/ADJ.tsv`, maximo: 30 * 1024 * 1024 },
  { arquivo: 'VERB.tsv', url: `${URL_LEXICO}/VERB.tsv`, maximo: 150 * 1024 * 1024 },
  { arquivo: 'LICENSE-portilexicon.txt', url: `${URL_LEXICO}/LICENSE`, maximo: 64 * 1024 },
  { arquivo: 'vocab.txt', url: `${URL_MODELO}/vocab.txt`, maximo: 16 * 1024 * 1024 },
]);
export const URL_MATRIZ = `${URL_MODELO}/embeddings.safetensors`;
/** O cabeçalho do safetensors tem 96 bytes; pedimos 1 KB. */
export const BYTES_DO_CABECALHO = 1024;

/**
 * Baixa uma URL, inteira ou só uma faixa de bytes. `faixa` = [primeiro, último] inclusive; a resposta precisa ser 206 com
 * exatamente esses bytes, senão falha (um servidor que ignora a faixa mandaria o arquivo inteiro).
 * @param {typeof fetch} fetchFn
 * @param {string} url
 * @param {{ maximo: number, faixa?: [number, number] }} opcoes
 * @returns {Promise<Buffer>}
 */
export async function baixar(fetchFn, url, { maximo, faixa }) {
  /** @type {Record<string, string>} */
  const headers = { 'user-agent': USER_AGENT };
  if (faixa) headers.range = `bytes=${faixa[0]}-${faixa[1]}`;
  let alvo = url;
  for (let salto = 0; salto <= MAX_REDIRECIONAMENTOS; salto++) {
    let destino;
    try { destino = new URL(alvo); } catch { throw new Error('endereço inválido'); }
    if (destino.protocol !== 'https:') throw new Error('só https é aceito');
    const r = await fetchFn(alvo, { signal: AbortSignal.timeout(TEMPO_LIMITE_MS), headers, redirect: 'manual' });
    if (r.status >= 300 && r.status < 400) {
      await r.body?.cancel();
      const para = r.headers?.get?.('location');
      if (!para) throw new Error('redirecionamento sem destino');
      let proximo;
      try { proximo = new URL(para, alvo); } catch { throw new Error('redirecionamento inválido'); }
      if (proximo.protocol === 'https:' && !hostAceito(proximo.hostname)) throw new Error('redirecionamento para um endereço não aceito');
      alvo = proximo.href;
      continue;
    }
    if (faixa ? r.status !== 206 : !r.ok) throw new Error(`resposta ${r.status}${faixa && r.status === 200 ? ' (o servidor ignorou a faixa pedida)' : ''}`);
    const esperado = faixa ? faixa[1] - faixa[0] + 1 : null;
    const declarado = Number(r.headers?.get?.('content-length') ?? 0);
    if (declarado > maximo || (esperado !== null && esperado > maximo)) throw new Error('arquivo grande demais');
    const partes = [];
    let lido = 0;
    const leitor = r.body?.getReader();
    if (!leitor) throw new Error('resposta sem corpo');
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      lido += value.length;
      if (lido > maximo) {
        await leitor.cancel();
        throw new Error('arquivo grande demais');
      }
      partes.push(value);
    }
    if (esperado !== null && lido !== esperado) throw new Error(`download incompleto: ${lido} de ${esperado} bytes`);
    return Buffer.concat(partes);
  }
  throw new Error('redirecionamentos demais');
}
