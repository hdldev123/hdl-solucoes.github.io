// Fim comum dos robôs do Caderno: avisa o Sentry se houve falha ou ressalva e sai com o código da rodada.
// O motivo vem do próprio log: os robôs escrevem "ERRO: …" no que falhou e "AVISO: …" no que contornaram.
import { format } from 'node:util';
import { reportarErro } from '../../api/_lib/monitoramento.js';

const MAX_LINHAS = 60;
const GRAVE = /^(?:ERRO\b|Falha inesperada)/;
const RESSALVA = /^(?:AVISO:|\[falha\])/;
const NOME_DE_SEGREDO = /KEY|TOKEN|SECRET|SENHA|SALT/;
const linhas = [];

/** Passa a guardar as últimas linhas do console, para irem junto do aviso. */
export function acompanharLog(alvo = console) {
  for (const metodo of ['log', 'warn', 'error']) {
    const original = alvo[metodo].bind(alvo);
    alvo[metodo] = (...args) => {
      linhas.push(...format(...args).split('\n').map((l) => l.trim()).filter(Boolean));
      linhas.splice(0, linhas.length - MAX_LINHAS);
      original(...args);
    };
  }
}

// O GitHub só esconde os segredos no log dele. A limpeza do Sentry pega os tokens longos; isto pega todos.
function semSegredos(texto, env) {
  return Object.entries(env)
    .filter(([nome, valor]) => NOME_DE_SEGREDO.test(nome) && valor?.length >= 6)
    .reduce((t, [, valor]) => t.replaceAll(valor, '[segredo]'), texto);
}

function linkDaExecucao(env) {
  if (!env.GITHUB_RUN_ID) return undefined;
  return `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`;
}

// O mesmo problema em outra notícia ou outro horário cai no mesmo item do Sentry.
const semVariacao = (texto) => texto.replace(/"[^"]*"/g, '""').replace(/\([^)]*\)/g, '()').replace(/\d+/g, '0');

/**
 * @param {string} robo
 * @param {number} codigo código de saída; diferente de 0 é falha
 * @param {unknown} [erro] exceção que derrubou a rodada, se houve
 */
export async function encerrar(robo, codigo, erro, { env = process.env, relatar = reportarErro, sair = process.exit, log = linhas } = {}) {
  const registro = log.map((l) => semSegredos(l, env));
  const grave = registro.findLast((l) => GRAVE.test(l));
  const ressalva = registro.find((l) => RESSALVA.test(l));
  const falhou = Boolean(erro || codigo || grave);

  if (falhou || ressalva) {
    const opcoes = { origem: `robo:${robo}`, nivel: falhou ? 'error' : 'warning', execucao: linkDaExecucao(env), registro };
    if (erro) {
      await relatar(erro, opcoes);
    } else {
      const motivo = (grave || ressalva || `A rodada terminou com falha (código ${codigo}) sem dizer o motivo.`)
        .replace(/^(?:ERRO|AVISO):\s*|^\[falha\]\s*/, '');
      await relatar(motivo, { ...opcoes, grupo: [robo, semVariacao(motivo)] });
    }
  }
  sair(codigo);
}
