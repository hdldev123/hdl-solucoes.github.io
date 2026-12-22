// Monta o Reel (MP4 1080x1920) de uma notícia a partir dos slides do carrossel, com narração
// opcional (Gemini TTS). Sem narração, usa durações fixas e trilha silenciosa. Usa o ffmpeg do PATH.
import { spawn } from 'node:child_process';
import { writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { CORES } from '../../api/_lib/instagram-base.js';

const TAXA_PCM = 24000;
const BYTES_AMOSTRA = 2;
const DURACAO_CAPA = 3.5;
const DURACAO_PADRAO = 4.5;
const DURACAO_MINIMA = 2.5;
const FOLGA_FALA = 0.5;
const DURACAO_MUDO = 3;
const TEXTO_CTA = 'A notícia completa está no link da bio do Caderno HDL.';

const limpar = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
const comPonto = (t) => (/[.!?…]$/.test(t) ? t : `${t}.`);
const fmt = (n) => Number(n.toFixed(3)).toString();

/** Narração de cada slide (alinhada a `slides`); string vazia = slide sem fala. */
export function roteiroReel(post, slides) {
  return (slides || []).map((s) => {
    if (s.tipo === 'capa') return limpar(post?.gancho || post?.titulo);
    if (s.tipo === 'manchete') return limpar(s.subtitulo);
    if (s.tipo === 'pontos') {
      const pontos = (s.pontos || []).map(limpar).filter(Boolean).map((p) => p.replace(/[.\s]+$/, ''));
      return pontos.length ? comPonto(pontos.join('. ')) : '';
    }
    if (s.tipo === 'cta') return TEXTO_CTA;
    return '';
  });
}

export function executarProcesso(cmd, args) {
  return new Promise((resolve, reject) => {
    const filho = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let erro = '';
    filho.stderr.on('data', (d) => { erro = (erro + d).slice(-4000); });
    filho.on('error', (e) => reject(new Error(`Não foi possível executar ${cmd}: ${e.message}`)));
    filho.on('close', (codigo) => {
      if (codigo === 0) resolve();
      else reject(new Error(`${cmd} saiu com código ${codigo}: ${erro.slice(-800)}`));
    });
  });
}

async function narrar(textos, gerarFala, env) {
  if (typeof gerarFala !== 'function' || !env?.GEMINI_API_KEY) return null;
  try {
    const falas = [];
    for (const texto of textos) {
      if (!texto) { falas.push(null); continue; }
      const pcm = await gerarFala(texto, { env });
      if (!pcm?.length) throw new Error('fala vazia');
      falas.push(pcm);
    }
    return falas.some(Boolean) ? falas : null;
  } catch {
    return null;
  }
}

export async function gerarReel(post, {
  renderizarSlide, descreverSlides, gerarFala, ffmpeg = 'ffmpeg', dir, executar = executarProcesso, env = process.env,
} = {}) {
  const slides = descreverSlides(post);
  const arquivosSlide = [];
  for (let n = 0; n < slides.length; n++) {
    const arquivo = path.join(dir, `slide-${n}.jpg`);
    await writeFile(arquivo, await renderizarSlide(post, n + 1));
    arquivosSlide.push(arquivo);
  }

  const falas = await narrar(roteiroReel(post, slides), gerarFala, env);
  const narrado = Boolean(falas);
  const duracoes = slides.map((s, n) => {
    if (!narrado) return s.tipo === 'capa' ? DURACAO_CAPA : DURACAO_PADRAO;
    if (!falas[n]) return DURACAO_MUDO;
    return Math.max(DURACAO_MINIMA, falas[n].length / (TAXA_PCM * BYTES_AMOSTRA) + FOLGA_FALA);
  });
  const total = duracoes.reduce((a, b) => a + b, 0);

  const audio = path.join(dir, 'audio.wav');
  const argsAudio = ['-y', '-hide_banner', '-loglevel', 'error'];
  if (narrado) {
    const partes = [];
    const filtros = [];
    let entradas = 0;
    for (let n = 0; n < slides.length; n++) {
      if (falas[n]) {
        const pcm = path.join(dir, `fala-${n}.pcm`);
        await writeFile(pcm, falas[n]);
        argsAudio.push('-f', 's16le', '-ar', String(TAXA_PCM), '-ac', '1', '-i', pcm);
        filtros.push(`[${entradas}:a]aresample=48000,aformat=channel_layouts=stereo,apad=whole_dur=${fmt(duracoes[n])},atrim=0:${fmt(duracoes[n])}[a${n}]`);
        entradas++;
      } else {
        filtros.push(`anullsrc=r=48000:cl=stereo:d=${fmt(duracoes[n])}[a${n}]`);
      }
      partes.push(`[a${n}]`);
    }
    filtros.push(`${partes.join('')}concat=n=${slides.length}:v=0:a=1[aout]`);
    argsAudio.push('-filter_complex', filtros.join(';'), '-map', '[aout]', '-ar', '48000', audio);
  } else {
    argsAudio.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', fmt(total), audio);
  }
  await executar(ffmpeg, argsAudio);

  const saida = path.join(dir, 'reel.mp4');
  const creme = `0x${CORES.creme.replace('#', '')}`;
  const argsVideo = ['-y', '-hide_banner', '-loglevel', 'error'];
  arquivosSlide.forEach((arquivo, n) => argsVideo.push('-loop', '1', '-t', fmt(duracoes[n]), '-i', arquivo));
  argsVideo.push('-i', audio);
  const filtrosVideo = slides.map((_, n) => `[${n}:v]scale=1080:1350,pad=1080:1920:0:285:color=${creme},setsar=1,fps=30,format=yuv420p[v${n}]`);
  filtrosVideo.push(`${slides.map((_, n) => `[v${n}]`).join('')}concat=n=${slides.length}:v=1:a=0[vout]`);
  argsVideo.push(
    '-filter_complex', filtrosVideo.join(';'),
    '-map', '[vout]', '-map', `${slides.length}:a`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-r', '30',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-movflags', '+faststart', '-shortest', saida,
  );
  await executar(ffmpeg, argsVideo);

  await stat(saida);
  return { arquivo: saida, duracao: Number(total.toFixed(3)), narrado };
}
