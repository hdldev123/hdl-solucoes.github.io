// Servidor do Termômetro (docs/jogos/termometro/PLANO.md, seção 11.3): definição, exemplo, o que vai ao aparelho, grafo de
// imports, pior caso do corpo, partida pelo handler real, estreia e guarda do início. Só dados inventados: o vocabulário do
// exemplo é público e os rankings das filas "reais" destes testes são permutações sorteadas (nenhuma fila nem palavra real).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import DEFINICAO from '../_lib/jogos/termometro/jogo.js';
import EXEMPLO from '../_lib/jogos/termometro/fila.exemplo.js';
import GERADA from '../_lib/jogos/termometro/fila.gerada.js';
import PALAVRAS_EXEMPLO from '../../src/jogos/termometro/vocabulario.exemplo.gerado.js';
import { validarModuloFila, validarEnvelopeFila } from '../_lib/jogos/diario/modulo-fila.js';
import { paraOAparelho, validarFila } from '../_lib/jogos/termometro/validar-fila.js';
import { validarDefinicao } from '../_lib/jogos/diario/definicao.js';
import { cifrar, decifrar, gerarChave } from '../_lib/jogos/diario/cifra.js';
import { VARIAVEL_CHAVE_FILAS, aadDaFila } from '../_lib/jogos/diario/chaves.js';
import { _limparCacheConteudo, inicioDoModulo } from '../_lib/jogos/diario/conteudo.js';
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { LIMITES, REGRAS, VALOR_NAO_ACERTOU, codificarRanking, indiceDoConteudo } from '../../src/jogos/termometro/regras.js';
import { META } from '../../src/jogos/termometro/meta.js';
import { VOCABULARIOS } from '../../src/jogos/termometro/vocabulario-info.gerado.js';
import { conteudoSorteado } from '../../src/jogos/termometro/apoio-teste.mjs';
import { codigoDaFaixa } from '../../src/jogos/diario/comunidade.js';
import { refazerPartida } from '../../src/jogos/diario/refazer.js';
import { diaValido } from '../../src/jogos/diario/dia.js';
import { AGORA, ENV, ENV_PRODUCAO, HOJE, capturarErros, chamar, cookieDe, redisContador, turnstileFalso } from './apoio-diario.mjs';

const logs = capturarErros(); // a fila real ausente gera um log sem conteúdo
test.after(() => logs.restaurar());
const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const dias = EXEMPLO.fila.dias;
const TOTAL = VOCABULARIOS[1].total;
const mudar = (fn, i = 0) => { const f = structuredClone(EXEMPLO.fila); fn(f.dias[i]); return f; };

/** Dias "reais" inventados: rankings sorteados do vocabulário 1, cada um com secreta diferente. */
function diasReais(n) {
  const vistas = new Set();
  const saida = [];
  for (let semente = 1; saida.length < n; semente++) {
    const c = conteudoSorteado(1000 + semente);
    if (vistas.has(c.ordem[0])) continue;
    vistas.add(c.ordem[0]);
    saida.push({ dia: saida.length + 1, vocab: 1, ranking: c.ranking });
  }
  return saida;
}
const filaReal = (n = 30) => ({ versao: 1, jogo: 'termometro', geradoEm: '2026-12-04T12:00:00.000Z', rascunho: false, dias: diasReais(n) });
const moduloCifrado = (fila, chave, inicio) => ({
  versao: 1, formato: 'cifrado', jogo: 'termometro', inicio, geradoEm: fila.geradoEm, totalDias: fila.dias.length,
  cifra: cifrar(JSON.stringify(fila), chave, aadDaFila('termometro')),
});
const moduloAberto = (fila) => ({ versao: 1, formato: 'aberto', jogo: 'termometro', inicio: null, fila });
const definicaoCom = ({ gerada, exemplo = EXEMPLO }) => ({ ...DEFINICAO, conteudo: { ...DEFINICAO.conteudo, gerada, exemplo } });

// ---------- Definição ----------

test('a definição é válida, usa o mesmo objeto REGRAS do cliente e a meta está pronta', () => {
  assert.deepEqual(validarDefinicao(DEFINICAO), { ok: true, erros: [] });
  assert.equal(DEFINICAO.slug, 'termometro');
  assert.equal(DEFINICAO.regras, REGRAS);
  assert.equal(META.pronto, true);
  assert.equal(META.slug, 'termometro');
  assert.equal(DEFINICAO.conteudo.tipo, 'fila');
  assert.equal(DEFINICAO.limiteCorpo, undefined, 'os 16 KB da base bastam (TM-10)');
  assert.equal(DEFINICAO.paraOAparelho, paraOAparelho);
  assert.equal(DEFINICAO.conteudo.validarFila, validarFila);
});

test('todo fim possível está nas faixas da comunidade, do acerto no 1º ao "Não acertou"', () => {
  assert.deepEqual(DEFINICAO.comunidade, { tipo: 'faixas', limites: [...LIMITES], melhorMenor: true });
  assert.equal(DEFINICAO.comunidade.limites.length + 1, 15);
  const codigos = new Set(Array.from({ length: 15 }, (_, i) => String(i)));
  for (const n of [1, 5, 6, 10, 11, 37, 99, 100, 101, 500, 501, 999, 1000]) assert.ok(codigos.has(codigoDaFaixa(DEFINICAO.comunidade.limites, n)), String(n));
  assert.equal(codigoDaFaixa(DEFINICAO.comunidade.limites, VALOR_NAO_ACERTOU), '14');
  assert.equal(codigoDaFaixa(DEFINICAO.comunidade.limites, 1000), '13');
  // todo fim que as regras podem devolver cabe nos códigos
  const c = conteudoSorteado(5);
  const fins = [[c.ordem[0]], [-2], [-1, c.ordem[0]]].map((j) => refazerPartida(REGRAS, c, j));
  for (const f of fins) assert.ok(codigos.has(f.codigo), JSON.stringify(f));
});

// ---------- Exemplo e fila ----------

test('o exemplo tem 3 dias do vocabulário de exemplo, passa em validarFila e no envelope, e o modo final o recusa', () => {
  assert.equal(dias.length, 3);
  assert.deepEqual(validarModuloFila(EXEMPLO, { jogo: 'termometro' }), { ok: true, erros: [] });
  assert.equal(EXEMPLO.inicio, null);
  assert.deepEqual(validarFila(EXEMPLO.fila, { modo: 'parcial' }), { ok: true, erros: [] });
  assert.deepEqual(validarEnvelopeFila(EXEMPLO.fila, { jogo: 'termometro', modo: 'parcial' }), { ok: true, erros: [] });
  assert.equal(validarFila(EXEMPLO.fila, { modo: 'final' }).ok, false, 'o modo final exige 30 dias e vocabulário real');
  for (const d of dias) {
    assert.equal(d.vocab, 0);
    assert.deepEqual(Object.keys(d).sort(), ['dia', 'ranking', 'vocab']);
    const indice = indiceDoConteudo({ vocab: 0, total: VOCABULARIOS[0].total, ranking: d.ranking });
    assert.ok(indice, 'ranking do exemplo é uma permutação');
    assert.equal(indice.posicao[indice.secreta], 1);
  }
  assert.equal(new Set(dias.map((d) => indiceDoConteudo({ vocab: 0, total: 72, ranking: d.ranking }).secreta)).size, 3, 'secretas diferentes');
});

test('a fila real é ausente (null) ou um módulo cifrado válido, nunca em texto puro', () => {
  if (GERADA === null) return;
  assert.deepEqual(validarModuloFila(GERADA, { jogo: 'termometro' }), { ok: true, erros: [] });
  assert.equal(GERADA.formato, 'cifrado');
  assert.equal(GERADA.fila, undefined);
  assert.ok(GERADA.totalDias >= 30);
});

test('guarda do início: fila real gerada exige um inicio que não seja null, e o meta.js usa a mesma data', () => {
  /** A regra do plano (seção 4), aplicada a qualquer módulo e meta. */
  const guarda = (modulo, meta) => {
    if (modulo === null) return [];
    const erros = [];
    if (modulo.inicio === null || modulo.inicio === undefined) erros.push('inicio do módulo não pode ser null');
    else if (!diaValido(modulo.inicio)) erros.push('inicio do módulo inválido');
    if (modulo.inicio !== meta.inicio) erros.push('inicio do módulo e do meta.js diferem');
    return erros;
  };
  // O repositório de verdade:
  assert.deepEqual(guarda(GERADA, META), []);
  assert.ok(META.inicio !== null && META.inicio !== undefined, 'meta.js nunca fica com null (seria a estreia conjunta)');
  assert.ok(diaValido(META.inicio), 'meta.inicio é uma data AAAA-MM-DD válida');
  // A guarda em si recusa o que deve recusar:
  const chave = gerarChave();
  const f = filaReal(2);
  assert.deepEqual(guarda(null, META), [], 'sem fila real, não há o que conferir');
  assert.deepEqual(guarda(moduloCifrado(f, chave, null), META), ['inicio do módulo não pode ser null', 'inicio do módulo e do meta.js diferem']);
  assert.deepEqual(guarda(moduloCifrado(f, chave, '2099-01-01'), { inicio: '2099-01-01' }), []);
  assert.deepEqual(guarda(moduloCifrado(f, chave, '2099-01-01'), { inicio: '2026-12-20' }), ['inicio do módulo e do meta.js diferem']);
});

test('a data de início que o servidor usa (inicioDoModulo) é a do módulo gerado; com fila ausente vale a estreia conjunta', () => {
  assert.equal(inicioDoModulo(DEFINICAO), GERADA === null ? null : GERADA.inicio);
  const chave = gerarChave();
  assert.equal(inicioDoModulo(definicaoCom({ gerada: moduloCifrado(filaReal(2), chave, '2026-12-20') })), '2026-12-20');
  assert.equal(inicioDoModulo(definicaoCom({ gerada: moduloCifrado(filaReal(2), chave, null) })), null);
});

test('validarFila recusa a forma errada, citando só o número do dia e nunca o conteúdo', () => {
  const ranking = dias[0].ranking;
  const casos = {
    'campo a mais': (d) => { d.palavra = 'x'; },
    'sem vocab': (d) => { delete d.vocab; },
    'sem ranking': (d) => { delete d.ranking; },
    'vocabulário desconhecido': (d) => { d.vocab = 9; },
    'vocabulário não inteiro': (d) => { d.vocab = '0'; },
    'ranking vazio': (d) => { d.ranking = ''; },
    'ranking que não é texto': (d) => { d.ranking = 5; },
    'ranking com símbolo': (d) => { d.ranking = `${ranking.slice(0, -4)}!!!!`; },
    'ranking curto': (d) => { d.ranking = ranking.slice(0, -4); },
    'ranking com posição repetida': (d) => { d.ranking = codificarRanking(new Uint16Array(72).fill(2)); },
    'ranking com posição 0': (d) => { d.ranking = codificarRanking(Uint16Array.from({ length: 72 }, (_, i) => i)); },
    'ranking com posição maior que o total': (d) => { d.ranking = codificarRanking(Uint16Array.from({ length: 72 }, (_, i) => i + 2)); },
    'dia que não é objeto': (_, i, f) => { f.dias[0] = 'texto'; },
  };
  for (const [nome, fn] of Object.entries(casos)) {
    const f = structuredClone(EXEMPLO.fila);
    fn(f.dias[0], 0, f);
    const r = validarFila(f, { modo: 'parcial' });
    assert.equal(r.ok, false, nome);
    assert.ok(r.erros.length >= 1 && r.erros.every((e) => /^dia 1: /.test(e)), `${nome}: ${r.erros}`);
    for (const e of r.erros) assert.ok(!e.includes(ranking.slice(0, 12)), nome);
  }
  const repetida = structuredClone(EXEMPLO.fila);
  repetida.dias[1].ranking = repetida.dias[0].ranking;
  assert.deepEqual(validarFila(repetida, { modo: 'parcial' }).erros, ['dia 2: palavra secreta repete a do dia 1']);
  assert.equal(validarFila({}, { modo: 'parcial' }).ok, false);
  assert.equal(validarFila(null, { modo: 'parcial' }).ok, false);
  assert.equal(validarFila({ dias: 'x' }, { modo: 'parcial' }).ok, false);
});

test('modo final: pede pelo menos 30 dias e não aceita o vocabulário de exemplo', () => {
  assert.equal(validarFila(filaReal(29), { modo: 'final' }).ok, false);
  assert.deepEqual(validarFila(filaReal(29), { modo: 'final' }).erros, ['fila: modo final exige pelo menos 30 dias']);
  assert.deepEqual(validarFila(filaReal(30), { modo: 'final' }), { ok: true, erros: [] });
  assert.deepEqual(validarEnvelopeFila(filaReal(30), { jogo: 'termometro', modo: 'final' }), { ok: true, erros: [] });
  const comExemplo = filaReal(30);
  comExemplo.dias[4] = { ...EXEMPLO.fila.dias[0], dia: 5 };
  assert.deepEqual(validarFila(comExemplo, { modo: 'final' }).erros, ['dia 5: o vocabulário de exemplo não vale na fila real']);
});

test('paraOAparelho traz só vocab, total e ranking; a palavra secreta não sai em texto', () => {
  const secretas = dias.map((d) => PALAVRAS_EXEMPLO[indiceDoConteudo({ vocab: 0, total: 72, ranking: d.ranking }).secreta]);
  for (const d of dias) {
    const saida = paraOAparelho(d);
    assert.deepEqual(Object.keys(saida), ['vocab', 'total', 'ranking']);
    assert.deepEqual(saida, { vocab: 0, total: 72, ranking: d.ranking });
    const texto = JSON.stringify(saida);
    for (const p of secretas) assert.ok(!texto.includes(p), 'palavra em texto');
    assert.ok(!texto.includes('"dia"'), 'o número do dia não vai');
    assert.ok(!('palavra' in saida));
  }
  // Nenhum campo extra do dia vaza, mesmo que o módulo traga algo a mais.
  assert.deepEqual(Object.keys(paraOAparelho({ ...dias[0], extra: 'x', palavra: 'y' })), ['vocab', 'total', 'ranking']);
});

test('o desafio real (13.641 palavras) fica abaixo de 100 KB comprimido', async () => {
  const { gzipSync, brotliCompressSync } = await import('node:zlib');
  const saida = JSON.stringify(paraOAparelho(diasReais(1)[0]));
  assert.ok(saida.length < 40 * 1024, `${saida.length} bytes`);
  assert.ok(gzipSync(saida).length < 100 * 1024);
  assert.ok(brotliCompressSync(Buffer.from(saida)).length < 100 * 1024);
});

test('a fila cifrada de 30 dias decifra com a chave e só com ela (chave temporária do teste)', () => {
  const fila = filaReal(30);
  assert.equal(validarFila(fila, { modo: 'final' }).ok, true);
  const chave = gerarChave();
  const cifra = cifrar(JSON.stringify(fila), chave, aadDaFila('termometro'));
  assert.deepEqual(JSON.parse(decifrar(cifra, chave, aadDaFila('termometro'))), fila);
  assert.equal(aadDaFila('termometro'), 'termometro:fila:v1');
  assert.throws(() => decifrar(cifra, gerarChave(), aadDaFila('termometro')));
  assert.throws(() => decifrar(cifra, chave, aadDaFila('panelinhas')));
  assert.ok(!JSON.stringify(cifra).includes(fila.dias[0].ranking.slice(0, 20)), 'o ranking não aparece em texto no módulo cifrado');
});

// ---------- Grafo de imports ----------

/** Arquivos que `arquivo` importa (estático, reexportado ou import() literal), resolvidos dentro do repositório. */
function importsDe(arquivo) {
  const sf = ts.createSourceFile(arquivo, readFileSync(arquivo, 'utf8'), ts.ScriptTarget.ESNext, true);
  const saida = [];
  const visitar = (no) => {
    let alvo = null;
    if ((ts.isImportDeclaration(no) || ts.isExportDeclaration(no)) && no.moduleSpecifier && ts.isStringLiteral(no.moduleSpecifier)) alvo = no.moduleSpecifier.text;
    if (ts.isCallExpression(no) && no.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(no.arguments[0])) alvo = no.arguments[0].text;
    if (alvo && alvo.startsWith('.')) saida.push(resolve(dirname(arquivo), alvo));
    ts.forEachChild(no, visitar);
  };
  visitar(sf);
  return saida;
}
function grafoDe(raiz) {
  const vistos = new Set();
  const fila = [raiz];
  while (fila.length) {
    const atual = fila.pop();
    if (vistos.has(atual)) continue;
    assert.ok(existsSync(atual), `import sem arquivo: ${relative(RAIZ, atual)}`);
    vistos.add(atual);
    fila.push(...importsDe(atual));
  }
  return [...vistos].map((c) => relative(RAIZ, c).split(sep).join('/')).sort();
}

test('o grafo de imports de jogo.js não inclui o vocabulário (nem o v1, nem o de exemplo)', () => {
  const grafo = grafoDe(join(RAIZ, 'api/_lib/jogos/termometro/jogo.js'));
  assert.ok(grafo.includes('src/jogos/termometro/regras.js'), 'o servidor usa as regras do cliente');
  assert.ok(grafo.includes('src/jogos/termometro/vocabulario-info.gerado.js'), 'só o arquivo de informações');
  assert.ok(grafo.includes('api/_lib/jogos/termometro/validar-fila.js'));
  assert.deepEqual(grafo.filter((c) => /vocabulario\.(v\d+|exemplo)\.gerado/.test(c)), [], `o grafo trouxe o vocabulário: ${grafo.join(', ')}`);
  assert.deepEqual(grafo.filter((c) => /busca\.js|textos\.js|Jogo\.tsx|compartilhar/.test(c)), [], 'nada de tela no servidor');
  // O leitor sabe achar o vocabulário: um arquivo que o importa o traria para o grafo.
  assert.ok(importsDe(join(RAIZ, 'src/jogos/termometro/vocabulario.test.mjs')).some((c) => /vocabulario\.v1\.gerado/.test(c)));
});

// ---------- Partida pelo handler real, em ensaio ----------

function montarHandler({ def = DEFINICAO, env = ENV, agora = AGORA, estreia = null, redis = redisContador() } = {}) {
  _limparCacheConteudo();
  const handler = criarHandlerJogos({
    redis, env, agora, fetchFn: turnstileFalso().fetchFn, diario: { jogos: { termometro: def }, estreia },
  });
  return { redis, handler };
}
const pedir = (handler, args) => chamar(handler, { jogo: 'termometro', ...args });
const registro = (handler, cookie, jogadas, turnstile = 't') => pedir(handler, { method: 'POST', rota: 'resultado', cookie, body: { dia: HOJE, jogadas, turnstile } });

async function desafio(handler, { conteudo = 'exemplo' } = {}) {
  const res = await pedir(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.status, 'ativo', res.texto.slice(0, 120));
  assert.equal(res.corpo.ensaio.conteudo, conteudo);
  return { res, conteudo: res.corpo.conteudo, indice: indiceDoConteudo(res.corpo.conteudo) };
}

test('GET desafio em ensaio entrega só vocab, total e ranking do dia do exemplo', async () => {
  const { handler } = montarHandler();
  const { conteudo, indice } = await desafio(handler);
  assert.deepEqual(Object.keys(conteudo), ['vocab', 'total', 'ranking']);
  assert.equal(conteudo.vocab, 0);
  assert.equal(conteudo.total, 72);
  assert.ok(indice, 'o conteúdo entregue é válido para as regras');
  assert.ok(dias.some((d) => d.ranking === conteudo.ranking));
});

test('vitória no 3º palpite, vitória com dica e desistência dão 200 com o código da faixa', async () => {
  const { handler } = montarHandler();
  const { res: d, conteudo, indice } = await desafio(handler);
  const cookie = cookieDe(d);
  const jogadas = [indice.ordem[10], indice.ordem[30], indice.secreta];
  assert.deepEqual(refazerPartida(REGRAS, conteudo, jogadas), { codigo: '0', valor: 3 });
  const ok = await registro(handler, cookie, jogadas);
  assert.equal(ok.statusCode, 200, ok.texto);
  assert.equal(ok.corpo.codigo, '0');

  const comDica = montarHandler();
  const { res: d2, conteudo: c2, indice: i2 } = await desafio(comDica.handler);
  const viaDica = await registro(comDica.handler, cookieDe(d2), [-1, -1, i2.secreta]);
  assert.equal(viaDica.statusCode, 200, viaDica.texto);
  assert.equal(viaDica.corpo.codigo, '0');
  assert.deepEqual(refazerPartida(REGRAS, c2, [-1, -1, i2.secreta]), { codigo: '0', valor: 3 });

  const outra = montarHandler();
  const { res: d3, indice: i3 } = await desafio(outra.handler);
  const desistiu = await registro(outra.handler, cookieDe(d3), [i3.ordem[5], -2]);
  assert.equal(desistiu.statusCode, 200, desistiu.texto);
  assert.equal(desistiu.corpo.codigo, '14');
});

test('registro ilegal dá 400 resultado_invalido sem tocar o Redis', async () => {
  const { handler, redis } = montarHandler();
  const { res: d, indice } = await desafio(handler);
  const cookie = cookieDe(d);
  const a = indice.ordem[10];
  const muitos = Array.from({ length: 1002 }, (_, i) => i % 72);
  const antes = redis.comandos;
  for (const jogadas of [
    [], [a], [a, a, -2], [72, -2], [-3, -2], [1.5, -2], ['5', -2], [null], [-1, -1, -1, -1, -2], [-2, -2], [-2, a], [indice.secreta, a],
    [indice.secreta, -2], [{ id: 5 }], muitos, [Number.MAX_SAFE_INTEGER, -2],
  ]) {
    const r = await registro(handler, cookie, jogadas);
    assert.equal(r.statusCode, 400, JSON.stringify(jogadas).slice(0, 60));
    assert.equal(r.corpo.codigo, 'resultado_invalido');
  }
  assert.equal(redis.comandos, antes, '0 comandos nos registros ilegais');
});

test('a dica do exemplo (72 palavras) sempre cai numa palavra que existe, mesmo pelo handler', async () => {
  const { handler } = montarHandler();
  const { res: d, indice } = await desafio(handler);
  const r = await registro(handler, cookieDe(d), [-1, -1, -1, -2]);
  assert.equal(r.statusCode, 200, r.texto);
  assert.equal(r.corpo.codigo, '14');
  assert.ok(indice.total === 72);
});

// ---------- Pior caso do corpo, pelo handler real ----------

test('pior caso: 1.000 palpites de 5 dígitos e um token de 2.048 caracteres dão 200 e cabem nos 16 KB da base', async () => {
  const chave = gerarChave();
  const fila = filaReal(30);
  const def = definicaoCom({ gerada: moduloCifrado(fila, chave, '2026-12-01') });
  const { handler } = montarHandler({ def, env: { ...ENV, [VARIAVEL_CHAVE_FILAS]: chave } });
  const real = await pedir(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(real.corpo.status, 'ativo');
  assert.equal(real.corpo.numero, 5, 'dia 5 da fila (início em 01/12)');
  const c = real.corpo.conteudo;
  const idx = indiceDoConteudo(c);
  assert.equal(c.total, TOTAL);
  // 1.000 palpites distintos de 5 dígitos (ids de 10.000 a 13.677), nenhum deles a secreta nem uma dica
  const palpites = [];
  for (let id = 10000; id < TOTAL && palpites.length < 1000; id++) if (id !== idx.secreta) palpites.push(id);
  assert.equal(palpites.length, 1000);
  assert.ok(palpites.every((p) => String(p).length === 5));
  const corpo = JSON.stringify({ dia: HOJE, jogadas: palpites, turnstile: 't'.repeat(2048) });
  assert.ok(Buffer.byteLength(corpo) < 16 * 1024, `${Buffer.byteLength(corpo)} bytes`);
  assert.deepEqual(refazerPartida(REGRAS, c, palpites), { codigo: '14', valor: 1001 });
  const r = await registro(handler, cookieDe(real), palpites, 't'.repeat(2048));
  assert.equal(r.statusCode, 200, r.texto);
  assert.equal(r.corpo.codigo, '14');
  // e o milésimo acertando também passa pelo handler
  const outro = montarHandler({ def, env: { ...ENV, [VARIAVEL_CHAVE_FILAS]: chave } });
  const d2 = await pedir(outro.handler, { rota: 'desafio', query: { dia: HOJE } });
  const ganhando = [...palpites.slice(0, 999), idx.secreta];
  const ganhou = await registro(outro.handler, cookieDe(d2), ganhando, 't'.repeat(2048));
  assert.equal(ganhou.statusCode, 200, ganhou.texto);
  assert.equal(ganhou.corpo.codigo, '13');
  // um palpite a mais que o teto (1.002 jogadas) é recusado antes de contar
  const demais = await registro(outro.handler, cookieDe(d2), [...palpites, 0, 1], 't');
  assert.equal(demais.statusCode, 400);
});

// ---------- Estreia própria (TM-14) ----------

test('estreia no futuro: produção responde "sem desafio" (antes do início) e não mostra nada do dia', async () => {
  const chave = gerarChave();
  const def = definicaoCom({ gerada: moduloCifrado(filaReal(30), chave, '2099-01-01') });
  const { handler } = montarHandler({ def, env: { ...ENV_PRODUCAO, [VARIAVEL_CHAVE_FILAS]: chave } });
  const res = await pedir(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.status, 'sem_desafio');
  assert.equal(res.corpo.motivo, 'antes_do_inicio');
  assert.equal(res.corpo.comecaEm, '2099-01-01');
  assert.equal(res.corpo.conteudo, undefined);
  assert.equal(res.corpo.ensaio, null);
  assert.ok(!res.texto.includes(filaReal(1).dias[0].ranking.slice(0, 16)), 'nem o ranking do dia 1 vaza');
});

test('estreia no futuro: a prévia e a máquina do dev entram em ensaio com a fila de exemplo e dizem a situação da fila real', async () => {
  const chave = gerarChave();
  const def = definicaoCom({ gerada: moduloCifrado(filaReal(30), chave, '2099-01-01') });
  for (const VERCEL_ENV of ['preview', 'development']) {
    const { handler } = montarHandler({ def, env: { ...ENV, VERCEL_ENV, [VARIAVEL_CHAVE_FILAS]: chave } });
    const { res, conteudo } = await desafio(handler);
    assert.equal(res.corpo.ensaio.filaReal, 'ok', VERCEL_ENV);
    assert.equal(conteudo.vocab, 0, 'ensaio usa o vocabulário de exemplo');
    assert.ok(dias.some((d) => d.ranking === conteudo.ranking), 'e o ranking do exemplo');
  }
  // Prévia sem a chave: ainda ensaio, e diz que falta a chave.
  const sem = montarHandler({ def, env: { ...ENV, VERCEL_ENV: 'preview' } });
  const { res: r2 } = await desafio(sem.handler);
  assert.equal(r2.corpo.ensaio.filaReal, 'sem_chave');
});

test('estreia no dia do início: a produção serve o dia 1 da fila real, com o número #1', async () => {
  const chave = gerarChave();
  const fila = filaReal(30);
  const def = definicaoCom({ gerada: moduloCifrado(fila, chave, HOJE) });
  const { handler } = montarHandler({ def, env: { ...ENV_PRODUCAO, [VARIAVEL_CHAVE_FILAS]: chave } });
  const res = await pedir(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(res.corpo.status, 'ativo');
  assert.equal(res.corpo.numero, 1);
  assert.equal(res.corpo.ensaio, null);
  assert.deepEqual(res.corpo.conteudo, paraOAparelho(fila.dias[0]));
  assert.equal(res.corpo.conteudo.vocab, 1);
});

test('um dia depois do início é o #2 (dia 2 da fila), e um dia antes do início ainda é "sem desafio"', async () => {
  const chave = gerarChave();
  const fila = filaReal(30);
  const env = { ...ENV_PRODUCAO, [VARIAVEL_CHAVE_FILAS]: chave };
  const depois = montarHandler({ def: definicaoCom({ gerada: moduloCifrado(fila, chave, '2026-12-04') }), env });
  const r = await pedir(depois.handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(r.corpo.numero, 2);
  assert.deepEqual(r.corpo.conteudo, paraOAparelho(fila.dias[1]));
  const antes = montarHandler({ def: definicaoCom({ gerada: moduloCifrado(fila, chave, '2026-12-06') }), env });
  const a = await pedir(antes.handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(a.corpo.status, 'sem_desafio');
  assert.equal(a.corpo.comecaEm, '2026-12-06');
});

test('sem fila real (null) a produção responde "sem desafio" sem expor nada', async () => {
  const def = definicaoCom({ gerada: null });
  const { handler } = montarHandler({ def, env: ENV_PRODUCAO, estreia: '2026-12-01' });
  const res = await pedir(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(res.corpo.status, 'sem_desafio');
  assert.equal(res.corpo.conteudo, undefined);
});

test('o log do servidor não traz palavra, posição nem jogada', () => {
  const palavras = PALAVRAS_EXEMPLO.filter((p) => p.length > 4);
  for (const linha of logs.linhas) {
    for (const p of palavras) assert.ok(!linha.includes(p), 'log com conteúdo');
    for (const d of dias) assert.ok(!linha.includes(d.ranking.slice(0, 16)), 'log com ranking');
  }
});
