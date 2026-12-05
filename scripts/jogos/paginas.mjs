// Páginas estáticas das rotas dos jogos no build (roda depois do `vite build`).
// O catálogo fica em dist/jogos/disco-de-ouro/, então dist/jogos/ é uma pasta. Para /jogos/ (com barra), a Vercel
// procura dist/jogos/index.html e devolve 404 antes de aplicar o rewrite do SPA. Este script grava um index.html
// em cada rota dos jogos, com o título da página; o React assume a partir daí.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROTAS } from '../../src/jogos/disco-de-ouro/contrato.js';
import { TEXTOS } from '../../src/jogos/disco-de-ouro/textos.js';
import { ROTAS as ROTAS_PA } from '../../src/jogos/primeiro-acorde/contrato.js';
import { TEXTOS as TEXTOS_PA } from '../../src/jogos/primeiro-acorde/textos.js';
import { JOGOS_PRONTOS } from '../../src/jogos/registro.js';

/** Rotas dos jogos e o título de cada uma (os mesmos de src/jogos/Jogos.tsx). */
export const PAGINAS_JOGOS = [
  { rota: ROTAS.hub, titulo: `${TEXTOS.hub.titulo} | HDL Soluções` },
  { rota: ROTAS.jogo, titulo: `${TEXTOS.jogo.nome} | ${TEXTOS.hub.titulo}` },
  { rota: ROTAS.mataMata, titulo: `${TEXTOS.mataMata.titulo} · ${TEXTOS.jogo.nome}` },
  { rota: ROTAS_PA.jogo, titulo: `${TEXTOS_PA.jogo.nome} | ${TEXTOS.hub.titulo}` },
];

/** Páginas dos jogos diários prontos (D-23); as vagas ainda não prontas ficam de fora. */
export const PAGINAS_DIARIAS = JOGOS_PRONTOS.filter((jogo) => jogo.diario).map((jogo) => ({
  rota: jogo.rota,
  titulo: `${jogo.titulo} | ${TEXTOS.hub.titulo}`,
}));

const escapar = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** @param {string} template index.html do build @param {string} titulo */
export function paginaComTitulo(template, titulo) {
  const tag = `<title>${escapar(titulo)}</title>`;
  return /<title>[\s\S]*?<\/title>/i.test(template) ? template.replace(/<title>[\s\S]*?<\/title>/i, tag) : template.replace('</head>', `${tag}</head>`);
}

/** @param {{ distDir: string, log?: (m: string) => void }} opcoes */
export async function gerarPaginasJogos({ distDir, log = console.log }) {
  const dist = path.resolve(distDir);
  const PAGINAS = [...PAGINAS_JOGOS, ...PAGINAS_DIARIAS];
  const template = await fs.readFile(path.join(dist, 'index.html'), 'utf8');
  for (const { rota, titulo } of PAGINAS) {
    const pasta = path.join(dist, ...rota.split('/').filter(Boolean));
    await fs.mkdir(pasta, { recursive: true });
    await fs.writeFile(path.join(pasta, 'index.html'), paginaComTitulo(template, titulo));
  }
  log(`[jogos] ${PAGINAS.length} páginas geradas (${PAGINAS.map((p) => p.rota).join(', ')})`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  gerarPaginasJogos({ distDir: path.join(raiz, 'dist') }).catch((erro) => {
    console.error('[jogos] falha ao gerar as páginas:', erro);
    process.exitCode = 1;
  });
}
