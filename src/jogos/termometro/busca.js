// @ts-check
// Busca do palpite digitado na lista de palavras do jogo (docs/jogos/termometro/PLANO.md, TM-06 e seção 9.2).
// Fica fora das regras: mudar aqui não muda `REGRAS.versao`, porque o que vai ao servidor é o id da palavra.
// Pura: recebe a lista (a ordem dela define os ids).

/** Maior palpite digitado aceito, em letras. */
export const MAX_LETRAS = 40;
const RE_SO_LETRAS = /^\p{L}+$/u;

/** Chave de busca: minúscula e sem acento nem cedilha. @param {string} texto */
export function chaveSemAcento(texto) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().normalize('NFC');
}

/** Texto digitado, arrumado: espaços das pontas fora, minúscula e forma NFC. @param {string} bruto */
export const limparPalpite = (bruto) => bruto.normalize('NFC').trim().toLocaleLowerCase('pt-BR');

/**
 * Candidatos de singular a partir da chave de um plural, na ordem da seção 9.2.
 * @param {string} k
 * @returns {string[]}
 */
export function candidatosDePlural(k) {
  /** @type {string[]} */
  const c = [];
  const termina = (/** @type {string} */ fim) => k.endsWith(fim) && k.length > fim.length;
  const trocar = (/** @type {string} */ fim, /** @type {string} */ por) => k.slice(0, k.length - fim.length) + por;
  if (termina('oes')) c.push(trocar('oes', 'ao'));
  if (termina('aes')) c.push(trocar('aes', 'ao'));
  if (termina('aos')) c.push(trocar('aos', 'ao'));
  if (termina('ais')) c.push(trocar('ais', 'al'));
  if (termina('eis')) c.push(trocar('eis', 'el'), trocar('eis', 'il'));
  if (termina('ois')) c.push(trocar('ois', 'ol'));
  if (termina('uis')) c.push(trocar('uis', 'ul'));
  if (termina('is')) c.push(trocar('is', 'il'));
  if (termina('ns')) c.push(trocar('ns', 'm'));
  if (termina('res') || termina('zes') || termina('ses')) c.push(k.slice(0, -2));
  if (termina('s')) c.push(k.slice(0, -1));
  return c;
}

/**
 * Candidatos de masculino a partir da chave de um feminino. `eraTil`: a forma digitada terminava em "ã".
 * @param {string} k @param {boolean} eraTil
 * @returns {string[]}
 */
export function candidatosDeFeminino(k, eraTil) {
  /** @type {string[]} */
  const c = [];
  if (k.length > 2 && k.endsWith('a')) c.push(`${k.slice(0, -1)}o`);
  if (k.length > 3 && k.endsWith('ora')) c.push(`${k.slice(0, -1)}`);
  if (k.length > 3 && k.endsWith('esa')) c.push(`${k.slice(0, -1)}`);
  if (eraTil && k.length > 1 && k.endsWith('a')) c.push(`${k}o`);
  return c;
}

/**
 * @typedef {{ id: number, palavra: string, contouComo: boolean }} Achado
 *   `contouComo`: a palavra do jogo é diferente da digitada (acento, plural ou feminino): a tela avisa
 * @typedef {{ achar: (bruto: string) => Achado | null, total: number }} Busca
 */

/**
 * Monta a busca. A chave sem acento repetida vale para a primeira palavra da lista (a mais frequente, TM-03).
 * @param {readonly string[]} palavras
 * @returns {Busca}
 */
export function montarBusca(palavras) {
  /** @type {Map<string, number>} */
  const exata = new Map();
  /** @type {Map<string, number>} */
  const chaves = new Map();
  palavras.forEach((p, id) => {
    if (!exata.has(p)) exata.set(p, id);
    const k = chaveSemAcento(p);
    if (!chaves.has(k)) chaves.set(k, id);
  });
  const achado = (/** @type {number} */ id, /** @type {string} */ digitada) => ({ id, palavra: palavras[id], contouComo: palavras[id] !== digitada });

  return {
    total: palavras.length,
    achar(bruto) {
      const digitada = limparPalpite(String(bruto));
      if (digitada.length === 0 || digitada.length > MAX_LETRAS || !RE_SO_LETRAS.test(digitada)) return null;
      const igual = exata.get(digitada);
      if (igual !== undefined) return achado(igual, digitada);
      const k = chaveSemAcento(digitada);
      const semAcento = chaves.get(k);
      if (semAcento !== undefined) return achado(semAcento, digitada);

      const plurais = candidatosDePlural(k);
      const tentativas = [...plurais];
      const doTil = [digitada, digitada.replace(/s$/, '')].filter((t) => t.endsWith('ã'));
      const eraTil = doTil.length > 0;
      for (const base of [k, ...plurais]) tentativas.push(...candidatosDeFeminino(base, eraTil && base.endsWith('a')));
      for (const candidato of tentativas) {
        const id = chaves.get(candidato);
        if (id !== undefined) return achado(id, digitada);
      }
      return null;
    },
  };
}
