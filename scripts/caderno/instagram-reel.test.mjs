import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, stat, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { roteiroReel, gerarReel } from './instagram-reel.mjs';

const post = { slug: 's', titulo: 'Título da notícia', gancho: 'Um gancho forte', pontosChave: ['a', 'b'] };
const slides = [
  { tipo: 'capa' },
  { tipo: 'manchete', titulo: 'T', subtitulo: '  Sub   título ' },
  { tipo: 'pontos', pontos: ['Primeiro ponto.', 'Segundo ponto'] },
  { tipo: 'cta' },
];

test('roteiroReel cobre todos os tipos de slide', () => {
  assert.deepEqual(roteiroReel(post, slides), [
    'Um gancho forte',
    'Sub título',
    'Primeiro ponto. Segundo ponto.',
    'A notícia completa está no link da bio do Caderno HDL.',
  ]);
});

test('roteiroReel: fallbacks de capa e manchete sem subtítulo', () => {
  const r = roteiroReel({ titulo: ' Só   título ' }, [{ tipo: 'capa' }, { tipo: 'manchete', titulo: 'x' }, { tipo: 'pontos', pontos: [] }]);
  assert.deepEqual(r, ['Só título', '', '']);
});

const descreverSlides = () => [{ tipo: 'capa' }, { tipo: 'pontos', pontos: ['um', 'dois'] }, { tipo: 'cta' }];
const renderizarSlide = async (p, n) => Buffer.from(`jpg${n}`);

function executarFalso() {
  const chamadas = [];
  const executar = async (cmd, args) => {
    chamadas.push({ cmd, args });
    const ultimo = args[args.length - 1];
    if (ultimo.endsWith('reel.mp4') || ultimo.endsWith('audio.wav')) await writeFile(ultimo, 'x');
  };
  return { chamadas, executar };
}

const pcmDe = (segundos) => Buffer.alloc(Math.round(segundos * 48000));

test('gerarReel narrado: durações vêm do tamanho do PCM', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'reel-'));
  const { chamadas, executar } = executarFalso();
  const tamanhos = [1, 4, 2];
  let i = 0;
  const gerarFala = async () => pcmDe(tamanhos[i++]);
  const r = await gerarReel({ slug: 's', titulo: 'T' }, { renderizarSlide, descreverSlides, gerarFala, dir, executar, env: { GEMINI_API_KEY: 'k' } });
  assert.equal(r.narrado, true);
  assert.equal(r.arquivo, path.join(dir, 'reel.mp4'));
  // 1+0.5 -> 2.5 (mínimo); 4+0.5; 2+0.5 -> 2.5
  assert.equal(r.duracao, 9.5);
  assert.equal(chamadas.length, 2);
  const [audio, video] = chamadas;
  assert.equal(audio.cmd, 'ffmpeg');
  assert.ok(audio.args.includes('s16le'));
  assert.equal(audio.args.filter((a) => a.endsWith('.pcm')).length, 3);
  assert.match(audio.args.join(' '), /apad=whole_dur=4.5/);
  assert.equal(video.args.filter((a) => a.endsWith('.jpg')).length, 3);
  assert.ok(video.args.includes('libx264') && video.args.includes('aac') && video.args.includes('-shortest'));
  assert.match(video.args.join(' '), /pad=1080:1920:0:285:color=0xF5F1E8/);
  // O renderizador conta os slides a partir de 1.
  assert.equal(await readFile(path.join(dir, 'slide-0.jpg'), 'utf8'), 'jpg1');
  assert.equal(await readFile(path.join(dir, 'slide-2.jpg'), 'utf8'), 'jpg3');
});

test('gerarReel: gerarFala que falha → sem narração e durações fixas', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'reel-'));
  const { chamadas, executar } = executarFalso();
  const gerarFala = async () => { throw new Error('cota'); };
  const r = await gerarReel({ slug: 's', titulo: 'T' }, { renderizarSlide, descreverSlides, gerarFala, dir, executar, env: { GEMINI_API_KEY: 'k' } });
  assert.equal(r.narrado, false);
  assert.equal(r.duracao, 3.5 + 4.5 + 4.5);
  assert.match(chamadas[0].args.join(' '), /anullsrc/);
});

test('gerarReel: sem GEMINI_API_KEY não chama gerarFala', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'reel-'));
  const { executar } = executarFalso();
  let chamou = false;
  const gerarFala = async () => { chamou = true; return pcmDe(1); };
  const r = await gerarReel({ slug: 's', titulo: 'T' }, { renderizarSlide, descreverSlides, gerarFala, dir, executar, env: {} });
  assert.equal(r.narrado, false);
  assert.equal(chamou, false);
});

const temFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;

test('gerarReel de verdade com ffmpeg', { skip: !temFfmpeg && 'ffmpeg indisponível', timeout: 120000 }, async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'reel-real-'));
  const jpg = path.join(dir, 'base.jpg');
  const g = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=1080x1350:rate=1', '-frames:v', '1', jpg]);
  assert.equal(g.status, 0);
  const bytes = await readFile(jpg);
  const gerarFala = async () => Buffer.alloc(48000 * 1.5);
  const r = await gerarReel({ slug: 's', titulo: 'T' }, {
    renderizarSlide: async () => bytes,
    descreverSlides: () => [{ tipo: 'capa' }, { tipo: 'cta' }],
    gerarFala, dir, env: { GEMINI_API_KEY: 'k' },
  });
  assert.equal(r.narrado, true);
  assert.ok((await stat(r.arquivo)).size > 10 * 1024);
});
