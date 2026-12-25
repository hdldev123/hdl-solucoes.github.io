// Fim comum dos robôs do Caderno: avisa o Sentry se houve falha e sai com o código da rodada.
import { reportarErro } from '../../api/_lib/monitoramento.js';

function linkDaExecucao(env) {
  if (!env.GITHUB_RUN_ID) return undefined;
  return `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`;
}

/**
 * @param {string} robo
 * @param {number} codigo código de saída; diferente de 0 é falha
 * @param {unknown} [erro] exceção que derrubou a rodada, se houve
 */
export async function encerrar(robo, codigo, erro, { env = process.env, relatar = reportarErro, sair = process.exit } = {}) {
  if (erro || codigo) {
    // A rodada que devolve código de falha já escreveu o motivo no log: o aviso leva o link.
    await relatar(erro || new Error(`O robô ${robo} terminou com falha. Veja o motivo no log da execução.`), {
      origem: `robo:${robo}`,
      execucao: linkDaExecucao(env),
    });
  }
  sair(codigo);
}
