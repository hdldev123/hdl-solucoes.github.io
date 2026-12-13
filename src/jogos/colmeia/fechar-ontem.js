// @ts-check
// Encerra a partida de ontem na próxima abertura (docs/jogos/colmeia/PLANO.md, seção 9, CM-Q2 (a)): quem jogou e não apertou
// "Encerrar o dia" não perde o resultado nem a sequência. Usa só funções exportadas da base, sem editar arquivo comum.
// Vai para o navegador: nunca importe aqui nada de api/.
import { JOGOS_DIARIOS, chaveLocal } from '../diario/contrato.js';
import { diaValido, somarDias } from '../diario/dia.js';
import { gravarPartida, lerPartida } from '../diario/partida-local.js';
import { reproduzirPartida } from '../diario/refazer.js';
import { gravarHistorico, lerHistorico, registrarResultado } from '../diario/sequencia.js';
import { lerJson, gravarJson } from '../disco-de-ouro/progresso.js';
import { REGRAS, conteudoValido } from './regras.js';
import { ehVitoria } from './tela.js';

const SIGLA = JOGOS_DIARIOS.colmeia;

/**
 * O dia guardado no aparelho: o conteúdo (menos de 1 KB) que a tela precisa para refazer a partida de ontem.
 * @typedef {{ dia: string, numero: number, conteudo: import('./regras.js').ConteudoColmeia }} DiaGuardado
 */

/** Guarda o dia que está na tela. Só grava se mudou. @param {DiaGuardado} dia @param {Storage | null} [armazenamento] */
export function guardarDia(dia, armazenamento) {
  const atual = lerDiaGuardado(armazenamento);
  if (atual && atual.dia === dia.dia && atual.numero === dia.numero) return;
  const chave = chaveLocal(SIGLA, 'dia');
  const valor = { dia: dia.dia, numero: dia.numero, conteudo: dia.conteudo };
  if (armazenamento === undefined) gravarJson(chave, valor);
  else gravarJson(chave, valor, armazenamento);
}

/** O dia guardado, ou null se não há ou está corrompido. @param {Storage | null} [armazenamento] @returns {DiaGuardado | null} */
export function lerDiaGuardado(armazenamento) {
  const chave = chaveLocal(SIGLA, 'dia');
  const bruto = armazenamento === undefined ? lerJson(chave) : lerJson(chave, armazenamento);
  if (!bruto || typeof bruto !== 'object') return null;
  if (!diaValido(bruto.dia) || !Number.isInteger(bruto.numero) || bruto.numero < 1 || !conteudoValido(bruto.conteudo)) return null;
  return { dia: bruto.dia, numero: bruto.numero, conteudo: bruto.conteudo };
}

/**
 * Encerra a partida de ontem, se ela não terminou e tem pelo menos 1 palavra: acrescenta `{ encerrar: true }`, refaz com as
 * regras, grava com envio pendente e registra o dia na sequência. A casca, na abertura, move essa partida para os pendentes
 * e a envia. A partida de hoje não é tocada.
 * @param {string} hoje dia de hoje (AAAA-MM-DD, o do servidor) @param {Storage | null} [armazenamento]
 * @returns {'encerrada' | 'sem_dia' | 'sem_partida' | 'ja_terminou' | 'sem_palavra' | 'invalida'}
 */
export function fecharOntem(hoje, armazenamento) {
  if (!diaValido(hoje)) return 'sem_dia';
  const ontem = somarDias(hoje, -1);
  const guardado = lerDiaGuardado(armazenamento);
  if (!guardado || guardado.dia !== ontem) return 'sem_dia';
  const partida = lerPartida(SIGLA, ontem, REGRAS.versao, armazenamento);
  if (!partida) return 'sem_partida';
  if (partida.fim) return 'ja_terminou';
  if (partida.jogadas.length === 0) return 'sem_palavra';
  const jogadas = [...partida.jogadas, { encerrar: true }];
  const refeita = reproduzirPartida(REGRAS, guardado.conteudo, jogadas);
  if (!refeita || !refeita.fim) return 'invalida';
  gravarPartida(SIGLA, { ...partida, jogadas, fim: refeita.fim, envio: { situacao: 'pendente' } }, armazenamento);
  const historico = registrarResultado(lerHistorico(SIGLA, armazenamento), ontem, {
    numero: guardado.numero,
    codigo: refeita.fim.codigo,
    vitoria: ehVitoria(),
  });
  gravarHistorico(SIGLA, historico, armazenamento);
  return 'encerrada';
}

/**
 * Cliente da API que, a cada desafio carregado (na abertura e na virada do dia), encerra a partida de ontem antes de a casca
 * montar a partida de hoje (a casca apaga a partida de ontem que não terminou). Usa o dia do servidor.
 * @template {{ desafio: (dia: string) => Promise<{ dia: string }> }} C
 * @param {C} cliente @param {(hoje: string) => unknown} [fechar]
 * @returns {C}
 */
export function comFechamentoDeOntem(cliente, fechar = (hoje) => fecharOntem(hoje)) {
  return {
    ...cliente,
    desafio: async (/** @type {string} */ dia) => {
      const resposta = await cliente.desafio(dia);
      try {
        if (resposta && typeof resposta.dia === 'string') fechar(resposta.dia);
      } catch {
        // Falha ao encerrar a de ontem nunca impede de jogar hoje.
      }
      return resposta;
    },
  };
}
