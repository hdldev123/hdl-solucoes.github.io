// Gera as capas dos Destaques do perfil @hdlsolucoes (JPEG 1080x1920) para subir manualmente.
//
//   node scripts/instagram/capas-destaques.mjs --saida=capas-destaques
//
// O Instagram corta a capa em círculo a partir do centro: todo o conteúdo fica num círculo central.
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  CORES, EDITORIAS, ALTURA_STORY, LARGURA, div, logo, renderizarJpeg,
} from '../../api/_lib/instagram-base.js';

export const DESTAQUES = [
  { id: 'ia', nome: 'IA', cor: EDITORIAS.ia.cor },
  { id: 'seguranca', nome: 'Segurança', cor: EDITORIAS.seguranca.cor },
  { id: 'hardware', nome: 'Hardware', cor: EDITORIAS.hardware.cor },
  { id: 'espaco', nome: 'Espaço', cor: EDITORIAS.ciencia.cor },
  { id: 'games', nome: 'Games', cor: EDITORIAS.mobile.cor },
  { id: 'reels', nome: 'Reels', cor: CORES.laranja },
  { id: 'newsletter', nome: 'Newsletter', cor: EDITORIAS.desenvolvimento.cor },
  { id: 'hdl', nome: 'Sobre a HDL', cor: CORES.tinta },
];

const DIAMETRO = 560;
const GLIFO = 380;

// Ícones em viewBox 24x24; `furo` desenha na cor do círculo (recortes do glifo).
const GLIFOS = {
  ia: [{ d: 'M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8Z' }],
  seguranca: [
    { d: 'M12 2L20 5V11C20 16 16.5 20 12 22C7.5 20 4 16 4 11V5Z' },
    { d: 'M8.2 11.8L11 14.6L16 9', furo: true, stroke: true },
  ],
  hardware: [
    { d: 'M6 6H18V18H6Z' },
    { d: 'M9 2H11V6H9ZM13 2H15V6H13ZM9 18H11V22H9ZM13 18H15V22H13ZM2 9H6V11H2ZM2 13H6V15H2ZM18 9H22V11H18ZM18 13H22V15H18Z' },
    { d: 'M9.5 9.5H14.5V14.5H9.5Z', furo: true },
  ],
  espaco: [
    { d: 'M12 2C15.5 5 16.5 9 16 14H8C7.5 9 8.5 5 12 2Z' },
    { d: 'M8 11L4 16V19L8 17ZM16 11L20 16V19L16 17Z' },
    { d: 'M10 15.5H14L12 22Z' },
    { d: 'M12 6.5A2 2 0 1 0 12.01 6.5Z', furo: true },
  ],
  games: [
    { d: 'M7 7H17C20 7 22 9.5 22 13C22 16 21 18 19 18C17.5 18 17 17 16 16H8C7 17 6.5 18 5 18C3 18 2 16 2 13C2 9.5 4 7 7 7Z' },
    { d: 'M6 11.2H7.4V9.8H8.6V11.2H10V12.4H8.6V13.8H7.4V12.4H6Z', furo: true },
    { d: 'M15 10.4A1.1 1.1 0 1 0 15.01 10.4ZM18 12.6A1.1 1.1 0 1 0 18.01 12.6Z', furo: true },
  ],
  reels: [{ d: 'M8 4.5L19.5 12L8 19.5Z' }],
  newsletter: [
    { d: 'M2.5 5H21.5V19H2.5Z' },
    { d: 'M2.5 5.5L12 13L21.5 5.5', furo: true, stroke: true },
  ],
};

function glifo(destaque) {
  const fundoCirculo = destaque.cor;
  const corGlifo = destaque.cor === CORES.laranja ? CORES.tinta : '#FFFFFF';
  const filhos = GLIFOS[destaque.id].map((p) => ({
    type: 'path',
    props: p.stroke
      ? {
        d: p.d, fill: 'none', stroke: fundoCirculo, strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round',
      }
      : { d: p.d, fill: p.furo ? fundoCirculo : corGlifo },
  }));
  return {
    type: 'svg',
    props: {
      width: GLIFO, height: GLIFO, viewBox: '0 0 24 24', children: filhos,
    },
  };
}

function conteudo(destaque) {
  if (destaque.id === 'hdl') {
    const q = 54;
    return logo({
      cor: CORES.creme, destaque: CORES.laranja, q, posicao: { left: (DIAMETRO - (4 * q + 3 * 14)) / 2, top: (DIAMETRO - (4 * q + 3 * 14)) / 2 },
    });
  }
  return glifo(destaque);
}

export async function renderizarCapa(destaque) {
  const circulo = div(
    {
      position: 'relative', width: DIAMETRO, height: DIAMETRO, borderRadius: DIAMETRO / 2, backgroundColor: destaque.cor, alignItems: 'center', justifyContent: 'center',
    },
    conteudo(destaque),
  );
  const raiz = div(
    {
      width: LARGURA, height: ALTURA_STORY, backgroundColor: CORES.creme, alignItems: 'center', justifyContent: 'center',
    },
    circulo,
  );
  return renderizarJpeg(raiz, { largura: LARGURA, altura: ALTURA_STORY });
}

export async function gerarCapas(saida) {
  await mkdir(saida, { recursive: true });
  const gerados = [];
  for (const destaque of DESTAQUES) {
    const destino = path.join(saida, `${destaque.id}.jpg`);
    await writeFile(destino, await renderizarCapa(destaque));
    gerados.push(destino);
  }
  return gerados;
}

async function main() {
  const saida = (process.argv.slice(2).find((a) => a.startsWith('--saida=')) || '--saida=capas-destaques').slice('--saida='.length);
  const gerados = await gerarCapas(saida);
  console.log(`${gerados.length} capas em ${saida}/`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((erro) => {
    console.error(erro.message || erro);
    process.exit(1);
  });
}
