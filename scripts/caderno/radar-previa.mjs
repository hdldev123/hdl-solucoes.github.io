#!/usr/bin/env node
// Prévia do radar e dos kits de Reel para aprovação. Nunca grava no Redis nem envia e-mail.
// Uso: node scripts/caderno/radar-previa.mjs --saida=<diretório>
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { agrupar, dentroDaJanela, ehOferta } from './agrupar.mjs';
import { coletarFontes } from './coletar.mjs';
import { lerIndex } from './publicar.mjs';
import { montarRadar } from '../../api/_lib/caderno/radar.js';
import { montarEmailAviso, extrairTextosDoAssunto } from './radar-aviso.mjs';
import { urlSite } from '../../api/_lib/brevo.js';

const RAIZ_CADERNO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/caderno');
const JANELA_HORAS = 30;
const QTD_KITS = 2;

export function lerArgs(argv) {
  const args = { saida: 'radar-previa' };
  for (const a of argv) if (a.startsWith('--saida=')) args.saida = a.slice(8) || args.saida;
  return args;
}

/** Os 2 primeiros assuntos quentes (ou os 2 de maior placar, se nenhum for quente). */
export function escolherAssuntos(radar, qtd = QTD_KITS) {
  const quentes = radar.assuntos.filter((a) => a.nivel === 'quente');
  return (quentes.length ? quentes : radar.assuntos).slice(0, qtd);
}

export async function gerarPrevia({ saida, env = process.env, agora = new Date(), fetchFn = globalThis.fetch, deps = {} } = {}) {
  await mkdir(saida, { recursive: true });
  const itens = await (deps.coletarFontes || coletarFontes)();
  const recentes = dentroDaJanela(itens, JANELA_HORAS, agora.getTime()).filter((it) => !ehOferta(it.titulo));
  const clusters = agrupar(recentes, { agora: agora.getTime() });
  let posts = [];
  try {
    posts = (await lerIndex(RAIZ_CADERNO)).posts;
  } catch { /* sem índice: nenhum assunto fica com slug */ }
  const radar = montarRadar(clusters, posts, agora);
  await writeFile(path.join(saida, 'radar.json'), JSON.stringify(radar, null, 2));

  const escolhidos = escolherAssuntos(radar);
  const kits = [];
  const emails = [];
  let gerarKit = deps.gerarKit;
  for (const assunto of escolhidos) {
    let kit = null;
    let erro = null;
    if (!env.GEMINI_API_KEY) {
      erro = 'GEMINI_API_KEY não definida; kit não gerado.';
    } else {
      try {
        gerarKit ||= (await import('../../api/_lib/caderno/kit.js')).gerarKit;
        const textos = await extrairTextosDoAssunto(assunto, { max: 3, extrair: deps.extrair });
        kit = await gerarKit(assunto, { post: null, textos, env, fetchFn, agora, orcamentoMs: 150_000 });
      } catch (e) {
        erro = e?.mensagem || e?.message || String(e);
      }
    }
    kits.push(kit ? { assunto, kit } : { assunto, erro });
    emails.push(montarEmailAviso(assunto, kit, { site: urlSite(env), agora }));
  }
  await writeFile(path.join(saida, 'kits.json'), JSON.stringify(kits, null, 2));
  for (const [i, e] of emails.entries()) await writeFile(path.join(saida, `email-${i + 1}.html`), e.html);
  return { radar, kits };
}

async function main() {
  const { saida } = lerArgs(process.argv.slice(2));
  const { radar, kits } = await gerarPrevia({ saida });
  const niveis = radar.assuntos.map((a) => a.nivel).join(', ');
  console.log(`Prévia gravada em ${saida}: ${radar.assuntos.length} assunto(s) [${niveis}], ${kits.filter((k) => k.kit).length}/${kits.length} kit(s) gerado(s).`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (c) => process.exit(c),
    (e) => {
      console.error('Falha inesperada:', e);
      process.exit(1);
    },
  );
}
