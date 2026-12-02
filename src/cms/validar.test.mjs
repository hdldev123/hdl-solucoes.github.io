import test from 'node:test';
import assert from 'node:assert/strict';
import { PADRAO, SECOES, itemVazio, SECOES_POR_ID } from './esquema.js';
import { validarDocumento, mesclarComPadrao, linkSeguro, imagemSegura, secoesAlteradas } from './validar.js';

const copia = (v) => JSON.parse(JSON.stringify(v));

test('o conteúdo padrão é válido no modo estrito', () => {
  const r = validarDocumento(copia(PADRAO));
  assert.deepEqual(r.erros, []);
  assert.equal(r.ok, true);
  assert.deepEqual(r.documento, PADRAO);
});

test('todas as seções do esquema têm conteúdo padrão', () => {
  for (const s of SECOES) assert.ok(PADRAO[s.id], `faltou PADRAO.${s.id}`);
});

test('documento vazio ou lixo vira o padrão no modo tolerante', () => {
  assert.deepEqual(mesclarComPadrao(null), PADRAO);
  assert.deepEqual(mesclarComPadrao('x'), PADRAO);
  assert.deepEqual(mesclarComPadrao({ hero: 5 }), PADRAO);
});

test('chaves desconhecidas são descartadas', () => {
  const doc = copia(PADRAO);
  doc.intruso = { a: 1 };
  doc.hero.campoNovo = 'x';
  const r = validarDocumento(doc);
  assert.equal(r.ok, true);
  assert.equal(r.documento.intruso, undefined);
  assert.equal(r.documento.hero.campoNovo, undefined);
});

test('links perigosos são recusados', () => {
  for (const ruim of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', '//evil.com', 'http://x.com', 'vbscript:x', 'https://x.com/"onmouseover=1']) {
    assert.equal(linkSeguro(ruim), false, ruim);
  }
  for (const bom of ['#projetos', '/caderno/', 'https://rotaluzdeminas.vercel.app/', 'mailto:a@b.co?subject=Oi%20HDL', 'tel:+5531999990000']) {
    assert.equal(linkSeguro(bom), true, bom);
  }
  const doc = copia(PADRAO);
  doc.menu.itens[0].href = 'javascript:alert(1)';
  const r = validarDocumento(doc);
  assert.equal(r.ok, false);
  assert.equal(r.erros[0].caminho, 'menu.itens[0].href');
});

test('imagens só https ou caminho local', () => {
  assert.equal(imagemSegura('https://x.public.blob.vercel-storage.com/a.webp'), true);
  assert.equal(imagemSegura('/img/a.png'), true);
  assert.equal(imagemSegura('http://x.com/a.png'), false);
  assert.equal(imagemSegura('data:image/png;base64,AAA'), false);
});

test('limites, obrigatórios e opções são verificados', () => {
  const doc = copia(PADRAO);
  doc.hero.titulo = '';
  doc.site.nome = 'x'.repeat(81);
  doc.projetos.itens[0].icone = 'NaoExiste';
  doc.manutencao.ativo = 'sim';
  doc.site.emailContato = 'nao-e-email';
  const r = validarDocumento(doc);
  const caminhos = r.erros.map((e) => e.caminho).sort();
  assert.deepEqual(caminhos, ['hero.titulo', 'manutencao.ativo', 'projetos.itens[0].icone', 'site.emailContato', 'site.nome']);
});

test('textos são aparados e perdem caracteres de controle', () => {
  const doc = copia(PADRAO);
  doc.hero.eyebrow = '  Olá\u0000 mundo‮  ';
  doc.hero.titulo = 'Linha 1\r\nLinha 2';
  doc.site.nome = 'Quebra\nde linha';
  const r = validarDocumento(doc);
  assert.equal(r.documento.hero.eyebrow, 'Olá mundo');
  assert.equal(r.documento.hero.titulo, 'Linha 1\nLinha 2');
  assert.equal(r.documento.site.nome, 'Quebra de linha');
});

test('modo tolerante troca campo inválido pelo padrão e descarta item quebrado', () => {
  const doc = copia(PADRAO);
  doc.hero.titulo = { nao: 'texto' };
  doc.menu.itens.push({ rotulo: '', href: '#x' });
  const m = mesclarComPadrao(doc);
  assert.equal(m.hero.titulo, PADRAO.hero.titulo);
  assert.equal(m.menu.itens.length, PADRAO.menu.itens.length);
});

test('maxItens em listas', () => {
  const doc = copia(PADRAO);
  doc.menu.itens = Array.from({ length: 9 }, (_, i) => ({ rotulo: `L${i}`, href: '#a' }));
  assert.equal(validarDocumento(doc).ok, false);
});

test('itemVazio cria um item com todos os subcampos', () => {
  const campoItens = SECOES_POR_ID.projetos.campos.find((c) => c.chave === 'itens');
  const item = itemVazio(campoItens);
  assert.deepEqual(Object.keys(item), ['nome', 'descricao', 'status', 'icone', 'visual', 'imagem', 'textoSemAcoes', 'acoes']);
  assert.equal(item.icone, 'Smartphone');
  assert.deepEqual(item.acoes, []);
});

test('secoesAlteradas aponta só o que mudou', () => {
  const depois = copia(PADRAO);
  depois.hero.titulo = 'Novo';
  assert.deepEqual(secoesAlteradas(PADRAO, depois), ['hero']);
});
