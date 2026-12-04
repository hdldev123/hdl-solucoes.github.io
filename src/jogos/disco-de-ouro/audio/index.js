// @ts-check
// Fábrica da AudioSource (C4). "nenhum" é a contingência: o jogo segue sem áudio.
import { criarAudioDeezer } from './deezer.js';

/** @returns {import('../contrato.js').AudioSource} */
export function criarAudioNenhum() {
  const ouvintes = new Set();
  return {
    tipo: 'nenhum',
    desbloquear() {},
    async preparar() {},
    async tocar(faixa) {
      for (const f of [...ouvintes]) f({ tipo: 'erro', faixa, codigo: 'indisponivel' });
    },
    pausar() {},
    definirVolume() {},
    aoEvento(ouvinte) {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },
    disponivel: () => false,
    destruir() {
      ouvintes.clear();
    },
  };
}

/** @param {'deezer' | 'nenhum'} [tipo] */
export function criarAudioSource(tipo = 'deezer') {
  if (tipo === 'deezer' && typeof Audio !== 'undefined') return criarAudioDeezer();
  return criarAudioNenhum();
}
