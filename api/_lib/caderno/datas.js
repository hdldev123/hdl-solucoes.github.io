// Datas comemorativas do Instagram no Redis: editadas no CMS e lidas pelo agendador da Vercel, pela
// rota da arte (/api/caderno/ig/{id}.data.jpg) e pelo publicador (scripts/caderno/instagram-datas.mjs).
// O calendário e a validação ficam em src/cms/datas.js, compartilhados com o painel.
import {
  LIMITES_DATAS, SUGESTOES, dataNoAno, gerarId, hojeBrt, validarData,
} from '../../../src/cms/datas.js';
import { horaBrt } from './agenda.js';

export const CHAVE_DATAS = 'caderno:instagram:datas';
/** Marca de story publicado: uma por data e ano, para nunca repetir. */
export const chaveDataPublicada = (id, ano) => `caderno:instagram:data:${id}:${ano}`;

/** O que está gravado, sem validar: quem salva parte daqui, para não apagar item que deixou de ser válido. */
async function lerGravadas(redis) {
  const bruto = redis ? await redis.get(CHAVE_DATAS) : null;
  if (bruto == null) return SUGESTOES.map((s) => ({ ...s, regra: { ...s.regra } }));
  const salvo = typeof bruto === 'string' ? JSON.parse(bruto) : bruto;
  if (!Array.isArray(salvo?.itens)) throw new Error('Datas comemorativas: conteúdo inválido no Redis.');
  return salvo.itens;
}

/**
 * Lista de datas válidas. Sem Redis ou sem nada salvo, as sugestões. Erro de leitura é lançado: seguir
 * com as sugestões poderia publicar um texto antigo ou, ao salvar, apagar o que a equipe cadastrou.
 */
export async function lerDatas(redis) {
  return (await lerGravadas(redis)).map(validarData).filter((v) => v.ok).map((v) => v.item);
}

const gravar = (redis, itens) => redis.set(CHAVE_DATAS, JSON.stringify({ itens }));

const invalida = (erros) => Object.assign(new Error('Data inválida.'), { erros });
const naoExiste = () => invalida([{ campo: '', mensagem: 'Esta data não existe mais. Recarregue a página.' }]);

/** Atualiza a data de mesmo id ou, sem id, cria uma nova. Lança Error com `.erros` se inválida. */
export async function salvarData(redis, entrada) {
  const itens = await lerGravadas(redis);
  const nova = !entrada?.id;
  const { ok, erros, item } = validarData(nova ? { ...entrada, id: gerarId(entrada?.nome, itens.map((i) => i.id)) } : entrada);
  if (!ok) throw invalida(erros);
  const n = itens.findIndex((i) => i.id === item.id);
  if (n < 0 && !nova) throw naoExiste();
  if (n >= 0) itens[n] = item;
  else if (itens.length >= LIMITES_DATAS.itens) throw invalida([{ campo: '', mensagem: `No máximo ${LIMITES_DATAS.itens} datas.` }]);
  else itens.push(item);
  await gravar(redis, itens);
  return item;
}

/** Liga ou desliga uma data sem tocar no resto: outra pessoa pode ter editado o texto nesse meio-tempo. */
export async function ligarData(redis, id, ativo) {
  const atual = (await lerDatas(redis)).find((i) => i.id === id);
  if (!atual) throw naoExiste();
  return salvarData(redis, { ...atual, ativo });
}

/** Remove uma data. Devolve a data removida, ou null se não existir. */
export async function excluirData(redis, id) {
  const itens = await lerGravadas(redis);
  const item = itens.find((i) => i.id === id);
  if (!item) return null;
  await gravar(redis, itens.filter((i) => i.id !== id));
  return item;
}

/** Datas ligadas que caem hoje e cujo horário já chegou. Quem já saiu é conferido pela marca no Redis. */
export function datasDoMomento(itens, agora = new Date()) {
  const hoje = hojeBrt(agora);
  const hora = horaBrt(agora);
  return itens.filter((i) => i.ativo && hora >= i.hora && dataNoAno(i.regra, Number(hoje.slice(0, 4))) === hoje);
}

/** Datas que precisam sair agora: ligadas, na hora e ainda sem story neste ano. Sem Redis, nenhuma. */
export async function datasPendentes(redis, agora = new Date()) {
  if (!redis) return [];
  const ano = hojeBrt(agora).slice(0, 4);
  const saida = [];
  for (const item of datasDoMomento(await lerDatas(redis), agora)) {
    if (!(await redis.get(chaveDataPublicada(item.id, ano)))) saida.push(item);
  }
  return saida;
}
