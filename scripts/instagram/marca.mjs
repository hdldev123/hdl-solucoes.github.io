// Gera os slides (JPEG 1080x1350) de um post de marca do Instagram da HDL a partir de um JSON.
//
//   npm run instagram:post -- scripts/instagram/exemplos/cases.json [--saida=instagram-posts]
//
// Categorias: hdl, servicos, cases, numeros, visao, bastidores, produto (cada uma com sua cor; o
// Caderno HDL é gerado automaticamente pelo workflow do Caderno). O formato do JSON está
// documentado em api/_lib/instagram-marca.js e em scripts/instagram/README.md.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { renderizarSlideMarca, validarPostMarca } from '../../api/_lib/instagram-marca.js';
import { baixarFoto, tipoImagem } from '../../api/_lib/instagram-base.js';

/** Carrega a foto de um slide: caminho relativo ao JSON, absoluto, ou URL http(s). */
export async function carregarImagem(ref, dirBase, { fetchFn = fetch } = {}) {
  if (!ref) return null;
  if (/^https?:\/\//i.test(ref)) {
    const buf = await baixarFoto(ref, { fetchFn });
    if (!buf) throw new Error(`Não foi possível baixar a imagem (precisa ser JPEG ou PNG): ${ref}`);
    return buf;
  }
  const buf = await readFile(path.resolve(dirBase, ref));
  if (!tipoImagem(buf)) throw new Error(`A imagem precisa ser JPEG ou PNG: ${ref}`);
  return buf;
}

export async function gerarPost(arquivo, { saida = 'instagram-posts', fetchFn = fetch } = {}) {
  const spec = JSON.parse(await readFile(arquivo, 'utf8'));
  const erros = validarPostMarca(spec);
  if (erros.length) throw new Error(`Post inválido:\n- ${erros.join('\n- ')}`);

  const dirBase = path.dirname(path.resolve(arquivo));
  const fotos = await Promise.all(spec.slides.map((s) => carregarImagem(s.imagem, dirBase, { fetchFn })));
  await mkdir(saida, { recursive: true });
  const nome = path.basename(arquivo, path.extname(arquivo));
  const gerados = [];
  for (let n = 1; n <= spec.slides.length; n += 1) {
    const destino = path.join(saida, `${nome}-${n}.jpg`);
    await writeFile(destino, await renderizarSlideMarca(spec, n, { fotos }));
    gerados.push(destino);
  }
  return gerados;
}

async function main() {
  const args = process.argv.slice(2);
  const arquivos = args.filter((a) => !a.startsWith('--'));
  const saida = (args.find((a) => a.startsWith('--saida=')) || '--saida=instagram-posts').slice('--saida='.length);
  if (!arquivos.length) {
    console.error('Uso: npm run instagram:post -- caminho/post.json [outro.json ...] [--saida=pasta]');
    process.exit(1);
  }
  for (const arquivo of arquivos) {
    const gerados = await gerarPost(arquivo, { saida });
    console.log(`${arquivo}: ${gerados.length} slide(s) em ${saida}/`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((erro) => {
    console.error(erro.message || erro);
    process.exit(1);
  });
}
