// Consistência das 8 vagas dos jogos diários (docs/jogos/diario/PLANO.md, seção 4.9 e T8): meta.pronto (cliente),
// REGRAS, definição do servidor, PAGINAS_DIARIAS, hub e README de docs/jogos/<slug>/ andam sempre juntos.
// Vale também depois que cada jogo ficar pronto: o teste só exige que as peças concordem entre si.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JOGOS_DIARIOS, SLUGS_DIARIOS, GRUPOS, rotaDoJogo, chaveLocal } from '../../src/jogos/diario/contrato.js';
import { JOGOS, JOGOS_PRONTOS } from '../../src/jogos/registro.js';
import { PAGINAS_DIARIAS, PAGINAS_JOGOS } from '../../scripts/jogos/paginas.mjs';
import { DEFINICOES_DIARIAS, rotasDosJogosDiarios } from '../_lib/jogos/diario/registro.js';
import { validarDefinicao } from '../_lib/jogos/diario/definicao.js';
import { criarHandlerJogos } from '../_lib/jogos/rotas.js';
import { META as META_PANELINHAS } from '../../src/jogos/panelinhas/meta.js';
import { META as META_EMOJIONARIO } from '../../src/jogos/emojionario/meta.js';
import { META as META_QUANTO_CUSTAVA } from '../../src/jogos/quanto-custava/meta.js';
import { META as META_RUMO_CERTO } from '../../src/jogos/rumo-certo/meta.js';
import { META as META_COROAS } from '../../src/jogos/coroas/meta.js';
import { META as META_TARJA_PRETA } from '../../src/jogos/tarja-preta/meta.js';
import { META as META_COLMEIA } from '../../src/jogos/colmeia/meta.js';
import { META as META_TERMOMETRO } from '../../src/jogos/termometro/meta.js';
import { REGRAS as REGRAS_PANELINHAS } from '../../src/jogos/panelinhas/regras.js';
import { REGRAS as REGRAS_EMOJIONARIO } from '../../src/jogos/emojionario/regras.js';
import { REGRAS as REGRAS_QUANTO_CUSTAVA } from '../../src/jogos/quanto-custava/regras.js';
import { REGRAS as REGRAS_RUMO_CERTO } from '../../src/jogos/rumo-certo/regras.js';
import { REGRAS as REGRAS_COROAS } from '../../src/jogos/coroas/regras.js';
import { REGRAS as REGRAS_TARJA_PRETA } from '../../src/jogos/tarja-preta/regras.js';
import { REGRAS as REGRAS_COLMEIA } from '../../src/jogos/colmeia/regras.js';
import { REGRAS as REGRAS_TERMOMETRO } from '../../src/jogos/termometro/regras.js';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const ler = (caminho) => readFileSync(join(RAIZ, caminho), 'utf8');

const METAS = {
  panelinhas: META_PANELINHAS, emojionario: META_EMOJIONARIO, 'quanto-custava': META_QUANTO_CUSTAVA, 'rumo-certo': META_RUMO_CERTO,
  coroas: META_COROAS, 'tarja-preta': META_TARJA_PRETA, colmeia: META_COLMEIA, termometro: META_TERMOMETRO,
};
const REGRAS = {
  panelinhas: REGRAS_PANELINHAS, emojionario: REGRAS_EMOJIONARIO, 'quanto-custava': REGRAS_QUANTO_CUSTAVA, 'rumo-certo': REGRAS_RUMO_CERTO,
  coroas: REGRAS_COROAS, 'tarja-preta': REGRAS_TARJA_PRETA, colmeia: REGRAS_COLMEIA, termometro: REGRAS_TERMOMETRO,
};
// Tabela da seção 4.2 do plano: sigla, título, grupo, ícone, onda e ADR reservada de cada vaga.
const VAGAS = {
  panelinhas: { sigla: 'pn', titulo: 'Panelinhas', grupo: 'palavras', icone: 'LayoutGrid', onda: 1, adr: '004' },
  emojionario: { sigla: 'em', titulo: 'Emojionário', grupo: 'brasil', icone: 'Smile', onda: 1, adr: '005' },
  'quanto-custava': { sigla: 'qc', titulo: 'Quanto Custava?', grupo: 'brasil', icone: 'Coins', onda: 1, adr: '006' },
  'rumo-certo': { sigla: 'rc', titulo: 'Rumo Certo', grupo: 'brasil', icone: 'Compass', onda: 2, adr: '007' },
  coroas: { sigla: 'cr', titulo: 'Coroas', grupo: 'logica', icone: 'Crown', onda: 2, adr: '008' },
  'tarja-preta': { sigla: 'tp', titulo: 'Tarja Preta', grupo: 'palavras', icone: 'EyeOff', onda: 2, adr: '009' },
  colmeia: { sigla: 'cm', titulo: 'Colmeia', grupo: 'palavras', icone: 'Hexagon', onda: 3, adr: '010' },
  termometro: { sigla: 'tm', titulo: 'Termômetro', grupo: 'palavras', icone: 'Thermometer', onda: 3, adr: '011' },
};

test('o contrato tem exatamente as 8 vagas do plano, com siglas únicas e as do plano', () => {
  assert.deepEqual([...SLUGS_DIARIOS].sort(), Object.keys(VAGAS).sort());
  for (const [slug, v] of Object.entries(VAGAS)) assert.equal(JOGOS_DIARIOS[slug], v.sigla, slug);
  assert.equal(new Set(Object.values(JOGOS_DIARIOS)).size, 8);
  // Siglas que já existem no Redis e no aparelho não podem ser reaproveitadas.
  for (const reservada of ['ddo', 'pa']) assert.equal(Object.values(JOGOS_DIARIOS).includes(reservada), false);
  assert.deepEqual(GRUPOS.map((g) => g.id), ['musica', 'palavras', 'brasil', 'logica']);
});

for (const slug of SLUGS_DIARIOS) {
  const vaga = VAGAS[slug];

  test(`vaga ${slug}: meta.js, regras, definição do servidor, páginas e hub concordam sobre estar pronta`, () => {
    const meta = METAS[slug];
    const regras = REGRAS[slug];
    const def = DEFINICOES_DIARIAS[slug];
    const pronto = meta.pronto === true;
    assert.equal(typeof meta.pronto, 'boolean');
    assert.equal(regras !== null, pronto, 'REGRAS só existe com meta.pronto');
    assert.equal(def !== null, pronto, 'a definição do servidor só existe com meta.pronto');
    assert.equal(PAGINAS_DIARIAS.some((p) => p.rota === rotaDoJogo(slug)), pronto, 'PAGINAS_DIARIAS só traz as prontas');
    assert.equal(JOGOS_PRONTOS.some((j) => j.slug === slug), pronto);
    const noHub = JOGOS.find((j) => j.slug === slug);
    assert.equal(noHub.status, pronto ? 'disponivel' : 'em-breve');
    assert.equal(noHub.pronto, pronto);
    assert.equal(rotasDosJogosDiarios()[slug] !== undefined, pronto, 'só o jogo pronto tem rotas');
  });

  test(`vaga ${slug}: meta.js traz slug, título, grupo e ícone do plano`, () => {
    const meta = METAS[slug];
    assert.equal(meta.slug, slug);
    assert.equal(meta.titulo, vaga.titulo);
    assert.equal(meta.grupo, vaga.grupo);
    assert.equal(meta.icone, vaga.icone);
    assert.ok(GRUPOS.some((g) => g.id === meta.grupo));
    assert.equal(typeof meta.resumo, 'string');
    if (meta.pronto) assert.ok(meta.resumo.trim().length > 0, 'jogo pronto precisa de resumo no hub');
    assert.ok(Object.isFrozen(meta), 'meta.js é congelado');
  });

  test(`vaga ${slug}: o hub traz rota, grupo, histórico do aparelho e flags dos jogos diários`, () => {
    const noHub = JOGOS.filter((j) => j.slug === slug);
    assert.equal(noHub.length, 1);
    const [j] = noHub;
    assert.equal(j.rota, `/jogos/${slug}/`);
    assert.equal(j.grupo, vaga.grupo);
    assert.equal(j.icone, vaga.icone);
    assert.equal(j.diario, true);
    assert.equal(j.estreiaConjunta, true);
    assert.equal(j.chaveHistorico, chaveLocal(vaga.sigla, 'historico'));
    assert.equal(j.chaveHistorico, `hdl-jogos:${vaga.sigla}:historico`);
  });

  test(`vaga ${slug}: quando pronto, a definição é válida, usa as mesmas regras do cliente e a comunidade fecha com elas`, (t) => {
    const def = DEFINICOES_DIARIAS[slug];
    if (!def) return t.skip('vaga ainda sem jogo');
    assert.deepEqual(validarDefinicao(def), { ok: true, erros: [] });
    assert.equal(def.slug, slug);
    assert.equal(def.regras, REGRAS[slug], 'servidor e cliente usam o mesmo objeto de regras');
    assert.equal(typeof def.regras.versao, 'number');
    assert.ok(Number.isInteger(def.regras.maxJogadas) && def.regras.maxJogadas >= 1);
    return undefined;
  });

  test(`vaga ${slug}: sem jogo pronto, a API responde jogo_invalido nas 3 rotas`, async (t) => {
    if (DEFINICOES_DIARIAS[slug]) return t.skip('o jogo já está pronto');
    const handler = criarHandlerJogos({ redis: null, env: { JOGOS_SEGREDO_SESSAO: 's' }, agora: Date.parse('2026-12-05T15:00:00Z') });
    for (const [metodo, rota] of [['GET', 'desafio'], ['POST', 'resultado'], ['GET', 'comunidade']]) {
      const res = { headers: {}, statusCode: 200, corpo: null };
      res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
      res.end = (s) => { res.corpo = s ? JSON.parse(s) : null; };
      await handler({
        method: metodo, url: `/api/jogos/${rota}?jogo=${slug}&dia=2026-12-05`, body: { dia: '2026-12-05', jogadas: [] },
        headers: { host: 'site.test', 'content-type': 'application/json' },
      }, res);
      assert.equal(res.statusCode, 400, `${metodo} ${rota}`);
      assert.equal(res.corpo.codigo, 'jogo_invalido');
    }
    return undefined;
  });

  test(`vaga ${slug}: arquivos da vaga existem e o README diz o mesmo que a meta`, () => {
    for (const arquivo of [
      `src/jogos/${slug}/meta.js`, `src/jogos/${slug}/regras.js`, `src/jogos/${slug}/Jogo.tsx`,
      `api/_lib/jogos/${slug}/jogo.js`, `docs/jogos/${slug}/README.md`,
    ]) assert.ok(existsSync(join(RAIZ, arquivo)), `falta ${arquivo}`);

    const readme = ler(`docs/jogos/${slug}/README.md`);
    assert.ok(readme.startsWith(`# ${vaga.titulo}`), 'o título do README é o do jogo');
    assert.ok(readme.includes(`\`${slug}\` e \`${vaga.sigla}\``), 'slug e sigla na tabela');
    assert.match(readme, new RegExp(`\\|\\s*Onda de entrega\\s*\\|\\s*${vaga.onda}\\s*\\|`));
    assert.ok(readme.includes(`\`${vaga.icone}\``), 'ícone do plano');
    assert.ok(readme.includes(`adr-${vaga.adr}-${slug}.md`), 'ADR reservada do plano');
    const reservada = /\*\*Status:\*\*\s*vaga reservada/i.test(readme);
    assert.equal(reservada, METAS[slug].pronto !== true, 'README diz "vaga reservada" se e só se meta.pronto for false');
  });

  test(`vaga ${slug}: o índice de docs/jogos/README.md aponta para a pasta do jogo`, () => {
    const indice = ler('docs/jogos/README.md');
    const linha = indice.split('\n').find((l) => l.includes(`\`${slug}\``) && l.includes(`${slug}/README.md`));
    assert.ok(linha, 'linha do índice');
    assert.ok(linha.includes(`\`${vaga.sigla}\``));
    assert.ok(linha.includes(`| ${vaga.adr} |`));
  });
}

test('o registro do servidor importa as 8 vagas com texto literal, na pasta de cada jogo', () => {
  const fonte = ler('api/_lib/jogos/diario/registro.js');
  for (const slug of SLUGS_DIARIOS) {
    assert.match(fonte, new RegExp(`^import \\w+ from '\\.\\./${slug}/jogo\\.js';$`, 'm'), slug);
    assert.ok(fonte.includes(`'${slug}'`) || fonte.includes(`${slug}:`), `${slug} no mapa`);
  }
  assert.deepEqual(Object.keys(DEFINICOES_DIARIAS), ['panelinhas', 'emojionario', 'quanto-custava', 'rumo-certo', 'coroas', 'tarja-preta', 'colmeia', 'termometro']);
  assert.ok(Object.isFrozen(DEFINICOES_DIARIAS));
});

test('o mapa de telas do cliente importa as 8 vagas com texto literal', () => {
  const fonte = ler('src/jogos/componentes.ts');
  for (const slug of SLUGS_DIARIOS) assert.ok(fonte.includes(`import('./${slug}/Jogo')`), slug);
  assert.equal((fonte.match(/lazy\(\(\) => import\(/g) ?? []).length, 8);
});

test('o hub traz Disco de Ouro e Primeiro Acorde sem mudança e fora da estreia conjunta, e os grupos na ordem do plano', () => {
  const antigos = JOGOS.filter((j) => !j.diario);
  assert.deepEqual(antigos.map((j) => j.slug), ['disco-de-ouro', 'primeiro-acorde']);
  for (const j of antigos) {
    assert.equal(j.estreiaConjunta, false);
    assert.equal(j.grupo, 'musica');
    assert.equal(j.pronto, true);
  }
  assert.equal(JOGOS.find((j) => j.slug === 'primeiro-acorde').chaveHistorico, 'hdl-jogos:pa:historico');
  assert.equal(JOGOS.length, 10);
  assert.equal(new Set(JOGOS.map((j) => j.slug)).size, 10);
  assert.equal(new Set(JOGOS.map((j) => j.rota)).size, 10);
  const ordemDosGrupos = [];
  for (const j of JOGOS) if (ordemDosGrupos.at(-1) !== j.grupo) ordemDosGrupos.push(j.grupo);
  assert.deepEqual(ordemDosGrupos, ['musica', 'palavras', 'brasil', 'logica'], 'jogos de um grupo ficam juntos, na ordem do plano');
});

test('as páginas estáticas: as 4 rotas antigas não mudam e as diárias são só as prontas, sem repetir rota', () => {
  assert.equal(PAGINAS_JOGOS.length, 4);
  const rotas = [...PAGINAS_JOGOS, ...PAGINAS_DIARIAS].map((p) => p.rota);
  assert.equal(new Set(rotas).size, rotas.length);
  assert.equal(PAGINAS_DIARIAS.length, SLUGS_DIARIOS.filter((s) => METAS[s].pronto).length);
  for (const p of PAGINAS_DIARIAS) assert.ok(p.titulo.includes('|'));
});
