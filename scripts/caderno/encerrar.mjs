// Fim comum dos robôs do Caderno: avisa o Sentry se houve falha ou ressalva e sai com o código da rodada.
// O motivo vem do próprio log: os robôs escrevem "ERRO: …" no que falhou e "AVISO: …" no que contornaram.
import { format } from 'node:util';
import { reportarErro } from '../../api/_lib/monitoramento.js';

const MAX_LINHAS = 500; // a coleta escreve muito; o aviso leva só as últimas (ver avisos.js)
const GRAVE = /^(?:ERRO\b|Falha inesperada)/;
const RESSALVA = /^AVISO:/;
const FONTE_FORA = /^\[falha\] (.+?): (.+)$/; // escrita pela coleta
const MAX_RESSALVAS = 3;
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

// Uma por problema diferente; fonte fora do ar vem por último, porque é a mais comum e a menos grave.
function listarRessalvas(registro) {
  const textos = [
    ...registro.filter((l) => RESSALVA.test(l)),
    ...registro.flatMap((l) => { const m = l.match(FONTE_FORA); return m ? [`A fonte de notícias ${m[1]} não respondeu (${m[2]}).`] : []; }),
  ];
  return [...new Map(textos.map((t) => [semVariacao(t), t])).values()].slice(0, MAX_RESSALVAS);
}

/**
 * @param {string} robo
 * @param {number} codigo código de saída; diferente de 0 é falha
 * @param {unknown} [erro] exceção que derrubou a rodada, se houve
 */
export async function encerrar(robo, codigo, erro, { env = process.env, relatar = reportarErro, sair = process.exit, log = linhas } = {}) {
  const registro = log.map((l) => semSegredos(l, env));
  const grave = registro.findLast((l) => GRAVE.test(l));
  const falhou = Boolean(erro || codigo || grave);
  const opcoes = { origem: `robo:${robo}`, nivel: falhou ? 'error' : 'warning', execucao: linkDaExecucao(env), registro };

  if (erro) {
    await relatar(erro, opcoes);
  } else {
    const ressalvas = listarRessalvas(registro);
    const motivos = falhou
      ? [grave || ressalvas[0] || `A rodada terminou com falha (código ${codigo}) sem dizer o motivo.`]
      : ressalvas;
    for (const bruto of motivos) {
      const motivo = bruto.replace(/^(?:ERRO|AVISO):\s*/, '');
      await relatar(motivo, { ...opcoes, grupo: [robo, semVariacao(motivo)] });
    }
  }
  sair(codigo);
}
