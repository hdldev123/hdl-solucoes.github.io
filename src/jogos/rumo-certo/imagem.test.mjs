// Imagem 9:16 do Rumo Certo: frases, texto alternativo e dados. Cidade inventada; o desenho só roda no navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dadosDaImagem, frasesDaImagem, imagemDoResultado, textoAlternativo } from './imagem.js';

const COMUNIDADE = { tipo: 'categorias', total: 20, codigos: ['1', '2', 'x'], pessoas: [5, 5, 10] };
const EXTRAS = { sequencia: { atual: 4, melhor: 4 }, comunidade: COMUNIDADE, percentil: null };
const PISTAS_GANHOU = [
  { setor: 2, distancia: 840, acertou: false },
  { setor: 5, distancia: 120, acertou: false },
  { setor: 0, distancia: 0, acertou: true },
];
const PISTAS_PERDEU = Array.from({ length: 6 }, (_, i) => ({ setor: i, distancia: 300 + i, acertou: false }));
// Campos extras que a partida real carrega e que a imagem nunca pode copiar.
const SEGREDO = { municipio: 'Zorbolândia do Norte', codigoIbge: '9999999' };
const ctx = (pistas, codigo) => ({ numero: 5, fim: { codigo, valor: codigo === 'x' ? null : Number(codigo) }, pistas: pistas.map((p) => ({ ...p, ...SEGREDO })), ...SEGREDO });

test('acerto: o placar é o número de palpites e a pergunta convida', () => {
  const f = frasesDaImagem({ palpites: PISTAS_GANHOU, acertou: true });
  assert.deepEqual(f, { eyebrow: 'Achei a cidade em', placar: '3', pergunta: 'Você acha a cidade?' });
});

test('derrota: placar X e pergunta no condicional', () => {
  const f = frasesDaImagem({ palpites: PISTAS_PERDEU, acertou: false });
  assert.deepEqual(f, { eyebrow: 'A cidade me escapou', placar: 'X', pergunta: 'Você acharia a cidade?' });
});

test('textoAlternativo para acerto (singular e plural) e derrota', () => {
  assert.equal(textoAlternativo({ numero: 5, palpites: [{}], acertou: true }), 'Imagem do Rumo Certo #5: achei a cidade em 1 palpite.');
  assert.equal(textoAlternativo({ numero: 5, palpites: [{}, {}, {}], acertou: true }), 'Imagem do Rumo Certo #5: achei a cidade em 3 palpites.');
  assert.equal(textoAlternativo({ numero: 5, palpites: PISTAS_PERDEU, acertou: false }), 'Imagem do Rumo Certo #5: não achei a cidade.');
});

test('dadosDaImagem copia só setor, distância e acerto de cada palpite', () => {
  const d = dadosDaImagem(ctx(PISTAS_GANHOU, '3'), EXTRAS);
  assert.equal(d.acertou, true);
  assert.equal(d.numero, 5);
  assert.deepEqual(d.palpites, PISTAS_GANHOU);
  assert.deepEqual(d.sequencia, { atual: 4, melhor: 4 });
  assert.deepEqual(d.comunidade, { valor: '50%', rotulo: 'acharam a cidade' });
});

test('dadosDaImagem de derrota: acertou falso; "acertou" que não é true vira falso', () => {
  const d = dadosDaImagem(ctx([{ setor: 1, distancia: 10, acertou: 'sim' }], 'x'), { ...EXTRAS, comunidade: null });
  assert.equal(d.acertou, false);
  assert.equal(d.palpites[0].acertou, false);
  assert.equal(d.comunidade, null);
});

test('sem spoiler: nem os dados nem os textos trazem o município ou o código', () => {
  for (const [pistas, codigo] of [[PISTAS_GANHOU, '3'], [PISTAS_PERDEU, 'x']]) {
    const d = dadosDaImagem(ctx(pistas, codigo), EXTRAS);
    const tudo = JSON.stringify(d) + textoAlternativo(d) + JSON.stringify(frasesDaImagem(d));
    assert.ok(!tudo.includes('Zorbol'));
    assert.ok(!tudo.includes('9999999'));
  }
});

test('imagemDoResultado devolve gerar e alt, sem chamar o desenho', () => {
  const r = imagemDoResultado(ctx(PISTAS_GANHOU, '3'), EXTRAS);
  assert.equal(typeof r.gerar, 'function');
  assert.equal(r.alt, 'Imagem do Rumo Certo #5: achei a cidade em 3 palpites.');
});

test('o placar sai do código do fim, como no texto de compartilhar, mesmo se faltar pista de um palpite', () => {
  const extras = { sequencia: { atual: 0, melhor: 0 }, comunidade: null, percentil: null };
  // 4 palpites no fim, mas só 3 pistas (um palpite fora da tabela em memória).
  const pistas = [{ setor: 1, distancia: 900, acertou: false }, { setor: 2, distancia: 300, acertou: false }, { setor: 0, distancia: 0, acertou: true }];
  const d = dadosDaImagem({ numero: 3, fim: { codigo: '4' }, pistas }, extras);
  assert.equal(frasesDaImagem(d).placar, '4');
  assert.match(textoAlternativo(d), /4 palpites/);
  assert.equal(frasesDaImagem({ ...d, codigo: undefined }).placar, '3');
});
