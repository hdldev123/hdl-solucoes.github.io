import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { executar, lerArgs } from './fila.mjs';

const AGORA = new Date('2026-12-04T12:00:00Z');
const RAIZ = resolve(import.meta.dirname, '../..');

const modulo = (slug, totalDias, inicio) => ({
  versao: 1, formato: 'cifrado', jogo: slug, inicio, geradoEm: AGORA.toISOString(), totalDias,
  cifra: { iv: Buffer.alloc(12).toString('base64'), tag: Buffer.alloc(16).toString('base64'), dados: Buffer.from('x').toString('base64') },
});

function registro() {
  const logs = [];
  return { logs, log: (m) => logs.push(m), texto: () => logs.join('\n') };
}

test('lerArgs separa o jogo, as opções do despachante e as do jogo', () => {
  assert.deepEqual(lerArgs(['primeiro-acorde', '--verificar']), { slug: 'primeiro-acorde', gerarChave: false, verificarTodas: false, resto: ['--verificar'] });
  assert.deepEqual(lerArgs(['--gerar-chave']), { slug: null, gerarChave: true, verificarTodas: false, resto: [] });
  assert.deepEqual(lerArgs(['--verificar-todas']), { slug: null, gerarChave: false, verificarTodas: true, resto: [] });
  assert.deepEqual(lerArgs(['panelinhas', '--csv=a.csv', '--rascunho']).resto, ['--csv=a.csv', '--rascunho']);
});

test('chama executar(argv, deps) do script do jogo com o resto dos argumentos', async () => {
  const chamadas = [];
  const carregar = async (slug) => ({ executar: async (argv, deps) => { chamadas.push({ slug, argv, deps }); return 7; } });
  const depsDoJogo = { marca: 1 };
  assert.equal(await executar(['panelinhas', '--rascunho', '--csv=x.csv'], { carregar, depsDoJogo, log: () => {} }), 7);
  assert.deepEqual(chamadas, [{ slug: 'panelinhas', argv: ['--rascunho', '--csv=x.csv'], deps: depsDoJogo }]);
});

test('o Primeiro Acorde recebe tudo, inclusive --gerar-chave (chave própria)', async () => {
  const chamadas = [];
  const carregar = async () => ({ executar: async (argv) => { chamadas.push(argv); return 0; } });
  await executar(['primeiro-acorde', '--verificar'], { carregar, log: () => {} });
  await executar(['primeiro-acorde', '--gerar-chave'], { carregar, log: () => {} });
  assert.deepEqual(chamadas, [['--verificar'], ['--gerar-chave']]);
});

test('jogo desconhecido, sem jogo e jogo sem script de fila', async () => {
  const r = registro();
  assert.equal(await executar(['nao-existe'], { log: r.log }), 1);
  assert.match(r.texto(), /Jogo desconhecido: nao-existe.*primeiro-acorde, panelinhas/);
  const s = registro();
  assert.equal(await executar([], { log: s.log }), 1);
  assert.match(s.texto(), /Uso: npm run jogos:fila/);
  const t = registro();
  assert.equal(await executar(['coroas'], { carregar: async () => null, log: t.log }), 1);
  assert.match(t.texto(), /coroas ainda não tem script de fila/);
});

test('--gerar-chave grava JOGOS_CHAVE_FILAS no .env.local sem imprimir o valor', async () => {
  const pasta = await mkdtemp(join(tmpdir(), 'jogos-fila-'));
  try {
    const arquivoEnv = join(pasta, '.env.local');
    const r = registro();
    const deps = {
      arquivoEnv,
      lerOpcional: async (p) => { try { return await readFile(p, 'utf8'); } catch { return null; } },
      acrescentar: async (p, t) => appendFile(p, t, 'utf8'),
      log: r.log,
    };
    assert.equal(await executar(['--gerar-chave'], deps), 0);
    const m = /^JOGOS_CHAVE_FILAS=(.+)\n$/.exec(await readFile(arquivoEnv, 'utf8'));
    assert.ok(m);
    assert.equal(Buffer.from(m[1], 'base64').length, 32);
    assert.ok(!r.texto().includes(m[1]));
    assert.equal(await executar(['--gerar-chave'], deps), 1, 'recusa se já existe');
    assert.ok(!r.texto().includes(m[1]));
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
});

test('--verificar-todas mostra só sigla, dias e situação, e sai com 1 se alguma fila acaba logo', async () => {
  const modulos = {
    'api/_lib/jogos/panelinhas/fila.gerada.js': modulo('panelinhas', 30, '2026-12-04'),
    'api/_lib/jogos/emojionario/fila.gerada.js': modulo('emojionario', 20, null),
    'api/_lib/jogos/primeiro-acorde/fila.gerada.js': modulo('primeiro-acorde', 30, '2026-12-01'),
  };
  const lerModulo = async (p) => modulos[p] ?? null;
  const r = registro();
  assert.equal(await executar(['--verificar-todas'], { lerModulo, agora: AGORA, estreia: null, log: r.log }), 0);
  assert.match(r.texto(), /^pn {2}30 dias {2}restam 29 {2}em curso$/m);
  assert.match(r.texto(), /^em {2}20 dias {2}restam - {2}sem data de início$/m);
  assert.match(r.texto(), /^qc {2}sem fila$/m);
  assert.match(r.texto(), /^pa {2}30 dias {2}restam 26 {2}em curso$/m);

  // A estreia conjunta vale para os jogos com inicio null; fila curta que já começou dispara o alerta.
  const s = registro();
  assert.equal(await executar(['--verificar-todas'], { lerModulo, agora: AGORA, estreia: '2026-11-20', log: s.log }), 1);
  assert.match(s.texto(), /^em {2}20 dias {2}restam 5 {2}ACABA EM 7 DIAS OU MENOS$/m);

  // Fila encerrada e módulo inválido também alertam.
  const t = registro();
  const ruim = async (p) => (p.includes('panelinhas') ? { versao: 2 } : null);
  assert.equal(await executar(['--verificar-todas'], { lerModulo: ruim, agora: AGORA, estreia: null, log: t.log }), 1);
  assert.match(t.texto(), /^pn {2}módulo inválido$/m);
});

test('de verdade: --verificar-todas roda no repositório e só imprime sigla, contagens e situação', () => {
  // Processo filho sem JOGOS_CHAVE_FILAS: não depende de segredo nem de rede.
  // Sai 0 ou 1: uma fila real com 7 dias ou menos (ou encerrada) é alerta legítimo e muda com o relógio.
  // O teste só confere o formato das linhas, nunca o resultado do dia.
  let saida;
  let codigo = 0;
  try {
    saida = execFileSync(process.execPath, ['scripts/jogos/fila.mjs', '--verificar-todas'], {
      cwd: RAIZ, encoding: 'utf8', env: { ...process.env, JOGOS_CHAVE_FILAS: '' }, stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (erro) {
    codigo = erro.status;
    saida = erro.stdout;
  }
  assert.ok(codigo === 0 || codigo === 1, `saída inesperada: ${codigo}`);
  const linhas = saida.replace(/\r/g, '').trim().split('\n');
  assert.equal(linhas.length, 9, 'um por jogo diário e o Primeiro Acorde');
  for (const l of linhas) assert.match(l, /^(pn|em|qc|rc|cr|tp|cm|tm|pa) {2}(sem fila|módulo inválido|\d+ dias {2}restam .+)$/);
});

test('o comando do Primeiro Acorde pelo despachante faz o mesmo que o comando antigo', () => {
  // Sem chave: as duas formas respondem a mesma mensagem do script do PA, sem tocar em rede.
  const rodar = (args) => {
    try {
      return execFileSync(process.execPath, args, {
        cwd: RAIZ, encoding: 'utf8', env: { ...process.env, PRIMEIRO_ACORDE_CHAVE: '' }, stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (erro) {
      return `${erro.stdout}${erro.stderr}|saida=${erro.status}`;
    }
  };
  const novo = rodar(['scripts/jogos/fila.mjs', 'primeiro-acorde', '--verificar']);
  const antigo = rodar(['scripts/jogos/primeiro-acorde/fila.mjs', '--verificar']);
  assert.equal(novo, antigo);
  assert.match(novo, /PRIMEIRO_ACORDE_CHAVE ausente ou inválida/);
  assert.match(novo, /saida=1/);
});
