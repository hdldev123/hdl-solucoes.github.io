// Resumo do Caderno HDL por e-mail (Brevo), personalizado pelas preferências de cada assinante.
// Roda no GitHub Actions às 07h03 BRT.
// Uso: node scripts/caderno/newsletter.mjs [--dry-run] [--saida=arquivo.html] [--forcar]
import { readFile, readdir, writeFile, appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { montarEmailResumo, montarEmailMensal } from './email-resumo.mjs';
import { notaRelevancia, passaNoFiltro, deAtributos, pausado, diaBRT, simularFiltro, zonaDe } from '../../src/caderno/relevancia.js';
import { acompanharLog, encerrar } from './encerrar.mjs';

const RAIZ_PADRAO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/caderno');
const MAX_POSTS = 5;
const JANELA_MS = 24 * 3600 * 1000;
const HORA_CORTE_UTC = 10; // 07:00 BRT
const TAGS = ['caderno-newsletter'];
const MAX_DIAS_MENSAL = 1; // filtro que rendeu até 1 dia com e-mail no mês anterior recebe o mensal

export function lerArgs(argv) {
  const args = { dryRun: false, forcar: false, saida: '' };
  for (const a of argv) {
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--forcar') args.forcar = true;
    else if (a.startsWith('--saida=')) args.saida = a.slice(8);
  }
  return args;
}

/**
 * Janela fixa do dia: [corte - 24h, corte), com corte = 07:00 BRT (10:00 UTC) do dia BRT de `agora`
 * (ou do dia anterior, se `agora` for antes das 07h). Como o envio roda várias vezes entre 07h e 09h33,
 * a janela NÃO desliza com `agora`: toda execução do mesmo dia vê as mesmas notícias.
 * Notícia publicada depois das 07h fica para o dia seguinte.
 */
export function janelaDoDia(agora) {
  const [a, m, d] = diaBRT(agora).split('-').map(Number);
  let corte = Date.UTC(a, m - 1, d, HORA_CORTE_UTC);
  if (agora.getTime() < corte) corte -= JANELA_MS;
  return { inicio: corte - JANELA_MS, corte };
}

/** Notícias da janela fixa de 24h (ver `janelaDoDia`), sem corte de quantidade (o corte vem depois do filtro). */
export function candidatosDoDia(posts, agora) {
  const { inicio, corte } = janelaDoDia(agora);
  return (posts || []).filter((p) => {
    const t = Date.parse(p.publicadoEm);
    return Number.isFinite(t) && t >= inicio && t < corte;
  });
}

const porNota = (a, b) => notaRelevancia(b) - notaRelevancia(a) || (b.destaque || 0) - (a.destaque || 0);

export function selecionarPosts(posts, agora) {
  return candidatosDoDia(posts, agora).sort((a, b) => (b.destaque || 0) - (a.destaque || 0)).slice(0, MAX_POSTS);
}

/** Mês anterior ao do dia BRT de `agora`: { ano, mes (1-12), prefixo "AAAA-MM" }. */
export function mesAnterior(agora) {
  const [a, m] = diaBRT(agora).split('-').map(Number);
  const ano = m === 1 ? a - 1 : a;
  const mes = m === 1 ? 12 : m - 1;
  return { ano, mes, prefixo: `${ano}-${String(mes).padStart(2, '0')}` };
}

async function lerPostsDoMes(raiz, prefixo) {
  let nomes = [];
  try {
    nomes = await readdir(path.join(raiz, 'posts'));
  } catch {
    return [];
  }
  const posts = [];
  for (const nome of nomes.filter((n) => n.endsWith('.json'))) {
    try {
      const p = JSON.parse(await readFile(path.join(raiz, 'posts', nome), 'utf8'));
      if (p?.publicadoEm && diaBRT(p.publicadoEm).startsWith(prefixo)) posts.push(p);
    } catch { /* arquivo ilegível: ignora */ }
  }
  return posts;
}

/** Conteúdo para um assinante: mensal, diário ou null (nada a enviar). */
export function escolherConteudo({ prefs, diario, mensalPosts, mes }) {
  if (mes && prefs.mensal && mensalPosts?.length) {
    const sim = simularFiltro(mensalPosts, prefs);
    if (sim.diasComEmail <= MAX_DIAS_MENSAL) {
      const destaques = mensalPosts.filter((p) => prefs.assuntos.includes(p.categoria)).sort(porNota).slice(0, MAX_POSTS);
      if (destaques.length) return { tipo: 'mensal', posts: destaques, mes: mes.mes, ano: mes.ano };
    }
  }
  const posts = diario.filter((p) => passaNoFiltro(p, prefs)).sort(porNota).slice(0, MAX_POSTS);
  return posts.length ? { tipo: 'diario', posts } : null;
}

const chaveGrupo = (c, prefs) => (c.tipo === 'mensal'
  ? `m|${c.posts.map((p) => p.slug).join(',')}`
  : `d|${c.posts.map((p) => p.slug).join(',')}|${prefs.nivel > 0 ? zonaDe(prefs.nivel).id : 'tudo'}`);

function montarConteudo(c, { prefs, site, agora, comLinks }) {
  return c.tipo === 'mensal'
    ? montarEmailMensal({ posts: c.posts, site, mes: c.mes, ano: c.ano, comLinks })
    : montarEmailResumo({ posts: c.posts, site, data: agora, prefs, comLinks });
}

/** Troca os placeholders `{{ params.X }}` (usado só para visualizar o HTML do dry-run). */
export function aplicarParams(texto, params) {
  return texto.replace(/\{\{ params\.(\w+) \}\}/g, (m, k) => params[k] ?? m);
}

async function aviso(texto, env) {
  console.log(texto);
  if (env.GITHUB_STEP_SUMMARY) {
    try {
      await appendFile(env.GITHUB_STEP_SUMMARY, `${texto}\n\n`);
    } catch { /* resumo do job é opcional */ }
  }
}

const PERFIS_EXEMPLO = [
  { nome: 'legado/Tudo', atributos: {} },
  { nome: 'Relevante (50)', atributos: { CADERNO_NIVEL: 50 } },
  { nome: 'Muda o jogo (67)', atributos: { CADERNO_NIVEL: 67 } },
];

async function dryRun({ diario, base, agora, saida, env }) {
  const linhas = [];
  let primeiro = null;
  for (const perfil of PERFIS_EXEMPLO) {
    const prefs = deAtributos(perfil.atributos);
    const c = escolherConteudo({ prefs, diario, mensalPosts: [], mes: null });
    if (!c) {
      linhas.push(`${perfil.nome}: 0 notícias (sem e-mail)`);
      continue;
    }
    const email = montarConteudo(c, { prefs, site: base, agora, comLinks: true });
    linhas.push(`${perfil.nome}: ${c.posts.length} notícia(s) | assunto: ${email.assunto}`);
    if (!primeiro) primeiro = { email, c };
  }
  if (primeiro && saida) {
    const exemplo = { LINK_PREFS: `${base}/caderno/?newsletter=preferencias&t=TOKEN-EXEMPLO`, LINK_PAUSAR: `${base}/caderno/?newsletter=preferencias&t=TOKEN-EXEMPLO&acao=pausar`, LINK_CANCELAR: `${base}/caderno/?newsletter=preferencias&t=TOKEN-EXEMPLO&acao=cancelar` };
    for (let i = 0; i < MAX_POSTS; i++) exemplo[`DES_${i}`] = `${base}/caderno/?newsletter=desinteresse&t=TOKEN-EXEMPLO-${i}`;
    await writeFile(saida, aplicarParams(primeiro.email.html, exemplo), 'utf8');
  }
  const { inicio, corte } = janelaDoDia(agora);
  await aviso(`Newsletter (dry-run): ${diario.length} notícia(s) na janela fixa de 24h [${new Date(inicio).toISOString()}, ${new Date(corte).toISOString()}) (07h BRT de ontem até 07h BRT de hoje).\n${linhas.map((l) => `- ${l}`).join('\n')}${saida ? `\nHTML em ${saida}` : ''}`, env);
  return 0;
}

export async function executarResumo({ brevo, agora = new Date(), raiz = RAIZ_PADRAO, args = {}, env = process.env, site, deps = {} } = {}) {
  const { dryRun: seco = false, forcar = false, saida = '' } = args;
  const indice = JSON.parse(await readFile(path.join(raiz, 'index.json'), 'utf8'));
  const diario = candidatosDoDia(indice.posts, agora);
  const hoje = diaBRT(agora);
  const primeiroDoMes = hoje.endsWith('-01');
  if (!diario.length && !primeiroDoMes) {
    await aviso('Newsletter: nenhuma notícia publicada na janela de 24h (07h BRT de ontem até 07h BRT de hoje). Nada a enviar.', env);
    return 0;
  }

  const base = (site || env.SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://hdl-solucoes-mu.vercel.app')).replace(/\/+$/, '');

  if (seco) return dryRun({ diario, base, agora, saida, env });

  if (!brevo || !brevo.configurado) {
    await aviso('AVISO: BREVO_API_KEY não definida. Nada será enviado.', env);
    return 0;
  }

  const comSalt = Boolean(env.CADERNO_SALT);
  if (!comSalt) {
    await aviso('AVISO: CADERNO_SALT não está definido. Os e-mails seguem sem "Isso não me interessou", e os links de preferências levam à página que pede o e-mail do assinante. Crie o secret CADERNO_SALT no GitHub com o MESMO valor da variável da Vercel.', env);
  }

  try {
    const gerarToken = comSalt ? (deps.gerarToken || (await import('../../api/_lib/token.js')).gerarToken) : null;
    await brevo.garantirAtributos();
    const listId = await brevo.obterListaNewsletter();
    const contatos = await brevo.listarContatosDaLista(listId);
    if (!contatos.length) {
      await aviso('AVISO: a lista da newsletter está vazia. Nada a enviar.', env);
      return 0;
    }

    const mes = primeiroDoMes ? mesAnterior(agora) : null;
    const mensalPosts = mes ? await lerPostsDoMes(raiz, mes.prefixo) : [];

    // Decide o conteúdo de cada assinante e agrupa quem recebe exatamente o mesmo e-mail.
    const grupos = new Map();
    const pulados = { pausa: 0, jaEnviado: 0, nada: 0 };
    for (const contato of contatos) {
      const atributos = contato.atributos || {};
      const prefs = deAtributos(atributos);
      if (pausado(prefs, agora)) { pulados.pausa++; continue; }
      if (!forcar && atributos.CADERNO_ULTIMO_ENVIO === hoje) { pulados.jaEnviado++; continue; }
      const c = escolherConteudo({ prefs, diario, mensalPosts, mes });
      if (!c) { pulados.nada++; continue; }
      const chave = chaveGrupo(c, prefs);
      if (!grupos.has(chave)) grupos.set(chave, { c, prefs, emails: [] });
      grupos.get(chave).emails.push(contato.email);
    }

    let enviados = 0;
    let falhasMarcacao = 0;
    let gruposFalhos = 0;
    // Marca CADERNO_ULTIMO_ENVIO a cada bloco aceito pelo Brevo (não só no fim do grupo): se um bloco
    // seguinte falhar, um reenvio no mesmo dia não duplica o e-mail de quem já recebeu.
    const marcarBloco = async (emails) => {
      enviados += emails.length;
      try {
        await brevo.atualizarContatosEmLote(emails.map((e) => ({ email: e, atributos: { CADERNO_ULTIMO_ENVIO: hoje } })));
      } catch (e) {
        falhasMarcacao += emails.length;
        await aviso(`AVISO: não consegui marcar CADERNO_ULTIMO_ENVIO de ${emails.length} assinante(s): ${e?.message || e}. Um reenvio no mesmo dia poderia duplicar o e-mail.`, env);
      }
    };
    for (const grupo of grupos.values()) {
      const { c, prefs } = grupo;
      const email = montarConteudo(c, { prefs, site: base, agora, comLinks: comSalt });
      const versoes = grupo.emails.map((para) => ({ para, params: paramsDe({ para, c, base, agora, env, gerarToken }) }));
      try {
        await brevo.enviarLote({ assunto: email.assunto, html: email.html, texto: email.texto, versoes, tags: TAGS, aoEnviarBloco: marcarBloco });
      } catch (e) {
        // Chave inválida, sem créditos ou limite: vale para todos os grupos, segue para o tratamento geral.
        if ([401, 402, 403, 429].includes(e?.status)) throw e;
        gruposFalhos++;
        console.error(`ERRO: grupo de ${grupo.emails.length} assinante(s) não enviado (${e?.status ?? 'sem status'}): ${e?.message || e}`);
      }
    }

    const tipos = [...grupos.values()].map((g) => g.c.tipo);
    await aviso(
      `Newsletter enviada: ${enviados} e-mail(s) em ${grupos.size} grupo(s) (${tipos.filter((t) => t === 'diario').length} diário, ${tipos.filter((t) => t === 'mensal').length} mensal). `
      + `Pulados: ${pulados.pausa} em pausa, ${pulados.jaEnviado} já receberam hoje, ${pulados.nada} sem notícia no filtro.${falhasMarcacao ? ` Falha ao marcar ${falhasMarcacao}.` : ''}${gruposFalhos ? ` ${gruposFalhos} grupo(s) com falha no envio.` : ''}`,
      env,
    );
    return gruposFalhos ? 1 : 0;
  } catch (e) {
    const status = e?.status;
    if (status === 402 || status === 429) {
      await aviso(`AVISO: Brevo respondeu ${status} (${status === 402 ? 'sem créditos de envio' : 'limite de requisições'}). Resumo não enviado hoje.`, env);
      return 0;
    }
    if (status === 400 || status === 401 || status === 403) {
      console.error(`ERRO: Brevo respondeu ${status}${status === 401 ? ' (BREVO_API_KEY inválida)' : ''}: ${e.message}`);
      return 1;
    }
    console.error('ERRO ao enviar a newsletter:', e?.message || e);
    return 1;
  }
}

/** Params do Brevo (placeholders `{{ params.X }}`) de um assinante. */
function paramsDe({ para, c, base, agora, env, gerarToken }) {
  const raizLink = `${base}/caderno/?newsletter=preferencias`;
  if (!gerarToken) {
    return { LINK_PREFS: raizLink, LINK_PAUSAR: `${raizLink}&acao=pausar`, LINK_CANCELAR: `${raizLink}&acao=cancelar` };
  }
  const t = gerarToken({ email: para, acao: 'preferencias', agora: agora.getTime(), env });
  const params = {
    LINK_PREFS: `${raizLink}&t=${t}`,
    LINK_PAUSAR: `${raizLink}&t=${t}&acao=pausar`,
    LINK_CANCELAR: `${raizLink}&t=${t}&acao=cancelar`,
  };
  c.posts.forEach((p, i) => {
    const td = gerarToken({ email: para, acao: 'desinteresse', agora: agora.getTime(), env, dados: { c: p.categoria, s: p.slug } });
    params[`DES_${i}`] = `${base}/caderno/?newsletter=desinteresse&t=${td}`;
  });
  return params;
}

async function main() {
  const args = lerArgs(process.argv.slice(2));
  let brevo = null;
  if (!args.dryRun) {
    const { criarBrevo } = await import('../../api/_lib/brevo.js');
    brevo = criarBrevo();
  }
  return executarResumo({ brevo, args });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  acompanharLog();
  main().then(
    (codigo) => encerrar('caderno-newsletter', codigo),
    (e) => {
      console.error('Falha inesperada:', e?.message || e);
      return encerrar('caderno-newsletter', 1, e);
    },
  );
}
