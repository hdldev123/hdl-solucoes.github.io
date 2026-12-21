// Página de teste local das imagens 9:16 dos jogos diários, com dados de exemplo (nenhum desafio real).
// ?jogo=<slug>&caso=<n> desenha uma imagem em tamanho real (para captura de tela); sem parâmetros, mostra a galeria.
const seq = { atual: 5, melhor: 12 };

/** @type {Record<string, { carregar: () => Promise<{ gerarImagem: (d: any) => Promise<Blob> }>, casos: any[] }>} */
const JOGOS = {
  panelinhas: {
    carregar: () => import('../../panelinhas/imagem.js'),
    casos: [
      { numero: 15, venceu: true, erros: 1, achados: 4, tentativas: [[1, 1, 1, 1], [2, 2, 3, 2], [2, 2, 2, 2], [3, 3, 3, 3], [4, 4, 4, 4]], sequencia: seq, comunidade: { valor: '41%', rotulo: 'fecharam com 1 erro' } },
      { numero: 15, venceu: false, erros: 4, achados: 2, tentativas: [[1, 1, 1, 1], [3, 4, 3, 3], [2, 2, 2, 2], [3, 4, 4, 3], [4, 3, 3, 4], [3, 3, 4, 4]], sequencia: { atual: 0, melhor: 12 }, comunidade: { valor: '58%', rotulo: 'fecharam a grade' } },
    ],
  },
  emojionario: {
    carregar: () => import('../../emojionario/imagem.js'),
    casos: [
      { numero: 15, codigo: '2', sequencia: seq, comunidade: { valor: '34%', rotulo: 'acertaram de primeira' } },
      { numero: 15, codigo: 'x', sequencia: { atual: 0, melhor: 12 }, comunidade: { valor: '81%', rotulo: 'acertaram hoje' } },
    ],
  },
  'quanto-custava': {
    carregar: () => import('../../quanto-custava/imagem.js'),
    casos: [
      { numero: 15, acertou: true, sinais: ['mais_caro', 'mais_barato', 'mais_caro', 'acertou'], sequencia: seq, comunidade: { valor: '47%', rotulo: 'acertaram hoje' } },
      { numero: 15, acertou: false, sinais: ['mais_caro', 'mais_caro', 'mais_barato', 'mais_caro', 'mais_barato', 'mais_caro'], sequencia: { atual: 0, melhor: 12 }, comunidade: { valor: '47%', rotulo: 'acertaram hoje' } },
    ],
  },
  'rumo-certo': {
    carregar: () => import('../../rumo-certo/imagem.js'),
    casos: [
      {
        numero: 15, acertou: true, sequencia: seq, comunidade: { valor: '52%', rotulo: 'acharam hoje' },
        palpites: [{ setor: 1, distancia: 1843, acertou: false }, { setor: 2, distancia: 612, acertou: false }, { setor: 3, distancia: 97, acertou: false }, { setor: 0, distancia: 0, acertou: true }],
      },
      {
        numero: 15, acertou: false, sequencia: { atual: 0, melhor: 12 }, comunidade: { valor: '52%', rotulo: 'acharam hoje' },
        palpites: [{ setor: 5, distancia: 2210, acertou: false }, { setor: 4, distancia: 1320, acertou: false }, { setor: 6, distancia: 540, acertou: false }, { setor: 7, distancia: 312, acertou: false }, { setor: 0, distancia: 188, acertou: false }, { setor: 1, distancia: 64, acertou: false }],
      },
    ],
  },
  coroas: {
    carregar: () => import('../../coroas/imagem.js'),
    casos: [
      { numero: 15, n: 9, ms: 134000, sequencia: seq, comunidade: { valor: '72%', rotulo: 'foram mais lentos' } },
      { numero: 16, n: 7, ms: 48000, sequencia: { atual: 1, melhor: 12 }, comunidade: null },
    ],
  },
  'tarja-preta': {
    carregar: () => import('../../tarja-preta/imagem.js'),
    casos: [
      { numero: 15, palpites: 23, dicas: 2, venceu: true, porcento: 41, sequencia: seq, comunidade: { valor: '63%', rotulo: 'revelaram hoje' } },
      { numero: 15, palpites: 58, dicas: 5, venceu: false, porcento: 72, sequencia: { atual: 0, melhor: 12 }, comunidade: { valor: '63%', rotulo: 'revelaram hoje' } },
      { numero: 15, palpites: 287, dicas: 1, venceu: true, porcento: 88, sequencia: seq, comunidade: { valor: '9%', rotulo: 'usaram mais palpites' } },
    ],
  },
  colmeia: {
    carregar: () => import('../../colmeia/imagem.js'),
    casos: [
      { numero: 8, nivelIndice: 8, nivelNome: 'Genial', percentual: 74, achadas: 31, pangramas: 1, sequencia: seq, comunidade: { valor: '12%', rotulo: 'chegaram ao Genial' } },
      { numero: 8, nivelIndice: 3, nivelNome: 'Bom', percentual: 11, achadas: 6, pangramas: 0, sequencia: { atual: 0, melhor: 3 }, comunidade: null },
    ],
  },
  termometro: {
    carregar: () => import('../../termometro/imagem.js'),
    casos: [
      { numero: 8, palpites: 37, dicas: 1, venceu: true, contagem: { fervendo: 2, 'muito-quente': 4, quente: 6, morno: 9, frio: 11, gelado: 4 }, sequencia: seq, comunidade: { valor: '68%', rotulo: 'acertaram hoje' } },
      { numero: 8, palpites: 52, dicas: 3, venceu: false, contagem: { fervendo: 0, 'muito-quente': 3, quente: 8, morno: 14, frio: 19, gelado: 8 }, sequencia: { atual: 0, melhor: 3 }, comunidade: { valor: '68%', rotulo: 'acertaram hoje' } },
      { numero: 8, palpites: 1000, dicas: 3, venceu: false, contagem: { fervendo: 4, 'muito-quente': 22, quente: 81, morno: 190, frio: 402, gelado: 301 }, sequencia: { atual: 0, melhor: 3 }, comunidade: null },
    ],
  },
};

async function desenhar(slug, caso) {
  const jogo = JOGOS[slug];
  const { gerarImagem } = await jogo.carregar();
  const blob = await gerarImagem(jogo.casos[caso]);
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  await img.decode();
  return img;
}

const p = new URLSearchParams(location.search);
if (p.get('jogo')) {
  const img = await desenhar(p.get('jogo'), Number(p.get('caso') ?? 0));
  document.body.append(img);
  document.title = 'pronto';
} else {
  document.body.className = 'galeria';
  for (const slug of Object.keys(JOGOS)) {
    for (let i = 0; i < JOGOS[slug].casos.length; i++) {
      const fig = document.createElement('figure');
      fig.append(await desenhar(slug, i));
      const cap = document.createElement('figcaption');
      cap.textContent = `${slug} · caso ${i}`;
      fig.append(cap);
      document.body.append(fig);
    }
  }
  document.title = 'pronto';
}
