// Servidor da Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 10.3): definição, exemplo, o que vai ao aparelho e a
// partida refeita pelo handler real, em ensaio. Conteúdo só do exemplo público (inventado).
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import DEFINICAO from '../_lib/jogos/tarja-preta/jogo.js';
import EXEMPLO from '../_lib/jogos/tarja-preta/fila.exemplo.js';
import GERADA from '../_lib/jogos/tarja-preta/fila.gerada.js';
import { validarModuloFila, validarEnvelopeFila } from '../_lib/jogos/diario/modulo-fila.js';
import { chaveDaPagina, conferirDicas, paraOAparelho, problemasDasDicas, validarFila } from '../_lib/jogos/tarja-preta/validar-fila.js';
import { validarDefinicao } from '../_lib/jogos/diario/definicao.js';
import { cifrar, decifrar, gerarChave } from '../_lib/jogos/diario/cifra.js';
import { aadDaFila } from '../_lib/jogos/diario/chaves.js';
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { CUSTO_DICA, LIMITES, REGRAS, VALOR_NAO_REVELOU, contagem, dicasDoConteudo, indiceDoConteudo } from '../../src/jogos/tarja-preta/regras.js';
import { META } from '../../src/jogos/tarja-preta/meta.js';
import { dividir, palavrasDe } from '../../src/jogos/tarja-preta/texto.js';
import { codigoDaFaixa } from '../../src/jogos/diario/comunidade.js';
import { refazerPartida } from '../../src/jogos/diario/refazer.js';
import { AGORA, ENV, HOJE, capturarErros, chamar, cookieDe, redisContador, turnstileFalso } from './apoio-diario.mjs';

const logs = capturarErros(); // a fila real ausente gera um log sem conteúdo
test.after(() => logs.restaurar());
const dias = EXEMPLO.fila.dias;
const mudar = (fn, i = 0) => { const f = structuredClone(EXEMPLO.fila); fn(f.dias[i]); return f; };

test('a definição é válida, usa o mesmo objeto REGRAS do cliente e a meta está pronta', () => {
  assert.deepEqual(validarDefinicao(DEFINICAO), { ok: true, erros: [] });
  assert.equal(DEFINICAO.slug, 'tarja-preta');
  assert.equal(DEFINICAO.regras, REGRAS);
  assert.equal(META.pronto, true);
  assert.equal(DEFINICAO.conteudo.tipo, 'fila');
  assert.equal(DEFINICAO.limiteCorpo, undefined, 'os 16 KB da base bastam');
  // A fila real é ausente (null) ou um módulo cifrado válido: nunca em texto puro, e o início só sai no PR de release.
  if (GERADA !== null) {
    assert.deepEqual(validarModuloFila(GERADA, { jogo: 'tarja-preta' }), { ok: true, erros: [] });
    assert.equal(GERADA.formato, 'cifrado');
    assert.equal(GERADA.fila, undefined);
    assert.equal(GERADA.inicio, null);
  }
});

test('todo fim possível está nas faixas da comunidade', () => {
  assert.deepEqual(DEFINICAO.comunidade, { tipo: 'faixas', limites: [...LIMITES], melhorMenor: true });
  assert.equal(DEFINICAO.comunidade.limites.length + 1, 15);
  const codigos = new Set(Array.from({ length: DEFINICAO.comunidade.limites.length + 1 }, (_, i) => String(i)));
  for (const n of [1, 10, 11, 60, 61, 125, 300, 301, 400]) assert.ok(codigos.has(codigoDaFaixa(DEFINICAO.comunidade.limites, n)), String(n));
  assert.ok(codigos.has(codigoDaFaixa(DEFINICAO.comunidade.limites, VALOR_NAO_REVELOU)));
  assert.equal(codigoDaFaixa(DEFINICAO.comunidade.limites, VALOR_NAO_REVELOU), '14');
});

test('o exemplo tem 3 dias, passa em validarFila e no envelope, e não é da Wikipédia', () => {
  assert.equal(dias.length, 3);
  assert.deepEqual(validarFila(EXEMPLO.fila, { modo: 'parcial' }), { ok: true, erros: [] });
  assert.deepEqual(validarEnvelopeFila(EXEMPLO.fila, { jogo: 'tarja-preta', modo: 'parcial' }), { ok: true, erros: [] });
  assert.equal(validarFila(EXEMPLO.fila, { modo: 'final' }).ok, false, 'o modo final exige 30 dias');
  assert.deepEqual(dias.map((d) => palavrasDe(d.titulo).length), [1, 2, 3]);
  const titulos = dias.map((d) => d.titulo.join(''));
  assert.ok(titulos.some((t) => /[áâãéêíóôõúç]/i.test(t)), 'título com acento');
  assert.ok(titulos.some((t) => /\d/.test(t)), 'título com número');
  assert.ok(dias.some((d) => palavrasDe(d.titulo).some((p) => ['do', 'da', 'de'].includes(p.toLowerCase()))), 'título com palavra comum');
  for (const d of dias) {
    assert.match(d.pagina, /^Exemplo inventado \d$/);
    const n = palavrasDe(d.partes).length;
    assert.ok(n >= 60 && n <= 120, `${n} palavras`);
    assert.ok(indiceDoConteudo(d).doTitulo.size >= 1);
  }
});

test('validarFila recusa a forma errada, citando o dia e nunca o conteúdo', () => {
  const casos = {
    'texto sem alternância': (d) => { d.partes[2] = 'palavra'; },
    'partes de tamanho par': (d) => { d.partes.push('x'); },
    'separador com letra': (d) => { d.partes[0] = 'ab'; },
    'palavra com símbolo': (d) => { d.partes[1] = 'a-b'; },
    'palavra fora do alfabeto': (d) => { d.partes[1] = 'ßeta'; },
    'palavra com 25 letras': (d) => { d.partes[1] = 'a'.repeat(25); },
    'separador invisível': (d) => { d.partes[2] = ' ​ '; },
    'separador longo': (d) => { d.partes[2] = '.'.repeat(81); },
    'texto curto': (d) => { d.partes.splice(1, 120); },
    'texto longo': (d) => { d.partes.push(...Array.from({ length: 400 }, (_, k) => (k % 2 === 0 ? 'beta' : ' '))); },
    'título com 7 palavras': (d) => { d.titulo = dividir('um dois tres quatro cinco seis sete'); },
    'título só com comuns': (d) => { d.titulo = dividir('de o que'); },
    'título vazio': (d) => { d.titulo = ['']; },
    'página vazia': (d) => { d.pagina = ''; },
    'página com símbolo': (d) => { d.pagina = 'a#b'; },
    'página com 201 caracteres': (d) => { d.pagina = 'a'.repeat(201); },
    'revid zero': (d) => { d.revid = 0; },
    'revid decimal': (d) => { d.revid = 1.5; },
    'data inválida': (d) => { d.dataRevisao = '2026-02-30'; },
    'mês inválido': (d) => { d.dataRevisao = '2026-13-01'; },
  };
  for (const [nome, fn] of Object.entries(casos)) {
    const r = validarFila(mudar(fn), { modo: 'parcial' });
    assert.equal(r.ok, false, nome);
    assert.ok(r.erros.every((e) => /^dia 1: /.test(e)), `${nome}: ${r.erros}`);
    for (const e of r.erros) for (const p of palavrasDe(dias[0].partes)) assert.ok(!e.includes(`"${p}"`) && !e.includes(`'${p}'`), nome);
  }
  const repetida = structuredClone(EXEMPLO.fila);
  repetida.dias[1].pagina = repetida.dias[0].pagina.toUpperCase().replace(/ /g, '_');
  assert.deepEqual(validarFila(repetida, { modo: 'parcial' }).erros, ['dia 2: pagina repete a do dia 1']);
  assert.equal(validarFila({}, { modo: 'parcial' }).ok, false);
  assert.equal(chaveDaPagina('Ação  Famosa_'), 'acao famosa');
});

test('paraOAparelho traz as 5 chaves (6 com dicas, no fim) e cabe em 100 KB com gzip (na prática, menos de 3 KB)', () => {
  for (const d of dias) {
    const saida = paraOAparelho(d);
    assert.deepEqual(Object.keys(saida), d.dicas ? ['titulo', 'partes', 'pagina', 'revid', 'dataRevisao', 'dicas'] : ['titulo', 'partes', 'pagina', 'revid', 'dataRevisao']);
    if (d.dicas) {
      assert.deepEqual(saida.dicas, d.dicas);
      assert.notEqual(saida.dicas, d.dicas, 'cópia, não a referência');
    }
    assert.notEqual(saida.partes, d.partes, 'cópia, não a referência');
    assert.ok(gzipSync(JSON.stringify(saida)).length < 3 * 1024);
    assert.ok(JSON.stringify(saida).length < 8 * 1024);
  }
  // Pior caso aceito pelo validador: 300 palavras de 24 letras continua abaixo do limite do desafio.
  const gigante = { ...dias[0], partes: dividir(Array.from({ length: 300 }, () => 'a'.repeat(24)).join(' ')) };
  assert.ok(gzipSync(JSON.stringify(paraOAparelho(gigante))).length < 100 * 1024);
  // Com 5 dicas de 100 caracteres: o exemplo continua abaixo de 3 KB com gzip e o gigante, abaixo de 100 KB.
  const longas = Array.from({ length: 5 }, (_, i) => `${'Frase'.repeat(19)}${i}.`.padEnd(100, 'x'));
  assert.ok(longas.every((d) => [...d].length === 100));
  assert.ok(gzipSync(JSON.stringify(paraOAparelho({ ...dias[0], dicas: longas }))).length < 3 * 1024);
  assert.ok(gzipSync(JSON.stringify(paraOAparelho({ ...gigante, dicas: longas }))).length < 100 * 1024);
});

test('o exemplo tem dias com e sem dicas e todos passam no validarFila', () => {
  assert.deepEqual(dias.map((d) => d.dicas !== undefined), [true, false, true]);
  for (const d of dias.filter((x) => x.dicas)) {
    assert.equal(d.dicas.length, 5);
    assert.deepEqual(conferirDicas(d.dicas, d.titulo), []);
    assert.deepEqual(dicasDoConteudo(paraOAparelho(d)), d.dicas);
  }
  assert.deepEqual(dicasDoConteudo(paraOAparelho(dias[1])), []);
});

test('validarFila: dia sem dicas passa; dicas recusadas pela forma, citando só o dia e a dica, nunca o texto', () => {
  const D = dias[0].dicas;
  const com = (dicas, i = 0) => mudar((d) => { d.dicas = dicas; }, i);
  const trocar = (k, texto) => D.map((d, i) => (i === k - 1 ? texto : d));
  assert.deepEqual(validarFila(mudar((d) => { delete d.dicas; }), { modo: 'parcial' }), { ok: true, erros: [] });
  assert.deepEqual(validarFila(com(D), { modo: 'parcial' }), { ok: true, erros: [] });

  const lista = 'dia 1: dicas deve ser uma lista de 5 textos';
  const forma = (k) => `dia 1: dica ${k} deve ter de 10 a 100 caracteres, numa linha, só com letras, números, espaço e pontuação comum`;
  const casos = [
    ['4 dicas', D.slice(0, 4), [lista]],
    ['6 dicas', [...D, 'Uma sexta dica inventada.'], [lista]],
    ['lista vazia', [], [lista]],
    ['não é lista', 'texto qualquer aqui', [lista]],
    ['item que não é texto', trocar(2, 7), [lista]],
    ['item nulo', trocar(2, null), [lista]],
    ['9 caracteres', trocar(3, 'Frase boa'), [forma(3)]],
    ['101 caracteres', trocar(3, `${'a'.repeat(100)}.`), [forma(3)]],
    ['quebra de linha', trocar(3, 'Uma frase\ncom duas linhas.'), [forma(3)]],
    ['tag HTML', trocar(1, 'Tem a ver com <b>plantas</b>.'), [forma(1)]],
    ['emoji', trocar(1, 'Tem a ver com plantas 🌸.'), [forma(1)]],
    ['espaço duplo', trocar(1, 'Tem a ver  com plantas.'), [forma(1)]],
    ['espaço nas pontas', trocar(1, ' Tem a ver com plantas.'), [forma(1)]],
    ['fora de NFC', trocar(1, 'Tem a ve\u0301r com plantas.'), [forma(1)]],
    ['sublinhado e barra invertida', trocar(1, 'Tem a ver_com\\plantas.'), [forma(1)]],
    ['https', trocar(4, 'Veja https://exemplo.invalid agora'), ['dia 1: dica 4 parece um link']],
    ['www', trocar(4, 'Veja www exemplo ou www.exemplo agora'), ['dia 1: dica 4 parece um link']],
    ['domínio', trocar(4, 'Fale com a equipe.exemplo.com hoje'), ['dia 1: dica 4 parece um link']],
    ['domínio fora da lista (encurtador)', trocar(4, 'Veja bit.ly/abc123 agora'), ['dia 1: dica 4 parece um link']],
    ['domínio fora da lista (.xyz)', trocar(4, 'Ganhe em golpe.xyz/premio hoje'), ['dia 1: dica 4 parece um link']],
    ['domínio fora da lista (.co)', trocar(4, 'Ganhe em exemplo.co/premio hoje'), ['dia 1: dica 4 parece um link']],
    ['dicas iguais', trocar(4, 'tem a ver com PLANTAS!'), ['dia 1: dica 4 repete a dica 1']],
    ['palavra do título (acento e caixa diferentes)', trocar(2, 'Lembra a ORQUIDEA de um jardim.'), ['dia 1: dica 2 tem palavra do título']],
    ['palavra do título com acento', trocar(5, 'Fala da orquídea inventada.'), ['dia 1: dica 5 tem palavra do título']],
  ];
  for (const [nome, dicas, esperado] of casos) {
    const r = validarFila(com(dicas), { modo: 'parcial' });
    assert.equal(r.ok, false, nome);
    assert.deepEqual(r.erros, esperado, nome);
    for (const e of r.erros) {
      assert.ok(/^dia 1: /.test(e), nome);
      for (const d of Array.isArray(dicas) ? dicas : []) if (typeof d === 'string' && d.length > 9) assert.ok(!e.includes(d), nome);
      assert.ok(!/orquídea|orquidea/i.test(e), nome);
    }
  }
  // No dia 3, a palavra comum do título ("do") pode aparecer na dica; a palavra que não é comum, não.
  assert.deepEqual(validarFila(com(dias[2].dicas.map((d, i) => (i === 0 ? 'Fala da comemoração do ano.' : d)), 2), { modo: 'parcial' }).erros, []);
  assert.deepEqual(validarFila(com(dias[2].dicas.map((d, i) => (i === 0 ? 'Fala da festa do ano.' : d)), 2), { modo: 'parcial' }).erros, ['dia 3: dica 1 tem palavra do título']);
  // Mais de um problema no mesmo dia: cada um vira uma mensagem com o dia e o número da dica.
  const dois = validarFila(com(trocar(1, 'curta').map((d, i) => (i === 2 ? 'Lembra a orquídea.' : d))), { modo: 'parcial' });
  assert.deepEqual(dois.erros, [forma(1), 'dia 1: dica 3 tem palavra do título']);
  // Pontuação comum é aceita, inclusive aspas, travessão, moeda e porcentagem.
  const pontuada = ['Tem “aspas”, (parênteses) e «setas»; 50% — ou R$ 5 & 5€.', "Isso é l'exemplo: 3/4 + 1°!", 'Número 2024 – um ano, dizem?', 'Ela disse: "oi" ‘assim’ ª º.', 'Frase com hífen-composto aqui.'];
  assert.deepEqual(validarFila(com(pontuada), { modo: 'parcial' }), { ok: true, erros: [] });
  // Abreviações e números com ponto não são link.
  const comPonto = ['Era o ano 300 a.C. no mundo', 'Viveu até o séc. 5 d.C., segundo a lenda', 'Tem cerca de 3.5 metros de altura', 'Cresceu 10.5% em um ano', 'Nasceu em S.Paulo e viveu lá', 'Visitou o Jr. da Silva em casa'];
  for (const dica of comPonto) assert.deepEqual(validarFila(com(trocar(4, dica)), { modo: 'parcial' }), { ok: true, erros: [] }, dica);
  // O número do título também conta como palavra do título (dia 2 do exemplo, sem dicas no arquivo).
  const doDia2 = ['Fala de um café forte e rápido.', 'Tem a ver com bebidas.', 'Surgiu depois de 1900.', 'Aparece em cafeterias antigas.', 'Dura 12 minutos no preparo.'];
  assert.deepEqual(validarFila(com(doDia2, 1), { modo: 'parcial' }).erros, ['dia 2: dica 5 tem palavra do título']);
  assert.deepEqual(validarFila(com(doDia2.map((d, i) => (i === 4 ? 'Dura poucos minutos no preparo.' : d)), 1), { modo: 'parcial' }).erros, []);
  // O estrutural: problemasDasDicas traz número e motivo para o gancho.
  assert.deepEqual(problemasDasDicas(trocar(4, 'tem a ver com PLANTAS!'), dias[0].titulo), [{ numero: 4, motivo: 'repete', outra: 1 }]);
  assert.deepEqual(problemasDasDicas(undefined, dias[0].titulo), [{ numero: null, motivo: 'lista' }]);
});

test('a fila cifrada de 30 dias decifra com a chave e só com ela (chave temporária do teste)', () => {
  const fila = {
    ...EXEMPLO.fila, rascunho: false, dias: Array.from({ length: 30 }, (_, i) => ({ ...dias[i % 3], dia: i + 1, pagina: `${dias[i % 3].pagina} ${i}` })),
  };
  assert.equal(validarFila(fila, { modo: 'final' }).ok, true);
  const chave = gerarChave();
  const cifra = cifrar(JSON.stringify(fila), chave, aadDaFila('tarja-preta'));
  assert.deepEqual(JSON.parse(decifrar(cifra, chave, aadDaFila('tarja-preta'))), fila);
  assert.equal(aadDaFila('tarja-preta'), 'tarja-preta:fila:v1');
  assert.throws(() => decifrar(cifra, gerarChave(), aadDaFila('tarja-preta')));
  assert.throws(() => decifrar(cifra, chave, aadDaFila('panelinhas')));
});

// ---------- Partida pelo handler real, em ensaio ----------

function montarHandler(agora = AGORA) {
  const redis = redisContador();
  const handler = criarHandlerJogos({
    redis, env: ENV, agora, fetchFn: turnstileFalso().fetchFn, diario: { jogos: { 'tarja-preta': DEFINICAO }, estreia: null },
  });
  return { redis, handler };
}
const pedir = (handler, args) => chamar(handler, { jogo: 'tarja-preta', ...args });
const registro = (handler, cookie, jogadas, turnstile = 't') => pedir(handler, { method: 'POST', rota: 'resultado', cookie, body: { dia: HOJE, jogadas, turnstile } });

async function desafio(handler) {
  const res = await pedir(handler, { rota: 'desafio', query: { dia: HOJE } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.ensaio.conteudo, 'exemplo');
  return { res, conteudo: res.corpo.conteudo };
}
/** No ensaio, o dia 2 do exemplo (sem dicas) cai um dia antes do HOJE dos testes. */
const DIA_SEM_DICAS = { dia: '2026-12-04', agora: Date.parse('2026-12-04T15:00:00Z') };
/** 400 palpites distintos de 24 letras, nenhum do título nem comum. */
const quatrocentos = Array.from({ length: 400 }, (_, i) => `x${String(i).padStart(23, 'q')}`);

test('GET desafio em ensaio entrega título, partes, página, revisão, data e, se o dia tiver, as dicas do exemplo', async () => {
  const { handler } = montarHandler();
  const { conteudo } = await desafio(handler);
  assert.deepEqual(Object.keys(conteudo), ['titulo', 'partes', 'pagina', 'revid', 'dataRevisao', 'dicas']);
  assert.deepEqual(conteudo.dicas, dias[2].dicas, 'o dia de hoje no ensaio é o 3');
  assert.ok(conteudo.pagina.startsWith('Exemplo inventado'));
  assert.equal(conteudo.partes.length % 2, 1);
  // Um dia antes, o ensaio cai no dia 2 do exemplo, que não tem dicas.
  const outro = montarHandler(DIA_SEM_DICAS.agora);
  const sem = await pedir(outro.handler, { rota: 'desafio', query: { dia: DIA_SEM_DICAS.dia } });
  assert.equal(sem.statusCode, 200, sem.texto);
  assert.deepEqual(Object.keys(sem.corpo.conteudo), ['titulo', 'partes', 'pagina', 'revid', 'dataRevisao']);
});

test('vitória e desistência dão 200 com o código da faixa; a distribuição conta uma vez', async () => {
  const { handler } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const cookie = cookieDe(d);
  const titulo = [...indiceDoConteudo(conteudo).doTitulo];
  const ok = await registro(handler, cookie, ['qxa', 'qxb', ...titulo]);
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.corpo.codigo, '0');
  assert.deepEqual(refazerPartida(REGRAS, conteudo, ['qxa', 'qxb', ...titulo]), { codigo: '0', valor: 2 + titulo.length });

  const outra = montarHandler();
  const { res: d2 } = await desafio(outra.handler);
  const desistiu = await registro(outra.handler, cookieDe(d2), ['qxa', { desistir: true }]);
  assert.equal(desistiu.statusCode, 200);
  assert.equal(desistiu.corpo.codigo, '14');
});

test('vitória com 2 dicas dá 200 e o valor é palpites + 5 por dica', async () => {
  const { handler } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const titulo = [...indiceDoConteudo(conteudo).doTitulo];
  const jogadas = ['qxa', { dica: true }, 'qxb', { dica: true }, ...titulo];
  const esperado = 2 + titulo.length + 2 * CUSTO_DICA;
  assert.deepEqual(refazerPartida(REGRAS, conteudo, jogadas), { codigo: codigoDaFaixa(LIMITES, esperado), valor: esperado });
  const r = await registro(handler, cookieDe(d), jogadas);
  assert.equal(r.statusCode, 200, r.texto);
  assert.equal(r.corpo.codigo, codigoDaFaixa(LIMITES, esperado));
});

test('dica impossível dá 400 resultado_invalido sem tocar o Redis: dia sem dicas, 6ª dica, contagem 395 e forma errada', async () => {
  const { handler, redis } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const cookie = cookieDe(d);
  const antes = redis.comandos;
  const cinco = Array.from({ length: 5 }, () => ({ dica: true }));
  for (const jogadas of [
    [...cinco, { dica: true }, { desistir: true }],
    [...quatrocentos.slice(0, 395), { dica: true }, { desistir: true }],
    [{ dica: false }, { desistir: true }], [{ dica: 1 }, { desistir: true }], [{ dica: 'true' }, { desistir: true }],
    [{ dica: true, x: 1 }, { desistir: true }], [[{ dica: true }], { desistir: true }],
  ]) {
    const r = await registro(handler, cookie, jogadas);
    assert.equal(r.statusCode, 400, JSON.stringify(jogadas).slice(0, 60));
    assert.equal(r.corpo.codigo, 'resultado_invalido');
  }
  // As mesmas regras valem sem passar pelo handler.
  assert.equal(refazerPartida(REGRAS, { ...conteudo, dicas: undefined }, [{ dica: true }, { desistir: true }]), null);
  assert.equal(refazerPartida(REGRAS, conteudo, [...cinco, { desistir: true }]).valor, VALOR_NAO_REVELOU);
  assert.equal(redis.comandos, antes, '0 comandos nos registros ilegais');

  // Dia sem dicas (o dia 2 do exemplo): a dica é recusada e nada é contado.
  const outro = montarHandler(DIA_SEM_DICAS.agora);
  const dSem = await pedir(outro.handler, { rota: 'desafio', query: { dia: DIA_SEM_DICAS.dia } });
  assert.equal(dSem.statusCode, 200, dSem.texto);
  const antesSem = outro.redis.comandos;
  const semDicas = await pedir(outro.handler, {
    method: 'POST', rota: 'resultado', cookie: cookieDe(dSem), body: { dia: DIA_SEM_DICAS.dia, jogadas: [{ dica: true }, { desistir: true }], turnstile: 't' },
  });
  assert.equal(semDicas.statusCode, 400);
  assert.equal(semDicas.corpo.codigo, 'resultado_invalido');
  assert.equal(outro.redis.comandos, antesSem);
  const controle = await pedir(outro.handler, {
    method: 'POST', rota: 'resultado', cookie: cookieDe(dSem), body: { dia: DIA_SEM_DICAS.dia, jogadas: ['qxa', { desistir: true }], turnstile: 't' },
  });
  assert.equal(controle.statusCode, 200, 'o mesmo dia aceita o registro sem dica');
});

test('375 palpites de 24 letras e 5 dicas com um token de 2.048 caracteres dão 200 e cabem nos 16 KB', async () => {
  const { handler } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const jogadas = [...quatrocentos.slice(0, 100), ...Array.from({ length: 5 }, () => ({ dica: true })), ...quatrocentos.slice(100, 375)];
  const corpo = JSON.stringify({ dia: HOJE, jogadas, turnstile: 't'.repeat(2048) });
  assert.ok(Buffer.byteLength(corpo) < 12.9 * 1000, `${Buffer.byteLength(corpo)} bytes`);
  assert.deepEqual(refazerPartida(REGRAS, conteudo, jogadas), { codigo: '14', valor: VALOR_NAO_REVELOU }, '375 + 25 = 400: o teto');
  assert.equal(contagem({ palpites: jogadas.filter((j) => typeof j === 'string'), dicas: 5 }), 400);
  const r = await registro(handler, cookieDe(d), jogadas, 't'.repeat(2048));
  assert.equal(r.statusCode, 200, r.texto);
  assert.equal(r.corpo.codigo, '14');
});

test('400 palpites com um token do Turnstile de 2.048 caracteres dão 200 e cabem nos 16 KB da base', async () => {
  const { handler } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const corpo = JSON.stringify({ dia: HOJE, jogadas: quatrocentos, turnstile: 't'.repeat(2048) });
  assert.ok(Buffer.byteLength(corpo) < 16 * 1024, `${Buffer.byteLength(corpo)} bytes`);
  assert.deepEqual(refazerPartida(REGRAS, conteudo, quatrocentos), { codigo: '14', valor: VALOR_NAO_REVELOU });
  const r = await registro(handler, cookieDe(d), quatrocentos, 't'.repeat(2048));
  assert.equal(r.statusCode, 200, r.texto);
  assert.equal(r.corpo.codigo, '14');
});

test('registro ilegal dá 400 resultado_invalido sem tocar o Redis', async () => {
  const { handler, redis } = montarHandler();
  const { res: d, conteudo } = await desafio(handler);
  const cookie = cookieDe(d);
  const titulo = [...indiceDoConteudo(conteudo).doTitulo];
  const antes = redis.comandos;
  for (const jogadas of [
    [], ['qxa'], ['de', { desistir: true }], ['qxa', 'qxa', { desistir: true }], ['Qxa', { desistir: true }], ['qxa b', { desistir: true }],
    [{ desistir: true }, 'qxa'], [{ desistir: true, x: 1 }], [...quatrocentos, 'extra'], [...quatrocentos.slice(0, 399), { desistir: true }, { desistir: true }],
    [...titulo, 'qxa'], [5], [null], ['x'.repeat(25), { desistir: true }],
  ]) {
    const r = await registro(handler, cookie, jogadas);
    assert.equal(r.statusCode, 400, JSON.stringify(jogadas).slice(0, 60));
    assert.equal(r.corpo.codigo, 'resultado_invalido');
  }
  assert.equal(redis.comandos, antes, '0 comandos nos registros ilegais');
});

test('o log do servidor não traz título, trecho nem dica', () => {
  const todos = [...dias.flatMap((d) => [...palavrasDe(d.titulo), d.pagina, ...(d.dicas ?? [])])].filter((p) => p.length > 4);
  for (const linha of logs.linhas) for (const t of todos) assert.ok(!linha.includes(t), 'log com conteúdo');
});
