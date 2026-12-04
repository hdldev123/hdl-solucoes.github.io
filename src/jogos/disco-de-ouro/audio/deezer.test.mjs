import test from 'node:test';
import assert from 'node:assert/strict';
import { criarAudioDeezer } from './deezer.js';
import { criarAudioNenhum } from './index.js';

class AudioFalso {
  constructor() {
    this.paused = true;
    this.volume = 1;
    this.currentTime = 0;
    this.src = '';
    this.falhas = [];
    this.tocados = [];
  }
  async play() {
    const falha = this.falhas.shift();
    if (falha) {
      const e = new Error(falha);
      e.name = falha;
      throw e;
    }
    this.paused = false;
    this.tocados.push({ src: this.src, inicio: this.currentTime });
  }
  pause() { this.paused = true; }
  load() {}
  removeAttribute(n) { if (n === 'src') this.src = ''; }
}

const FAIXA = { fonte: 'deezer', deezerId: 7, inicio: 3, duracao: 20 };
const esperarEvento = (fonte, tipo) => new Promise((r) => { const off = fonte.aoEvento((e) => { if (e.tipo === tipo) { off(); r(e); } }); });

function montar({ previas = {}, buscas, preCarregar = true } = {}) {
  const audio = new AudioFalso();
  // O 1º <audio> criado é o que toca; os outros são da pré-carga.
  const preCargas = [];
  const fonte = criarAudioDeezer({
    criarAudio: () => {
      if (!preCargas.principal) {
        preCargas.principal = true;
        return audio;
      }
      const a = new AudioFalso();
      preCargas.push(a);
      return a;
    },
    preCarregar,
    buscarPrevia: async (id) => {
      buscas?.push(id);
      const p = previas[id];
      return typeof p === 'function' ? p() : p ?? null;
    },
  });
  return { audio, fonte, preCargas };
}

/** Promessa que o teste resolve quando quiser (simula a busca do link demorando). */
function adiada() {
  let resolver;
  const promessa = new Promise((r) => { resolver = r; });
  return { promessa, resolver };
}

test('toca o trecho a partir de inicio e termina depois dos segundos pedidos', async () => {
  const { audio, fonte } = montar({ previas: { 7: { preview: 'https://cdnt-preview.dzcdn.net/a.mp3', readable: true } } });
  const terminou = esperarEvento(fonte, 'terminou');
  await fonte.tocar(FAIXA, { segundos: 0.02 });
  assert.deepEqual(audio.tocados, [{ src: 'https://cdnt-preview.dzcdn.net/a.mp3#t=3', inicio: 3 }]);
  assert.equal((await terminou).faixa, FAIXA);
  assert.equal(audio.paused, true);
});

test('autoplay bloqueado emite "bloqueado"', async () => {
  const { audio, fonte } = montar({ previas: { 7: { preview: 'https://x.dzcdn.net/a.mp3', readable: true } } });
  audio.falhas.push('NotAllowedError');
  const bloqueado = esperarEvento(fonte, 'bloqueado');
  await fonte.tocar(FAIXA);
  assert.equal((await bloqueado).faixa, FAIXA);
});

test('faixa sem prévia emite erro "indisponivel" e fica indisponível', async () => {
  const { fonte } = montar({ previas: { 7: { preview: '', readable: true } } });
  const erro = esperarEvento(fonte, 'erro');
  await fonte.tocar(FAIXA);
  assert.equal((await erro).codigo, 'indisponivel');
  assert.equal(fonte.disponivel(FAIXA), false);
  assert.equal(fonte.disponivel({ ...FAIXA, deezerId: 8 }), true);
  assert.equal(fonte.disponivel(null), false);
});

test('link vencido: busca um link novo uma vez; se falhar de novo, erro "expirada"', async () => {
  const buscas = [];
  let n = 0;
  const { audio, fonte } = montar({ buscas, previas: { 7: () => ({ preview: `https://x.dzcdn.net/${++n}.mp3`, readable: true }) } });
  audio.falhas.push('MediaError');
  await fonte.tocar(FAIXA, { segundos: 0 });
  assert.deepEqual(buscas, [7, 7]);
  assert.equal(audio.tocados[0].src, 'https://x.dzcdn.net/2.mp3#t=3');

  audio.falhas.push('MediaError', 'MediaError');
  const erro = esperarEvento(fonte, 'erro');
  await fonte.tocar(FAIXA);
  assert.equal((await erro).codigo, 'expirada');
});

test('preparar reaproveita o link e pré-carrega; tocar outra faixa pausa a anterior', async () => {
  const buscas = [];
  const { audio, fonte, preCargas } = montar({ buscas, previas: { 7: { preview: 'https://x.dzcdn.net/7.mp3' }, 8: { preview: 'https://x.dzcdn.net/8.mp3' } } });
  await fonte.preparar([FAIXA, { ...FAIXA, deezerId: 8 }, null]);
  assert.deepEqual(preCargas.map((a) => [a.src, a.muted, a.preload]), [
    ['https://x.dzcdn.net/7.mp3', true, 'auto'],
    ['https://x.dzcdn.net/8.mp3', true, 'auto'],
  ]);
  const eventos = [];
  fonte.aoEvento((e) => eventos.push(`${e.tipo}:${e.faixa?.deezerId}`));
  await fonte.tocar(FAIXA, { segundos: 0.05 });
  await fonte.tocar({ ...FAIXA, deezerId: 8 }, { segundos: 0.01 });
  await new Promise((r) => setTimeout(r, 80));
  assert.deepEqual(buscas, [7, 8]);
  assert.deepEqual(eventos, ['carregando:7', 'tocando:7', 'pausado:7', 'carregando:8', 'tocando:8', 'terminou:8']);
  // A pré-carga nunca toca: só o <audio> principal recebe play().
  assert.ok(preCargas.every((a) => a.tocados.length === 0));
  fonte.definirVolume(50);
  assert.equal(audio.volume, 0.5);
  fonte.destruir();
  assert.equal(audio.src, '');
  assert.ok(preCargas.every((a) => a.src === ''));
});

test('preparar outro ano libera a pré-carga do anterior', async () => {
  const { fonte, preCargas } = montar({ previas: { 7: { preview: 'https://x.dzcdn.net/7.mp3' }, 9: { preview: 'https://x.dzcdn.net/9.mp3' } } });
  await fonte.preparar([FAIXA]);
  await fonte.preparar([{ ...FAIXA, deezerId: 9 }]);
  assert.deepEqual(preCargas.map((a) => a.src), ['', 'https://x.dzcdn.net/9.mp3']);
});

test('sem pré-carga (economia de dados), preparar só busca os links', async () => {
  const buscas = [];
  const { fonte, preCargas } = montar({ buscas, preCarregar: false, previas: { 7: { preview: 'https://x.dzcdn.net/7.mp3' } } });
  await fonte.preparar([FAIXA]);
  assert.deepEqual(buscas, [7]);
  assert.equal(preCargas.length, 0);
});

test('"carregando" sai na hora do clique, antes do link chegar', async () => {
  const busca = adiada();
  const { fonte } = montar({ previas: { 7: () => busca.promessa } });
  const eventos = [];
  fonte.aoEvento((e) => eventos.push(e.tipo));
  const tocar = fonte.tocar(FAIXA, { segundos: 0 });
  assert.deepEqual(eventos, ['carregando']);
  busca.resolver({ preview: 'https://x.dzcdn.net/7.mp3', readable: true });
  await tocar;
  assert.deepEqual(eventos, ['carregando', 'tocando']);
});

test('segundo clique na faixa que ainda carrega não recomeça o carregamento', async () => {
  const buscas = [];
  const busca = adiada();
  const { audio, fonte } = montar({ buscas, previas: { 7: () => busca.promessa } });
  const eventos = [];
  fonte.aoEvento((e) => eventos.push(e.tipo));
  const primeiro = fonte.tocar(FAIXA, { segundos: 0 });
  await fonte.tocar(FAIXA, { segundos: 0 });
  busca.resolver({ preview: 'https://x.dzcdn.net/7.mp3', readable: true });
  await primeiro;
  assert.deepEqual(buscas, [7]);
  assert.equal(audio.tocados.length, 1);
  assert.deepEqual(eventos, ['carregando', 'tocando']);
});

test('pausar durante o carregamento cancela: nada toca e a carta sai de "carregando"', async () => {
  const busca = adiada();
  const { audio, fonte } = montar({ previas: { 7: () => busca.promessa } });
  const eventos = [];
  fonte.aoEvento((e) => eventos.push(`${e.tipo}:${e.faixa?.deezerId}`));
  const tocar = fonte.tocar(FAIXA);
  fonte.pausar();
  busca.resolver({ preview: 'https://x.dzcdn.net/7.mp3', readable: true });
  await tocar;
  assert.equal(audio.tocados.length, 0);
  assert.deepEqual(eventos, ['carregando:7', 'pausado:7']);
});

test('trocar de faixa durante o carregamento: só a última toca', async () => {
  const lenta = adiada();
  const { audio, fonte } = montar({ previas: { 7: () => lenta.promessa, 8: { preview: 'https://x.dzcdn.net/8.mp3' } } });
  const eventos = [];
  fonte.aoEvento((e) => eventos.push(`${e.tipo}:${e.faixa?.deezerId}`));
  const primeira = fonte.tocar(FAIXA, { segundos: 0 });
  await fonte.tocar({ ...FAIXA, deezerId: 8 }, { segundos: 0 });
  lenta.resolver({ preview: 'https://x.dzcdn.net/7.mp3', readable: true });
  await primeira;
  assert.deepEqual(audio.tocados.map((t) => t.src), ['https://x.dzcdn.net/8.mp3#t=3']);
  assert.deepEqual(eventos, ['carregando:7', 'carregando:8', 'tocando:8']);
});

test('pré-carga e play da mesma faixa ao mesmo tempo fazem uma busca só', async () => {
  const buscas = [];
  const busca = adiada();
  const { fonte } = montar({ buscas, previas: { 7: () => busca.promessa } });
  const preparar = fonte.preparar([FAIXA]);
  const tocar = fonte.tocar(FAIXA, { segundos: 0 });
  busca.resolver({ preview: 'https://x.dzcdn.net/7.mp3', readable: true });
  await Promise.all([preparar, tocar]);
  assert.deepEqual(buscas, [7]);
});

test('pré-carga de um preparar antigo, ou depois do destruir, não fica viva', async () => {
  const lentas = { 1: adiada(), 2: adiada() };
  const previa = (id) => ({ preview: `https://x.dzcdn.net/${id}.mp3`, readable: true });
  const { fonte, preCargas } = montar({ previas: { 1: () => lentas[1].promessa, 2: () => lentas[2].promessa, 3: previa(3), 5: previa(5) } });
  const f = (id) => ({ ...FAIXA, deezerId: id });
  const antigo = fonte.preparar([f(1), f(2)]);
  await fonte.preparar([f(3)]);
  lentas[1].resolver(previa(1));
  lentas[2].resolver(previa(2));
  await antigo;
  // Só a faixa 3 (do preparar atual) tem pré-carga viva.
  assert.deepEqual(preCargas.filter((a) => a.src).map((a) => a.src), ['https://x.dzcdn.net/3.mp3']);
  const depois = fonte.preparar([f(5)]);
  fonte.destruir();
  await depois;
  assert.deepEqual(preCargas.filter((a) => a.src), []);
});

test('preparar mantém a pré-carga das faixas que continuam na tela', async () => {
  const previa = (id) => ({ preview: `https://x.dzcdn.net/${id}.mp3`, readable: true });
  const { fonte, preCargas } = montar({ previas: { 7: previa(7), 8: previa(8), 9: previa(9) } });
  await fonte.preparar([FAIXA, { ...FAIXA, deezerId: 8 }]);
  await fonte.preparar([FAIXA, { ...FAIXA, deezerId: 9 }]);
  assert.equal(preCargas.length, 3, 'a 7 não foi recriada');
  assert.deepEqual(preCargas.map((a) => a.src), ['https://x.dzcdn.net/7.mp3', '', 'https://x.dzcdn.net/9.mp3']);
});

test('fonte "nenhum" avisa indisponível', async () => {
  const fonte = criarAudioNenhum();
  const erro = esperarEvento(fonte, 'erro');
  await fonte.tocar(FAIXA);
  assert.equal((await erro).codigo, 'indisponivel');
  assert.equal(fonte.disponivel(FAIXA), false);
});

test('falha de rede não vira "sem prévia": tenta de novo e não guarda', async () => {
  const buscas = [];
  const { fonte } = montar({ buscas, previas: { 7: () => null } });
  const erro = esperarEvento(fonte, 'erro');
  await fonte.tocar(FAIXA);
  assert.equal((await erro).codigo, 'rede');
  assert.deepEqual(buscas, [7, 7]);
  assert.equal(fonte.disponivel(FAIXA), true);
});

test('desbloquear toca um silêncio uma vez, dentro do toque', async () => {
  const { audio, fonte } = montar();
  fonte.desbloquear();
  fonte.desbloquear();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(audio.tocados.length, 1);
  assert.match(audio.tocados[0].src, /^data:audio\/wav;base64,/);
  assert.equal(audio.paused, true);
});
