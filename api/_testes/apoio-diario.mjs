// Apoio dos testes de integração dos jogos diários (docs/jogos/diario/PLANO.md, T8). Não é um teste: o nome não
// termina em .test.mjs, então o `node --test` não o executa. Só dados fictícios; nenhuma chave real.
// Traz o handler real (api/_lib/jogos/rotas.js), um Redis falso que conta comandos como o Upstash cobra
// (1 por EVAL + 1 por redis.call dentro dele + 1 por comando avulso) e dois jogos falsos (gerado e de fila).
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { SCRIPT_RESULTADO_DIARIO } from '../_lib/jogos/diario/resultado.js';
import { cifrar, gerarChave } from '../_lib/jogos/diario/cifra.js';
import { aadDaFila } from '../_lib/jogos/diario/chaves.js';
import { REGRAS_FALSAS } from '../../src/jogos/diario/regras-falsas.mjs';

export const AGORA = Date.parse('2026-12-05T15:00:00Z'); // 12:00 em Brasília
export const HOJE = '2026-12-05';
export const ONTEM = '2026-12-04';
export const ANTEONTEM = '2026-12-03';
export const AMANHA = '2026-12-06';
export const SLUG = 'jogo-falso';
export const ENV = { VERCEL_ENV: 'development', JOGOS_SEGREDO_SESSAO: 'segredo-teste', CADERNO_SALT: 'sal' };
/** Produção de verdade: Turnstile precisa de chave. */
export const ENV_PRODUCAO = { ...ENV, VERCEL_ENV: 'production', TURNSTILE_SECRET_KEY: 'chave-turnstile-falsa' };

/** Marcas para achar vazamento: o que é da fila real nunca pode aparecer no ensaio. */
export const MARCA_REAL = 'REAL-SEGREDO';
export const MARCA_EXEMPLO = 'EXEMPLO-PUBLICO';

/**
 * Redis falso: reproduz o script do resultado em JS e conta comandos. Qualquer outro comando lança, para o teste
 * pegar um acesso novo ao Redis. `lancaTudo` faz qualquer acesso falhar (prova de que a rota não toca o Redis).
 */
export function redisContador({ lancaTudo = false } = {}) {
  const r = {
    comandos: 0, marcas: new Map(), hash: {}, chamadas: [],
    eval: async (script, keys, args) => {
      if (lancaTudo) throw new Error('Redis não deveria ser tocado');
      if (script !== SCRIPT_RESULTADO_DIARIO) throw new Error('script inesperado');
      r.chamadas.push({ tipo: 'eval', keys, args });
      r.comandos += 2; // EVAL + SET NX EX
      if (r.marcas.has(keys[0])) return 0;
      r.marcas.set(keys[0], '1');
      r.comandos += 1; // HINCRBY
      r.hash[args[0]] = (r.hash[args[0]] ?? 0) + 1;
      return 1;
    },
    hgetall: async (chave) => {
      if (lancaTudo) throw new Error('Redis não deveria ser tocado');
      r.chamadas.push({ tipo: 'hgetall', chave });
      r.comandos += 1;
      return { ...r.hash };
    },
  };
  return new Proxy(r, {
    get(alvo, nome) {
      if (nome in alvo || typeof nome === 'symbol') return alvo[nome];
      throw new Error(`Comando inesperado no Redis: ${String(nome)}`);
    },
  });
}

/** fetch falso do Turnstile; conta quantas vezes foi chamado. */
export function turnstileFalso(aprovar = true) {
  const f = { chamadas: 0 };
  f.fetchFn = async () => {
    f.chamadas += 1;
    return { json: async () => ({ success: aprovar }) };
  };
  return f;
}

/** Corpo do dia do jogo falso: `alvo` e uma `dica` que diz de onde o conteúdo veio. */
const validarDia = (d) => Number.isInteger(d.alvo) && d.alvo >= 1 && d.alvo <= 9 && typeof d.dica === 'string';
const validarFila = (fila) => {
  const erros = fila.dias.flatMap((d, i) => (validarDia(d) ? [] : [`dia ${i + 1} inválido`]));
  return { ok: erros.length === 0, erros };
};
const comunidade = { tipo: 'categorias', codigos: ['1', '2', '3', 'x'] };

/** Jogo falso gerado: alvo fixo (5), como o de Coroas e Colmeia sem fila. */
export const JOGO_GERADO = {
  slug: SLUG,
  sigla: 'jf',
  regras: REGRAS_FALSAS,
  conteudo: { tipo: 'gerado', versoes: [{ desde: null, gerar: () => ({ alvo: 5, dica: 'GERADO' }) }] },
  paraOAparelho: (d) => ({ alvo: d.alvo, dica: d.dica }),
  comunidade,
};
export const ALVO_GERADO = 5;

const filaDe = (rotulo, alvos) => ({
  versao: 1, jogo: SLUG, geradoEm: '2026-12-01T00:00:00.000Z', rascunho: false,
  dias: alvos.map((alvo, i) => ({ dia: i + 1, alvo, dica: `${rotulo}-${i + 1}` })),
});
/** 40 dias, para a estreia de 2026-12-01 cair no meio da fila. */
export const ALVOS_REAIS = Array.from({ length: 40 }, (_, i) => (i % 9) + 1);
export const ALVOS_EXEMPLO = [2, 4, 6];
export const FILA_REAL = filaDe(MARCA_REAL, ALVOS_REAIS);
export const FILA_EXEMPLO = filaDe(MARCA_EXEMPLO, ALVOS_EXEMPLO);

/** Módulo da fila real aberto (como a fila de exemplo) ou cifrado com a chave dada. */
export function moduloReal({ cifrado = false, chave = null, fila = FILA_REAL } = {}) {
  if (!cifrado) return { versao: 1, formato: 'aberto', jogo: SLUG, inicio: null, fila };
  return {
    versao: 1, formato: 'cifrado', jogo: SLUG, inicio: null, geradoEm: fila.geradoEm, totalDias: fila.dias.length,
    cifra: cifrar(JSON.stringify(fila), chave ?? gerarChave(), aadDaFila(SLUG)),
  };
}

/** Jogo falso de fila: a real (`gerada`) e a de exemplo pública. */
export function criarJogoFila({ gerada = moduloReal() } = {}) {
  return {
    slug: SLUG,
    sigla: 'jf',
    regras: REGRAS_FALSAS,
    conteudo: {
      tipo: 'fila',
      gerada,
      exemplo: { versao: 1, formato: 'aberto', jogo: SLUG, inicio: null, fila: FILA_EXEMPLO },
      validarFila,
    },
    paraOAparelho: (d) => ({ alvo: d.alvo, dica: d.dica }),
    comunidade,
  };
}

/** Chama o handler real com um req/res mínimos. `agora` pode ser número ou função. */
export function chamar(handler, { method = 'GET', rota, query = {}, body, cookie, jogo = SLUG, ip = '1.2.3.4' }) {
  const qs = new URLSearchParams({ jogo, ...query }).toString();
  const headers = { host: 'site.test', 'x-forwarded-for': ip, ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) };
  if (cookie) headers.cookie = cookie;
  const res = { headers: {}, statusCode: 200, corpo: null, texto: '' };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.end = (s) => { res.texto = s ?? ''; res.corpo = s ? JSON.parse(s) : null; };
  return handler({ method, url: `/api/jogos/${rota}?${qs}`, body, headers }, res).then(() => res);
}

/** Handler real com o jogo falso. `deps` sobrescreve qualquer dependência (env, agora, estreia em `diario`). */
export function montar({ jogo = JOGO_GERADO, redis, env = ENV, agora = AGORA, estreia = null, turnstile, deps = {} } = {}) {
  const r = redis === undefined ? redisContador() : redis;
  const t = turnstile ?? turnstileFalso();
  const handler = criarHandlerJogos({
    redis: r, env, agora, fetchFn: t.fetchFn, diario: { jogos: { [SLUG]: jogo }, estreia }, ...deps,
  });
  return { redis: r, handler, turnstile: t };
}

/** Pega o cookie de sessão (só "nome=valor") de uma resposta. */
export const cookieDe = (res) => String(res.headers['set-cookie'] ?? '').split(';')[0];

/** Silencia console.error durante um teste e devolve as linhas, para conferir que o log não traz conteúdo. */
export function capturarErros() {
  const original = console.error;
  const linhas = [];
  console.error = (...args) => { linhas.push(args.map(String).join(' ')); };
  return { linhas, restaurar: () => { console.error = original; } };
}
