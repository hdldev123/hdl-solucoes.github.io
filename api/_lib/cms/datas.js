// Tela "Datas comemorativas" do CMS: lista com a situação de cada data, criação, edição, exclusão e
// prévia da arte. As regras ficam em src/cms/datas.js e a gravação em ../caderno/datas.js.
import { hojeBrt, proximaOcorrencia, validarData } from '../../../src/cms/datas.js';
import {
  chaveDataPublicada, excluirData, lerDatas, ligarData, salvarData,
} from '../caderno/datas.js';
import { horaBrt, lerConfig } from '../caderno/agenda.js';
import { ErroHttp } from '../http.js';
import { lerChaves } from './agendamentos.js';
import { lerJson, registrar } from './registro.js';

const MSG_INVALIDA = 'A data tem campos inválidos.';

/**
 * Data com o próximo story e o deste ano. Sai um por ano: publicado este ano, o próximo é só no
 * seguinte. A última rodada do dia é a das 23h: depois dela, a conta começa amanhã.
 */
function situar(item, marca, agora) {
  const base = hojeBrt(horaBrt(agora) === 23 ? new Date(agora).getTime() + 3600000 : agora);
  const ano = Number(hojeBrt(agora).slice(0, 4));
  return {
    ...item,
    proxima: proximaOcorrencia(item.regra, marca ? `${ano + 1}-01-01` : base),
    publicadoEm: lerJson(marca)?.publicadoEm || null,
  };
}

export async function procDatasGet({ redis, agora }) {
  const hoje = hojeBrt(agora);
  const [itens, config] = await Promise.all([lerDatas(redis), lerConfig(redis)]);
  const marcas = itens.length ? await lerChaves(redis, itens.map((i) => chaveDataPublicada(i.id, hoje.slice(0, 4)))) : [];
  const datas = itens.map((item, n) => situar(item, marcas[n], agora));
  return { status: 200, corpo: { hoje, instagramAtivo: config.instagram.ativo, datas } };
}

export async function procDatasPost({ redis, corpo, usuario, ipHash, agora }) {
  const log = (acao, item) => registrar(redis, {
    quem: usuario.email, acao, detalhe: `${item.nome} (${item.ativo ? 'ligada' : 'desligada'}): ${item.titulo}`, ipHash,
  }, agora);
  if (corpo.acao === 'excluir') {
    const item = await excluirData(redis, corpo.id);
    if (!item) throw new ErroHttp(404, 'Esta data não existe mais. Recarregue a página.');
    await log('data-excluir', item);
    return { status: 200, corpo: { ok: true } };
  }
  if (!['salvar', 'ligar'].includes(corpo.acao)) throw new ErroHttp(400, 'Ação inválida.');
  try {
    const item = corpo.acao === 'ligar' ? await ligarData(redis, corpo.id, corpo.ativo) : await salvarData(redis, corpo.item);
    await log(corpo.acao === 'ligar' || corpo.item.id ? 'data-salvar' : 'data-criar', item);
    const marca = await redis.get(chaveDataPublicada(item.id, hojeBrt(agora).slice(0, 4)));
    return { status: 200, corpo: { item: situar(item, marca, agora) } };
  } catch (e) {
    if (Array.isArray(e?.erros)) return { status: 422, corpo: { erro: MSG_INVALIDA, erros: e.erros } };
    throw e;
  }
}

/** Arte de uma data ainda não salva, como data URI. */
export async function procDatasPrevia({ corpo }) {
  const { ok, erros, item } = validarData({ ...corpo.item, id: 'previa' });
  if (!ok) return { status: 422, corpo: { erro: MSG_INVALIDA, erros } };
  // O renderizador é pesado: só carrega quando alguém pede uma prévia.
  const { renderizarStoryData } = await import('../instagram-datas.js');
  const arte = await renderizarStoryData(item);
  return { status: 200, corpo: { imagem: `data:image/jpeg;base64,${arte.toString('base64')}` } };
}
