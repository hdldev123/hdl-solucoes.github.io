// @ts-check
// Textos e formatação do Rumo Certo (docs/jogos/rumo-certo/PLANO.md, seção 9). Os textos comuns ficam em ../diario/textos.js.
import { SETORES_POR_EXTENSO } from './geo.js';

const NUMERO = new Intl.NumberFormat('pt-BR');
const UM_DECIMAL = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** "1.234 km". @param {number} km */
export const formatarKm = (km) => `${NUMERO.format(km)} km`;

/** "8.123", "345 mil" ou "1,2 milhão" (de 1 milhão para cima: "milhão" e "milhões"). @param {number} n */
export function formatarPopulacao(n) {
  if (n < 10000) return NUMERO.format(n);
  if (n < 1000000) return `${NUMERO.format(Math.round(n / 1000))} mil`;
  const milhoes = Math.round(n / 100000) / 10;
  return `${UM_DECIMAL.format(milhoes)} ${milhoes >= 2 ? 'milhões' : 'milhão'}`;
}

/** Nome do setor por extenso: 0 → "norte". @param {number} setor */
export const direcaoPorExtenso = (setor) => SETORES_POR_EXTENSO[setor] ?? '';

/** "ao norte", "ao sul" e "a nordeste", "a leste", "a oeste"… @param {number} setor */
export function direcaoComPreposicao(setor) {
  const nome = direcaoPorExtenso(setor);
  return nome === 'norte' || nome === 'sul' ? `ao ${nome}` : `a ${nome}`;
}

export const TEXTOS = {
  resumo: 'Descubra a cidade brasileira do dia pela distância e pela direção.',
  comoJogar: [
    'Descubra a cidade do dia: uma capital, uma cidade com 100 mil habitantes ou mais ou um destino turístico conhecido.',
    'Digite o nome de qualquer município do Brasil e escolha na lista.',
    'Cada palpite mostra a distância e a direção até a cidade do dia, se ela fica no mesmo estado e na mesma região, se tem mais ou menos habitantes e se fica no litoral.',
    'Você tem 6 palpites.',
  ],
  creditos:
    'Dados dos municípios: IBGE — API de Localidades (nomes e estados), Localidades do Brasil 2022 (sedes), Censo Demográfico 2022 (população), Estimativas da população (só para quem não tem Censo) e Municípios Defrontantes com o Mar 2024 (litoral). Distâncias em linha reta entre as sedes.',
  dados: 'Dados: IBGE',
  carregandoTabela: 'Carregando a lista de municípios…',
  falhaTabela: 'Não deu para carregar a lista de municípios.',
  tentarDeNovo: 'Tentar de novo',
  respostaForaDaTabela: 'Atualize a página para jogar o desafio de hoje.',
  campo: {
    rotulo: 'Seu palpite',
    exemplo: 'Nome do município',
    botao: 'Chutar',
    lista: 'Municípios sugeridos',
    restantes: (/** @type {number} */ n, /** @type {number} */ total) => `Palpites: ${n} de ${total}`,
    sugestoes: (/** @type {number} */ n) => (n === 1 ? '1 sugestão. Use as setas e Enter.' : `${n} sugestões. Use as setas e Enter.`),
    palpites: 'Seus palpites',
  },
  erros: {
    escolher: 'Escolha um município da lista.',
    repetido: 'Você já tentou esse município.',
    nenhum: 'Nenhum município com esse nome.',
    generico: 'Não deu para registrar o palpite.',
  },
  marcas: {
    estado: 'Estado',
    regiao: 'Região',
    populacao: 'População',
    litoral: 'Litoral',
    igual: 'igual',
    diferente: 'diferente',
    maior: 'maior',
    menor: 'menor',
    maiorExplicacao: 'a cidade do dia tem mais habitantes',
    menorExplicacao: 'a cidade do dia tem menos habitantes',
    sim: 'sim',
    nao: 'não',
  },
  naMosca: 'Na mosca!',
  fim: {
    acertou: (/** @type {number} */ n) => `Acertou em ${n} ${n === 1 ? 'palpite' : 'palpites'}!`,
    errou: 'Não foi dessa vez.',
    eraA: 'A cidade do dia era',
    estimativa: 'estimativa',
    censo: 'Censo 2022',
    litoralSim: 'Fica no litoral',
    litoralNao: 'Não fica no litoral',
  },
  fatia: (/** @type {string} */ codigo) => (codigo === 'x' ? 'Não acertou' : codigo === '1' ? '1 palpite' : `${codigo} palpites`),
};

/**
 * Frase para o leitor de tela depois de cada palpite.
 * @param {{ nome: string, uf: string }} palpite
 * @param {import('./pistas.js').Pistas} p
 */
export function anuncioDoPalpite(palpite, p) {
  const nome = `${palpite.nome} (${palpite.uf})`;
  if (p.acertou) return `${nome}: ${TEXTOS.naMosca}`;
  const lugar = p.mesmoEstado ? 'Mesmo estado.' : p.mesmaRegiao ? 'Outro estado, mesma região.' : 'Outra região.';
  const quantos = p.populacao === 'mais' ? 'tem mais habitantes' : p.populacao === 'menos' ? 'tem menos habitantes' : 'tem a mesma população';
  const alvoNoLitoral = p.mesmoLitoral ? p.litoral : !p.litoral;
  const doDia = alvoNoLitoral ? 'fica no litoral' : 'não fica no litoral';
  return `${nome}: ${formatarKm(p.distancia)} ${direcaoComPreposicao(p.setor)}. ${lugar} A cidade do dia ${quantos} e ${doDia}.`;
}
