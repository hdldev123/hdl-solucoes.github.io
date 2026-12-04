import test from 'node:test';
import assert from 'node:assert/strict';
import { criarTocadorTrecho, ANTECIPACAO_S, LIMITE_CARREGAR_MS } from './trecho.js';

class AudioFalso extends EventTarget {
  constructor() {
    super();
    this.paused = true;
    this.muted = false;
    this.volume = 1;
    this.currentTime = 0;
    this.readyState = 4;
    this.src = '';
    this.preload = '';
    this.falhaPlay = null;
    this.plays = 0;
    this.pauses = 0;
    this.srcs = [];
  }
  play() {
    this.plays++;
    if (this.falhaPlay) {
      const e = new Error(this.falhaPlay);
      e.name = this.falhaPlay;
      return Promise.reject(e);
    }
    this.paused = false;
    return Promise.resolve();
  }
  pause() { this.pauses++; this.paused = true; }
  load() {}
  removeAttribute(n) { if (n === 'src') this.src = ''; }
  emitir(tipo) { this.dispatchEvent(new Event(tipo)); }
}

function montar() {
  const audio = new AudioFalso();
  const quadros = new Map();
  const timers = new Map();
  let proximo = 1;
  const deps = {
    criarAudio: () => audio,
    agendarQuadro: (f) => { const id = proximo++; quadros.set(id, f); return id; },
    cancelarQuadro: (id) => { quadros.delete(id); },
    agendar: (f, ms) => { const id = proximo++; timers.set(id, { f, ms }); return id; },
    cancelar: (id) => { timers.delete(id); },
  };
  const eventos = [];
  const t = criarTocadorTrecho(deps);
  t.aoEvento((e) => eventos.push(e));
  const tipos = () => eventos.map((e) => e.tipo);
  /** Dispara o próximo quadro pendente. */
  const quadro = () => {
    const [id, f] = [...quadros][0] ?? [];
    if (id === undefined) return false;
    quadros.delete(id);
    f(0);
    return true;
  };
  /** Dispara o temporizador de segurança (o de menor prazo que não é o de carga). */
  const disparar = (pred) => {
    const par = [...timers].find(([, v]) => pred(v));
    if (!par) return false;
    timers.delete(par[0]);
    par[1].f();
    return true;
  };
  const dispararCarga = () => disparar((v) => v.ms === LIMITE_CARREGAR_MS);
  const dispararSeguranca = () => disparar((v) => v.ms !== LIMITE_CARREGAR_MS);
  return { audio, t, eventos, tipos, quadro, quadros, timers, dispararCarga, dispararSeguranca };
}

async function iniciar(m, segundos, inicio = 5) {
  m.t.carregar('https://cdn.dzcdn.net/a.mp3', inicio);
  m.audio.currentTime = inicio;
  const p = m.t.tocar(segundos);
  m.audio.emitir('playing');
  await p;
}

test('carregar usa #t=inicio, não emite carregando e emite pronto no canplay', () => {
  const m = montar();
  m.t.carregar('https://cdn.dzcdn.net/a.mp3', 7);
  assert.equal(m.audio.src, 'https://cdn.dzcdn.net/a.mp3#t=7');
  assert.equal(m.audio.preload, 'auto');
  m.audio.emitir('canplay');
  m.audio.emitir('canplay');
  assert.deepEqual(m.tipos(), ['ocioso', 'pronto']);
});

test('erro de mídia no carregamento vira erro/midia', () => {
  const m = montar();
  m.t.carregar('https://cdn.dzcdn.net/a.mp3', 0);
  m.audio.emitir('error');
  assert.deepEqual(m.eventos.at(-1), { tipo: 'erro', codigo: 'midia' });
});

test('tocar(1) para quando currentTime passa de inicio + 1 - 0,02', async () => {
  const m = await (async () => { const x = montar(); await iniciar(x, 1, 5); return x; })();
  assert.equal(m.tipos().at(-1), 'tocando');
  assert.equal(m.eventos.at(-1).segundos, 1);
  m.audio.currentTime = 5 + 1 - ANTECIPACAO_S - 0.01;
  m.quadro();
  assert.equal(m.audio.paused, false);
  m.audio.currentTime = 5 + 1 - ANTECIPACAO_S + 0.001;
  m.quadro();
  assert.equal(m.audio.paused, true);
  assert.equal(m.audio.currentTime, 5);
  assert.equal(m.tipos().at(-1), 'pronto');
  assert.equal(m.quadros.size, 0);
  assert.equal(m.timers.size, 0);
});

test('timeupdate também corta o trecho', async () => {
  const m = montar();
  await iniciar(m, 2, 3);
  m.audio.currentTime = 4.99;
  m.audio.emitir('timeupdate');
  assert.equal(m.audio.paused, true);
  assert.equal(m.tipos().at(-1), 'pronto');
});

test('engasgo (currentTime parado) não encurta o trecho', async () => {
  const m = montar();
  await iniciar(m, 1, 5);
  m.audio.currentTime = 5.3;
  for (let i = 0; i < 200; i++) m.quadro();
  m.audio.emitir('timeupdate');
  assert.equal(m.audio.paused, false);
  assert.equal(m.tipos().at(-1), 'tocando');
  // O temporizador de segurança dispara cedo demais: não corta e se rearma.
  assert.equal(m.dispararSeguranca(), true);
  assert.equal(m.audio.paused, false);
  assert.equal(m.timers.size, 1);
  m.audio.currentTime = 5.99;
  m.quadro();
  assert.equal(m.audio.paused, true);
});

test('temporizador de segurança para com o quadro parado (aba em segundo plano)', async () => {
  const m = montar();
  await iniciar(m, 1, 5);
  const seguranca = [...m.timers.values()].find((v) => v.ms !== LIMITE_CARREGAR_MS);
  assert.ok(seguranca);
  assert.ok(Math.abs(seguranca.ms - 1050) < 1e-6);
  m.audio.currentTime = 6.0;
  assert.equal(m.dispararSeguranca(), true);
  assert.equal(m.audio.paused, true);
  assert.equal(m.tipos().at(-1), 'pronto');
});

test('carregando só aparece depois do tocar, e some quando o playing chega', async () => {
  const m = montar();
  m.t.carregar('u', 0);
  assert.equal(m.tipos().includes('carregando'), false);
  const p = m.t.tocar(1);
  assert.equal(m.tipos().at(-1), 'carregando');
  m.audio.emitir('playing');
  await p;
  assert.deepEqual(m.tipos().slice(-2), ['carregando', 'tocando']);
});

test('parar durante o carregamento cancela sem reiniciar', async () => {
  const m = montar();
  m.t.carregar('u', 0);
  const p = m.t.tocar(1);
  m.t.parar();
  await p;
  assert.equal(m.audio.paused, true);
  assert.equal(m.tipos().at(-1), 'pronto');
  assert.equal(m.timers.size, 0);
});

test('playing com o navegador fora do início (ignorou o #t=) reposiciona antes de medir o corte', async () => {
  const m = montar();
  m.t.carregar('u', 5);
  m.audio.currentTime = 0;
  const p = m.t.tocar(1);
  m.audio.currentTime = 0;
  m.audio.emitir('playing');
  await p;
  assert.equal(m.audio.currentTime, 5);
  assert.equal(m.audio.paused, false);
  m.audio.currentTime = 5.5;
  m.quadro();
  assert.equal(m.audio.paused, false);
});

test('NotAllowedError vira bloqueado', async () => {
  const m = montar();
  m.t.carregar('u', 0);
  m.audio.falhaPlay = 'NotAllowedError';
  await m.t.tocar(1);
  assert.equal(m.tipos().at(-1), 'bloqueado');
  assert.equal(m.timers.size, 0);
});

test('falha de play vira erro/midia', async () => {
  const m = montar();
  m.t.carregar('u', 0);
  m.audio.falhaPlay = 'NotSupportedError';
  await m.t.tocar(1);
  assert.deepEqual(m.eventos.at(-1), { tipo: 'erro', codigo: 'midia' });
});

test('evento error durante o trecho vira erro/midia', async () => {
  const m = montar();
  await iniciar(m, 1);
  m.audio.emitir('error');
  assert.deepEqual(m.eventos.at(-1), { tipo: 'erro', codigo: 'midia' });
  assert.equal(m.audio.paused, true);
});

test('sem playing em 10 s vira erro/rede', async () => {
  const m = montar();
  m.t.carregar('u', 0);
  await m.t.tocar(1);
  assert.equal(m.tipos().at(-1), 'carregando');
  assert.equal(m.dispararCarga(), true);
  assert.deepEqual(m.eventos.at(-1), { tipo: 'erro', codigo: 'rede' });
  assert.equal(m.audio.paused, true);
});

test('playing a tempo cancela o limite de carregamento', async () => {
  const m = montar();
  await iniciar(m, 1);
  assert.equal(m.dispararCarga(), false);
});

test('um segundo tocar interrompe o primeiro e recomeça do inicio', async () => {
  const m = montar();
  await iniciar(m, 4, 5);
  m.audio.currentTime = 7;
  const pausasAntes = m.audio.pauses;
  const p = m.t.tocar(1);
  assert.ok(m.audio.pauses > pausasAntes);
  assert.equal(m.audio.currentTime, 5);
  m.audio.emitir('playing');
  await p;
  assert.equal(m.eventos.at(-1).segundos, 1);
  // O corte do primeiro (5 + 4) não vale mais; o do segundo (5 + 1) vale.
  m.audio.currentTime = 6;
  m.quadro();
  assert.equal(m.audio.paused, true);
});

test('parar volta ao inicio, pausa e emite pronto', async () => {
  const m = montar();
  await iniciar(m, 4, 5);
  m.audio.currentTime = 6.5;
  m.t.parar();
  assert.equal(m.audio.paused, true);
  assert.equal(m.audio.currentTime, 5);
  assert.equal(m.tipos().at(-1), 'pronto');
  assert.equal(m.t.progresso(), 0);
  assert.equal(m.quadros.size, 0);
  assert.equal(m.timers.size, 0);
});

test('progresso vai de 0 a 1 no trecho', async () => {
  const m = montar();
  await iniciar(m, 4, 5);
  m.audio.currentTime = 7;
  assert.equal(m.t.progresso(), 0.5);
});

test('desbloquear não troca o src e toca mudo no toque', async () => {
  const m = montar();
  m.t.carregar('https://cdn.dzcdn.net/a.mp3', 2);
  const src = m.audio.src;
  m.t.desbloquear();
  assert.equal(m.audio.src, src);
  assert.equal(m.audio.plays, 1);
  assert.equal(m.audio.muted, true);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(m.audio.paused, true);
  assert.equal(m.audio.muted, false);
  assert.equal(m.audio.src, src);
  m.t.desbloquear();
  assert.equal(m.audio.plays, 1);
});

test('tocar logo depois de desbloquear não é cortado pela volta do desbloqueio', async () => {
  const m = montar();
  m.t.carregar('u', 0);
  m.t.desbloquear();
  const p = m.t.tocar(1);
  m.audio.emitir('playing');
  await p;
  await Promise.resolve();
  assert.equal(m.audio.paused, false);
  assert.equal(m.audio.muted, false);
});

test('definirVolume converte 0 a 100 para 0 a 1', () => {
  const m = montar();
  m.t.definirVolume(50);
  assert.equal(m.audio.volume, 0.5);
  m.t.definirVolume(150);
  assert.equal(m.audio.volume, 1);
});

test('destruir limpa tudo e para de emitir', async () => {
  const m = montar();
  await iniciar(m, 1);
  m.t.destruir();
  assert.equal(m.audio.src, '');
  assert.equal(m.quadros.size, 0);
  assert.equal(m.timers.size, 0);
  const n = m.eventos.length;
  m.audio.emitir('error');
  assert.equal(m.eventos.length, n);
});
