import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { selecionarPosts, executarResumo, lerArgs, mesAnterior } from './newsletter.mjs';
import { montarEmailResumo, montarEmailMensal, esc } from './email-resumo.mjs';

const AGORA = new Date('2026-11-25T10:03:00.000Z');
const SITE = 'https://exemplo.test';

function post(i, extra = {}) {
  return {
    slug: `noticia-${i}-20261125`,
    titulo: `Notícia ${i}`,
    subtitulo: `Sub ${i}`,
    resumo: `Resumo da notícia ${i}.`,
    categoria: 'ia',
    publicadoEm: new Date(AGORA.getTime() - i * 3600 * 1000).toISOString(),
    tempoLeitura: 4,
    destaque: 10 + i,
    relevancia: 50,
    fontes: [{ nome: 'A', url: 'https://a.test' }, { nome: 'B', url: 'https://b.test' }],
    ...extra,
  };
}

async function raizCom(posts, historico = []) {
  const dir = await mkdtemp(path.join(tmpdir(), 'newsletter-'));
  await writeFile(path.join(dir, 'index.json'), JSON.stringify({ versao: 1, posts }));
  if (historico.length) {
    await mkdir(path.join(dir, 'posts'));
    for (const p of historico) await writeFile(path.join(dir, 'posts', `${p.slug}.json`), JSON.stringify(p));
  }
  return dir;
}

function brevoFalso({ contatos = [], erro = null, configurado = true, blocoMax = 1000 } = {}) {
  const chamadas = [];
  const reg = (nome, ret) => async (...a) => {
    chamadas.push([nome, ...a]);
    if (erro && nome === erro.em && (!erro.se || erro.se(...a))) throw erro.erro;
    return ret(...a);
  };
  return {
    configurado,
    chamadas,
    garantirAtributos: reg('garantirAtributos', () => undefined),
    obterListaNewsletter: reg('obterListaNewsletter', () => 7),
    listarContatosDaLista: reg('listarContatosDaLista', () => contatos),
    // Como o real: chama aoEnviarBloco por bloco de até 1000 (blocoMax permite testar blocos pequenos).
    enviarLote: reg('enviarLote', async (a) => {
      const emails = a.versoes.map((v) => v.para);
      for (let i = 0; i < emails.length; i += blocoMax) await a.aoEnviarBloco?.(emails.slice(i, i + blocoMax));
    }),
    atualizarContatosEmLote: reg('atualizarContatosEmLote', () => undefined),
    lotes: () => chamadas.filter((c) => c[0] === 'enviarLote').map((c) => c[1]),
  };
}

const erroStatus = (status) => Object.assign(new Error(`falha ${status}`), { status });
const silenciar = () => {
  const { log, error } = console;
  console.log = () => {};
  console.error = () => {};
  return () => { console.log = log; console.error = error; };
};
const gerarToken = ({ email, acao, dados }) => `tk(${email}|${acao}|${dados?.c || ''}${dados?.s ? `|${dados.s}` : ''})`;
const envSalt = { CADERNO_SALT: 'x' };
const contato = (email, atributos = {}) => ({ email, atributos });

async function rodar(brevo, raiz, extra = {}) {
  const fim = silenciar();
  try {
    return await executarResumo({ brevo, agora: AGORA, raiz, env: envSalt, site: SITE, deps: { gerarToken }, ...extra });
  } finally {
    fim();
  }
}

test('seleciona só as últimas 24h, máx 5, por destaque desc', () => {
  const posts = [1, 2, 3, 4, 5, 6, 7].map((i) => post(i));
  posts.push(post(8, { publicadoEm: new Date(AGORA.getTime() - 25 * 3600 * 1000).toISOString(), destaque: 999 }));
  const sel = selecionarPosts(posts, AGORA);
  assert.equal(sel.length, 5);
  assert.deepEqual(sel.map((p) => p.destaque), [17, 16, 15, 14, 13]);
});

test('nenhum post nas últimas 24h: não chama o Brevo e sai 0', async () => {
  const raiz = await raizCom([post(1, { publicadoEm: '2026-11-20T00:00:00Z' })]);
  const brevo = brevoFalso({ contatos: [contato('a@x.com')] });
  assert.equal(await rodar(brevo, raiz), 0);
  assert.equal(brevo.chamadas.length, 0);
});

test('legado (sem CADERNO_NIVEL) recebe tudo, ordenado por nota, máx 5', async () => {
  const posts = [1, 2, 3, 4, 5, 6].map((i) => post(i, { relevancia: i * 10 }));
  const raiz = await raizCom(posts);
  const brevo = brevoFalso({ contatos: [contato('velho@x.com')] });
  assert.equal(await rodar(brevo, raiz), 0);
  const [lote] = brevo.lotes();
  assert.ok(lote.html.includes('Notícia 6'));
  assert.ok(!lote.html.includes('Notícia 1</a>'));
  assert.ok(lote.html.includes('nível Tudo'));
  assert.equal(brevo.chamadas[0][0], 'garantirAtributos');
});

test('filtra por nível e por assunto', async () => {
  const raiz = await raizCom([
    post(1, { relevancia: 80, categoria: 'ia' }),
    post(2, { relevancia: 40, categoria: 'ia' }),
    post(3, { relevancia: 90, categoria: 'hardware' }),
  ]);
  const brevo = brevoFalso({
    contatos: [
      contato('a@x.com', { CADERNO_NIVEL: 50, CADERNO_ASSUNTOS: 'ia' }),
      contato('b@x.com', { CADERNO_NIVEL: 67, CADERNO_ASSUNTOS: 'ia,hardware' }),
      contato('c@x.com', { CADERNO_NIVEL: 95, CADERNO_ASSUNTOS: 'ia' }),
    ],
  });
  await rodar(brevo, raiz);
  const lotes = brevo.lotes();
  assert.equal(lotes.length, 2, 'c@ não recebe nada');
  const doA = lotes.find((l) => l.versoes[0].para === 'a@x.com');
  assert.ok(doA.html.includes('Notícia 1') && !doA.html.includes('Notícia 2<') && !doA.html.includes('Notícia 3'));
  const doB = lotes.find((l) => l.versoes[0].para === 'b@x.com');
  assert.ok(doB.html.includes('Notícia 1') && doB.html.includes('Notícia 3'));
  assert.ok(doB.html.includes('2 notícias passaram do seu nível Muda o jogo hoje.'));
  assert.ok(!lotes.some((l) => l.versoes.some((v) => v.para === 'c@x.com')));
});

test('pausa: assinante pausado não recebe; pausa vencida recebe', async () => {
  const raiz = await raizCom([post(1)]);
  const brevo = brevoFalso({
    contatos: [
      contato('p@x.com', { CADERNO_NIVEL: 0, CADERNO_PAUSA_ATE: '2026-11-25' }),
      contato('v@x.com', { CADERNO_NIVEL: 0, CADERNO_PAUSA_ATE: '2026-11-24' }),
    ],
  });
  await rodar(brevo, raiz);
  const para = brevo.lotes().flatMap((l) => l.versoes.map((v) => v.para));
  assert.deepEqual(para, ['v@x.com']);
});

test('máx 1 por dia: CADERNO_ULTIMO_ENVIO de hoje pula; --forcar ignora; marca o envio', async () => {
  const raiz = await raizCom([post(1)]);
  const contatos = [contato('a@x.com', { CADERNO_ULTIMO_ENVIO: '2026-11-25' }), contato('b@x.com', { CADERNO_ULTIMO_ENVIO: '2026-11-24' })];
  const a = brevoFalso({ contatos });
  await rodar(a, raiz);
  assert.deepEqual(a.lotes().flatMap((l) => l.versoes.map((v) => v.para)), ['b@x.com']);
  const marca = a.chamadas.find((c) => c[0] === 'atualizarContatosEmLote')[1];
  assert.deepEqual(marca, [{ email: 'b@x.com', atributos: { CADERNO_ULTIMO_ENVIO: '2026-11-25' } }]);

  const b = brevoFalso({ contatos });
  await rodar(b, raiz, { args: { forcar: true } });
  assert.deepEqual(b.lotes().flatMap((l) => l.versoes.map((v) => v.para)).sort(), ['a@x.com', 'b@x.com']);
});

test('agrupa assinantes com o mesmo conteúdo em um único enviarLote', async () => {
  const raiz = await raizCom([post(1, { relevancia: 80 }), post(2, { relevancia: 70 })]);
  const brevo = brevoFalso({ contatos: [contato('a@x.com', { CADERNO_NIVEL: 50 }), contato('b@x.com', { CADERNO_NIVEL: 60 })] });
  await rodar(brevo, raiz);
  const lotes = brevo.lotes();
  assert.equal(lotes.length, 1);
  assert.equal(lotes[0].versoes.length, 2);
  assert.equal(brevo.chamadas.filter((c) => c[0] === 'atualizarContatosEmLote').length, 1);
  assert.equal(lotes[0].assunto, 'Caderno HDL: Notícia 1 e mais 1 notícia');
});

test('params com links e tokens por assinante (com SALT)', async () => {
  const raiz = await raizCom([post(1, { categoria: 'ia', relevancia: 80 }), post(2, { categoria: 'seguranca', relevancia: 70 })]);
  const brevo = brevoFalso({ contatos: [contato('a@x.com', { CADERNO_NIVEL: 50 })] });
  await rodar(brevo, raiz);
  const [v] = brevo.lotes()[0].versoes;
  assert.equal(v.para, 'a@x.com');
  assert.equal(v.params.LINK_PREFS, `${SITE}/caderno/?newsletter=preferencias&t=tk(a@x.com|preferencias|)`);
  assert.equal(v.params.LINK_PAUSAR, `${v.params.LINK_PREFS}&acao=pausar`);
  assert.equal(v.params.LINK_CANCELAR, `${v.params.LINK_PREFS}&acao=cancelar`);
  assert.equal(v.params.DES_0, `${SITE}/caderno/?newsletter=desinteresse&t=tk(a@x.com|desinteresse|ia|noticia-1-20261125)`);
  assert.equal(v.params.DES_1, `${SITE}/caderno/?newsletter=desinteresse&t=tk(a@x.com|desinteresse|seguranca|noticia-2-20261125)`);
  assert.equal(v.params.DES_2, undefined);
  const lote = brevo.lotes()[0];
  assert.ok(lote.html.includes('{{ params.DES_0 }}') && lote.html.includes('Isso não me interessou'));
  assert.ok(lote.texto.includes('{{ params.LINK_PAUSAR }}'));
});

test('sem CADERNO_SALT: links genéricos, sem DES_ e sem "Isso não me interessou"', async () => {
  const raiz = await raizCom([post(1)]);
  const brevo = brevoFalso({ contatos: [contato('a@x.com', { CADERNO_NIVEL: 50 })] });
  await rodar(brevo, raiz, { env: {} });
  const lote = brevo.lotes()[0];
  const { params } = lote.versoes[0];
  assert.equal(params.LINK_PREFS, `${SITE}/caderno/?newsletter=preferencias`);
  assert.ok(!Object.keys(params).some((k) => k.startsWith('DES_')));
  assert.ok(!lote.html.includes('Isso não me interessou'));
  assert.ok(!lote.html.includes('params.DES_'));
});

test('mensal no dia 1: filtro restrito recebe os destaques do mês anterior', async () => {
  const dia1 = new Date('2026-12-01T10:03:00.000Z');
  const nov = (i, extra = {}) => ({ ...post(i), slug: `nov-${i}`, titulo: `Nov ${i}`, publicadoEm: `2026-11-${String(10 + i).padStart(2, '0')}T15:00:00Z`, ...extra });
  const historico = [
    nov(1, { relevancia: 95 }),
    nov(2, { relevancia: 40 }),
    nov(3, { relevancia: 20 }),
    nov(4, { relevancia: 70, categoria: 'hardware' }),
    { ...post(9), slug: 'dez-9', titulo: 'Dez 9', publicadoEm: '2026-12-01T05:00:00Z' },
  ];
  const raiz = await raizCom([{ ...post(1), slug: 'hoje', titulo: 'Hoje', publicadoEm: '2026-12-01T08:00:00Z', relevancia: 10 }], historico);
  const brevo = brevoFalso({
    contatos: [
      contato('restrito@x.com', { CADERNO_NIVEL: 90, CADERNO_ASSUNTOS: 'ia' }), // só 1 dia com e-mail em novembro
      contato('largo@x.com', { CADERNO_NIVEL: 0 }), // vários dias com e-mail: continua no diário
      contato('semmensal@x.com', { CADERNO_NIVEL: 90, CADERNO_ASSUNTOS: 'ia', CADERNO_MENSAL: 'nao' }),
    ],
  });
  await rodar(brevo, raiz, { agora: dia1 });
  const lotes = brevo.lotes();
  const mensal = lotes.find((l) => l.versoes[0].para === 'restrito@x.com');
  assert.equal(mensal.assunto, 'Caderno HDL: os destaques de novembro');
  assert.ok(mensal.html.includes('Nov 1') && mensal.html.includes('Nov 3'), 'ignora o nível, só assuntos');
  assert.ok(!mensal.html.includes('Nov 4') && !mensal.html.includes('Dez 9'));
  assert.ok(mensal.html.includes('Seu filtro está bem restrito'));
  const largo = lotes.find((l) => l.versoes[0].para === 'largo@x.com');
  assert.ok(largo.html.includes('Hoje') && !largo.html.includes('Nov 1'));
  assert.ok(!lotes.some((l) => l.versoes.some((v) => v.para === 'semmensal@x.com')), 'sem notícia no diário e mensal desligado');
});

test('mesAnterior em janeiro volta para dezembro do ano anterior', () => {
  assert.deepEqual(mesAnterior(new Date('2027-01-01T12:00:00Z')), { ano: 2026, mes: 12, prefixo: '2026-12' });
});

test('HTML escapa conteúdo da notícia, mas preserva os placeholders {{ params.X }}', () => {
  const ruim = post(1, { titulo: '<script>alert(1)</script> & "x"', resumo: '<img src=x onerror=1> & mais' });
  const { html } = montarEmailResumo({ posts: [ruim], site: SITE, data: AGORA, prefs: { nivel: 50 }, comLinks: true });
  assert.ok(!html.includes('<script>alert'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;'));
  for (const p of ['LINK_PREFS', 'LINK_PAUSAR', 'LINK_CANCELAR', 'DES_0']) assert.ok(html.includes(`href="{{ params.${p} }}"`), p);
  assert.equal(esc("a'b"), 'a&#39;b');
});

test('e-mail diário: chips de zona, caixa "por que", rodapé e links com slug + UTMs', () => {
  const posts = [post(1, { relevancia: 80 }), post(2, { relevancia: 40 })];
  const { html, texto, assunto } = montarEmailResumo({ posts, site: `${SITE}/`, data: AGORA, prefs: { nivel: 50 }, comLinks: true });
  assert.equal(assunto, 'Caderno HDL: Notícia 1 e mais 1 notícia');
  assert.ok(html.includes('Muda o jogo') && html.includes('>Relevante<'));
  assert.ok(html.includes('2 notícias passaram do seu nível Relevante hoje.'));
  assert.ok(html.includes('Pausar por 2 semanas') && html.includes('Mudar meu nível') && html.includes('Escolher assuntos'));
  assert.ok(html.includes('No máximo um e-mail por dia, só com o que passa do seu filtro.'));
  const utm = 'utm_source=newsletter&amp;utm_medium=email&amp;utm_campaign=resumo-diario';
  assert.ok(html.includes(`${SITE}/caderno/noticia-1-20261125/?${utm}`));
  assert.ok(html.includes('quarta-feira, 25 de novembro de 2026'));
  assert.ok(!/<script/i.test(html));
  assert.ok(texto.includes('{{ params.DES_1 }}') && texto.includes('{{ params.LINK_CANCELAR }}'));
  const insta = 'https://www.instagram.com/hdlsolucoes/?utm_source=newsletter&utm_medium=email&utm_campaign=caderno';
  assert.ok(html.includes('Siga o Caderno no Instagram') && html.includes(`href="${insta.replace(/&/g, '&amp;')}"`) && html.includes('>@hdlsolucoes<'));
  assert.ok(texto.includes(`Siga o Caderno no Instagram: @hdlsolucoes ${insta}`));

  const tudo = montarEmailResumo({ posts, site: SITE, data: AGORA, prefs: { nivel: 0 } });
  assert.ok(tudo.html.includes('nível Tudo') && tudo.html.includes('Suba o seu nível'));
  assert.ok(!tudo.html.includes('Muda o jogo') && !tudo.html.includes('Isso não me interessou'));
});

test('e-mail mensal: assunto, caixa e texto', () => {
  const e = montarEmailMensal({ posts: [post(1, { relevancia: 80 })], site: SITE, mes: 11, ano: 2026 });
  assert.equal(e.assunto, 'Caderno HDL: os destaques de novembro');
  assert.ok(e.html.includes('Você pode <a href="{{ params.LINK_PREFS }}"'));
  assert.ok(e.texto.includes('destaques de novembro de 2026'));
});

test('402 e 429 saem 0 com aviso; 400/401/403 saem 1', async () => {
  const raiz = await raizCom([post(1)]);
  for (const [status, esperado] of [[402, 0], [429, 0], [400, 1], [401, 1], [403, 1]]) {
    const brevo = brevoFalso({ contatos: [contato('a@x.com')], erro: { em: 'enviarLote', erro: erroStatus(status) } });
    assert.equal(await rodar(brevo, raiz), esperado, `status ${status}`);
  }
});

test('falha ao marcar CADERNO_ULTIMO_ENVIO só avisa (exit 0)', async () => {
  const raiz = await raizCom([post(1)]);
  const brevo = brevoFalso({ contatos: [contato('a@x.com')], erro: { em: 'atualizarContatosEmLote', erro: erroStatus(500) } });
  assert.equal(await rodar(brevo, raiz), 0);
  assert.equal(brevo.lotes().length, 1);
});

test('lista vazia: avisa e sai 0; sem chave do Brevo: exit 0 sem chamar nada', async () => {
  const raiz = await raizCom([post(1)]);
  const vazia = brevoFalso({ contatos: [] });
  assert.equal(await rodar(vazia, raiz), 0);
  assert.equal(vazia.lotes().length, 0);
  const sem = brevoFalso({ configurado: false });
  assert.equal(await rodar(sem, raiz), 0);
  assert.equal(sem.chamadas.length, 0);
});

test('dry-run não chama o Brevo e grava o HTML do primeiro perfil em --saida', async () => {
  const raiz = await raizCom([post(1, { relevancia: 80 })]);
  const saida = path.join(raiz, 'saida.html');
  const brevo = brevoFalso();
  assert.equal(await rodar(brevo, raiz, { args: lerArgs(['--dry-run', `--saida=${saida}`]) }), 0);
  assert.equal(brevo.chamadas.length, 0);
  const html = await readFile(saida, 'utf8');
  assert.ok(html.includes('Caderno') && html.includes('TOKEN-EXEMPLO') && !html.includes('{{ params.'));
});

// ---------- regressões da revisão ----------
test('janela fixa: 07h BRT de ontem até 07h BRT de hoje, igual em todas as execuções do dia', () => {
  const antes = post(1, { slug: 'antes-corte', publicadoEm: '2026-11-25T09:59:00Z' });
  const depois = post(2, { slug: 'depois-corte', publicadoEm: '2026-11-25T10:00:00Z' });
  const ontem = post(3, { slug: 'ontem', publicadoEm: '2026-11-24T10:00:00Z' });
  const velha = post(4, { slug: 'velha', publicadoEm: '2026-11-24T09:59:00Z' });
  const posts = [antes, depois, ontem, velha];
  const slugs = (agora) => selecionarPosts(posts, agora).map((p) => p.slug).sort();
  // 07h03, 08h30 e 09h33 BRT do mesmo dia veem exatamente as mesmas notícias
  for (const h of ['10:03', '11:30', '12:33']) assert.deepEqual(slugs(new Date(`2026-11-25T${h}:00Z`)), ['antes-corte', 'ontem'], h);
  // a notícia das 07h00 sai só no dia seguinte
  assert.deepEqual(slugs(new Date('2026-11-26T10:03:00Z')), ['depois-corte']);
  // antes das 07h BRT usa o corte do dia anterior
  assert.deepEqual(slugs(new Date('2026-11-25T09:00:00Z')), ['velha']);
});

test('um grupo com 400 não impede os outros; sai 1 no fim', async () => {
  const raiz = await raizCom([post(1, { relevancia: 80, categoria: 'ia' }), post(2, { relevancia: 80, categoria: 'hardware' })]);
  const brevo = brevoFalso({
    contatos: [contato('a@x.com', { CADERNO_NIVEL: 50, CADERNO_ASSUNTOS: 'ia' }), contato('b@x.com', { CADERNO_NIVEL: 50, CADERNO_ASSUNTOS: 'hardware' })],
    erro: { em: 'enviarLote', erro: erroStatus(400), se: (a) => a.versoes[0].para === 'a@x.com' },
  });
  assert.equal(await rodar(brevo, raiz), 1);
  assert.equal(brevo.lotes().length, 2, 'tentou os dois grupos');
  const marcados = brevo.chamadas.filter((c) => c[0] === 'atualizarContatosEmLote').flatMap((c) => c[1].map((m) => m.email));
  assert.deepEqual(marcados, ['b@x.com'], 'só quem recebeu é marcado');
});

test('401 aborta de imediato, sem tentar os outros grupos', async () => {
  const raiz = await raizCom([post(1, { relevancia: 80, categoria: 'ia' }), post(2, { relevancia: 80, categoria: 'hardware' })]);
  const brevo = brevoFalso({
    contatos: [contato('a@x.com', { CADERNO_NIVEL: 50, CADERNO_ASSUNTOS: 'ia' }), contato('b@x.com', { CADERNO_NIVEL: 50, CADERNO_ASSUNTOS: 'hardware' })],
    erro: { em: 'enviarLote', erro: erroStatus(401) },
  });
  assert.equal(await rodar(brevo, raiz), 1);
  assert.equal(brevo.lotes().length, 1);
});

test('CADERNO_ULTIMO_ENVIO é marcado por bloco enviado', async () => {
  const raiz = await raizCom([post(1)]);
  const brevo = brevoFalso({ contatos: ['a', 'b', 'c'].map((n) => contato(`${n}@x.com`)), blocoMax: 2 });
  assert.equal(await rodar(brevo, raiz), 0);
  const marcas = brevo.chamadas.filter((c) => c[0] === 'atualizarContatosEmLote').map((c) => c[1].map((m) => m.email));
  assert.deepEqual(marcas, [['a@x.com', 'b@x.com'], ['c@x.com']]);
});

test('chaves {{ }} e {% %} de notícia não chegam ao Brevo como template', () => {
  const ruim = post(1, { titulo: 'Título {{7*7}} {% x %}', resumo: 'Resumo {{ params.LINK_CANCELAR }}' });
  const { html, texto, assunto } = montarEmailResumo({ posts: [ruim], site: SITE, data: AGORA, prefs: { nivel: 50 }, comLinks: true });
  assert.equal(assunto, 'Caderno HDL: Título ((7*7)) (% x %)');
  const semPlaceholders = html.replace(/\{\{ params\.\w+ \}\}/g, '');
  assert.ok(!/[{}]/.test(semPlaceholders.replace(/<style>[\s\S]*?<\/style>/, '')), 'nenhuma chave solta no HTML');
  assert.ok(html.includes('Título &#123;&#123;7*7&#125;&#125; &#123;% x %&#125;'));
  assert.ok(texto.includes('Título ((7*7)) (% x %)') && texto.includes('Resumo (( params.LINK_CANCELAR ))'));
  assert.equal(esc('{{a}}'), '&#123;&#123;a&#125;&#125;');
  assert.ok(html.includes('href="{{ params.LINK_PREFS }}"'));
});
