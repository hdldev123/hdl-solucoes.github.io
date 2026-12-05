// @ts-check
// Comunidade dos jogos diários no aparelho (docs/jogos/diario/PLANO.md, D-16): faixas, percentil e o próprio resultado.
// Puro. O servidor usa `codigoDaFaixa` para conferir o código de fim das regras.

/**
 * Código da faixa de um valor: o índice (texto) da primeira faixa cujo limite alcança o valor. A faixa i vai até
 * limites[i] (inclusive); a última é aberta.
 * @param {readonly number[]} limites @param {number} valor
 */
export function codigoDaFaixa(limites, valor) {
  const i = limites.findIndex((limite) => valor <= limite);
  return String(i === -1 ? limites.length : i);
}

/**
 * Código do próprio resultado na distribuição: o do fim (categorias) ou a faixa do valor (faixas), como o servidor grava.
 * @param {import('./contrato.js').Comunidade} comunidade @param {{ codigo: string, valor?: number }} fim
 */
export function codigoNaComunidade(comunidade, fim) {
  if (comunidade.tipo === 'faixas' && typeof fim.valor === 'number' && Number.isFinite(fim.valor)) return codigoDaFaixa(comunidade.limites, fim.valor);
  return fim.codigo;
}

/**
 * Percentil do próprio resultado: a parte das pessoas com resultado pior que o seu, de 0 a 100 (inteiro). Dentro da
 * faixa do resultado a contagem é interpolada pela posição do valor. Devolve null com menos de 2 pessoas ou com
 * a distribuição incompatível com os limites. Na faixa aberta (sem limite superior para interpolar) vale o meio da faixa.
 * @param {import('./contrato.js').ComunidadeFaixas} comunidade @param {number} valor
 * @returns {number | null}
 */
export function percentilNasFaixas(comunidade, valor) {
  const { limites, pessoas, melhorMenor, total } = comunidade;
  if (!Number.isFinite(valor) || total < 2 || pessoas.length !== limites.length + 1) return null;
  const i = Number(codigoDaFaixa(limites, valor));
  const superior = limites[i];
  const inferior = i === 0 ? Math.min(0, valor) : limites[i - 1];
  let fracao = 0.5;
  if (superior !== undefined && superior > inferior) fracao = Math.min(1, Math.max(0, (valor - inferior) / (superior - inferior)));
  // `fracao`: quanto do caminho da faixa (do menor ao maior valor) o resultado já andou.
  const dentroPior = pessoas[i] * (melhorMenor ? 1 - fracao : fracao);
  const faixasPiores = melhorMenor ? pessoas.slice(i + 1) : pessoas.slice(0, i);
  const piores = faixasPiores.reduce((a, b) => a + b, 0) + dentroPior;
  return Math.round(Math.min(100, Math.max(0, (piores / total) * 100)));
}

/**
 * Percentil a mostrar na tela do fim: só para quem venceu e só em distribuição de faixas com valor do resultado;
 * nos demais casos, null (quem não venceu não vê "melhor que N%").
 * @param {import('./contrato.js').Comunidade} comunidade @param {{ valor?: number }} fim @param {boolean} venceu
 * @returns {number | null}
 */
export function percentilParaMostrar(comunidade, fim, venceu) {
  if (!venceu || comunidade.tipo !== 'faixas' || typeof fim.valor !== 'number') return null;
  return percentilNasFaixas(comunidade, fim.valor);
}

/**
 * Soma o próprio resultado à contagem mostrada, só quando a resposta da CDN é anterior ao envio (D-16): se ela é
 * posterior, o servidor já contou. `enviadoEm` em ms, no relógio do servidor (o `agora` da resposta do envio).
 * Devolve uma resposta nova; código que a distribuição não conhece não muda nada.
 * @param {import('./contrato.js').RespostaComunidade} resposta @param {string} meuCodigo @param {number} enviadoEm
 * @returns {import('./contrato.js').RespostaComunidade}
 */
export function somarProprioResultado(resposta, meuCodigo, enviadoEm) {
  const atualizadoEm = Date.parse(resposta.atualizadoEm);
  if (!Number.isFinite(atualizadoEm) || !Number.isFinite(enviadoEm) || atualizadoEm >= enviadoEm) return resposta;
  const { comunidade } = resposta;
  const i = comunidade.tipo === 'faixas' ? Number(meuCodigo) : comunidade.codigos.indexOf(meuCodigo);
  if (!Number.isInteger(i) || i < 0 || i >= comunidade.pessoas.length) return resposta;
  const pessoas = comunidade.pessoas.map((n, k) => (k === i ? n + 1 : n));
  return { ...resposta, comunidade: { ...comunidade, total: comunidade.total + 1, pessoas } };
}

/**
 * Quais fatias do gráfico mostrar: corta as vazias das pontas (antes da primeira e depois da última com gente), mas
 * nunca a fatia da própria pessoa, mesmo vazia. As vazias do meio ficam. Sem ninguém e sem fatia própria, mostra tudo.
 * Devolve o intervalo [de, ate] de índices, inclusive.
 * @param {readonly number[]} pessoas @param {number | null} meuIndice
 * @returns {[number, number]}
 */
export function intervaloVisivel(pessoas, meuIndice) {
  let de = pessoas.findIndex((n) => n > 0);
  let ate = pessoas.length - 1 - [...pessoas].reverse().findIndex((n) => n > 0);
  if (de === -1) {
    de = pessoas.length;
    ate = -1;
  }
  if (meuIndice !== null && Number.isInteger(meuIndice) && meuIndice >= 0 && meuIndice < pessoas.length) {
    de = Math.min(de, meuIndice);
    ate = Math.max(ate, meuIndice);
  }
  return de > ate ? [0, pessoas.length - 1] : [de, ate];
}

/** Parte das pessoas, em %, com 1 casa decimal. @param {number} pessoas @param {number} total */
export function percentualDe(pessoas, total) {
  return total > 0 ? Math.round((pessoas / total) * 1000) / 10 : 0;
}

/** "12,5%" (vírgula decimal, sem casa inútil). @param {number} p */
export function formatarPercentual(p) {
  return `${String(p).replace('.', ',')}%`;
}

/**
 * Rótulo padrão de uma faixa ("até 10", "mais de 10 até 20", "mais de 60"); os jogos trocam por rótulo com unidade.
 * @param {readonly number[]} limites @param {number} i
 */
export function rotuloPadraoDaFaixa(limites, i) {
  if (i === 0) return `até ${limites[0]}`;
  if (i >= limites.length) return `mais de ${limites[limites.length - 1]}`;
  return `mais de ${limites[i - 1]} até ${limites[i]}`;
}

/** Rótulo padrão de uma fatia do gráfico, pelo código dela (categoria ou índice da faixa). @param {string} codigo @param {import('./contrato.js').Comunidade} comunidade */
export function rotuloPadraoDaFatia(codigo, comunidade) {
  return comunidade.tipo === 'faixas' ? rotuloPadraoDaFaixa(comunidade.limites, Number(codigo)) : codigo;
}
