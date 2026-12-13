// Busca do palpite digitado (docs/jogos/termometro/PLANO.md, TM-06 e seções 9.2 e 11.1). Lista inventada, curta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LETRAS, candidatosDeFeminino, candidatosDePlural, chaveSemAcento, limparPalpite, montarBusca } from './busca.js';

const PALAVRAS = [
  'avião', 'pôr', 'por', 'limão', 'cão', 'mão', 'animal', 'papel', 'projétil', 'lençol', 'azul', 'fuzil', 'homem', 'flor', 'luz', 'mês',
  'casa', 'pai', 'gato', 'professor', 'freguês', 'anão', 'irmão', 'sol', 'rei', 'casas', 'pé',
];
const busca = montarBusca(PALAVRAS);
const id = (p) => PALAVRAS.indexOf(p);
const acha = (digitado) => busca.achar(digitado);

test('palavra exata com acento acha o próprio id e não avisa; maiúscula e espaços não atrapalham', () => {
  assert.deepEqual(acha('avião'), { id: id('avião'), palavra: 'avião', contouComo: false });
  assert.deepEqual(acha('  AVIÃO '), { id: id('avião'), palavra: 'avião', contouComo: false });
  assert.deepEqual(acha('avia\u0303o'), { id: id('avião'), palavra: 'avião', contouComo: false }, 'a forma decomposta vira NFC');
  assert.equal(busca.total, PALAVRAS.length);
});

test('sem acento acha a palavra com acento, e a tela fica sabendo que a palavra do jogo é outra', () => {
  assert.deepEqual(acha('aviao'), { id: id('avião'), palavra: 'avião', contouComo: true });
  assert.equal(acha('lencol').id, id('lençol'));
  assert.equal(acha('pe').palavra, 'pé');
  assert.equal(acha('AVIÃO').contouComo, false);
});

test('chave sem acento repetida vale a primeira da lista; a forma exata sempre vence', () => {
  assert.equal(acha('por').id, id('por'), 'forma exata vence');
  assert.equal(acha('pôr').id, id('pôr'));
  assert.equal(acha('pór').id, id('pôr'), 'chave repetida: a primeira (a mais frequente)');
  assert.equal(acha('POR').id, id('por'));
  // exata também vence a redução de plural
  assert.equal(acha('casas').id, id('casas'));
  assert.equal(acha('casa').id, id('casa'));
});

test('plural: cada regra da seção 9.2', () => {
  const regras = {
    limoes: 'limão', caes: 'cão', maos: 'mão', animais: 'animal', papeis: 'papel', projeteis: 'projétil', lencois: 'lençol', azuis: 'azul',
    fuzis: 'fuzil', homens: 'homem', flores: 'flor', luzes: 'luz', meses: 'mês', gatos: 'gato', sois: 'sol', reis: 'rei',
  };
  for (const [digitado, esperado] of Object.entries(regras)) {
    assert.equal(acha(digitado)?.palavra, esperado, digitado);
    assert.equal(acha(digitado)?.contouComo, true, digitado);
  }
  assert.equal(acha('pais').palavra, 'pai', '-s sai');
  assert.equal(acha('limões').palavra, 'limão', 'com acento no plural');
});

test('plural: vale o primeiro candidato que existe, na ordem da seção 9.2', () => {
  assert.deepEqual(candidatosDePlural('papeis'), ['papel', 'papil', 'papeil', 'papei']);
  assert.deepEqual(candidatosDePlural('flores'), ['flor', 'flore']);
  assert.deepEqual(candidatosDePlural('homens'), ['homem', 'homen']);
  assert.deepEqual(candidatosDePlural('luzes'), ['luz', 'luze']);
  assert.deepEqual(candidatosDePlural('limoes'), ['limao', 'limoe']);
  assert.deepEqual(candidatosDePlural('s'), [], 'palavra de uma letra não perde o s');
  assert.deepEqual(candidatosDePlural('gato'), []);
  const duas = montarBusca(['papil', 'papel']);
  assert.equal(duas.achar('papeis').palavra, 'papel', '-eis tenta -el antes de -il');
  const so = montarBusca(['papil']);
  assert.equal(so.achar('papeis').palavra, 'papil');
});

test('feminino: -a vira -o, -ora vira -or, -esa vira -es, e o "ã" vira -ão', () => {
  assert.equal(acha('gata').palavra, 'gato');
  assert.equal(acha('professora').palavra, 'professor');
  assert.equal(acha('freguesa').palavra, 'freguês');
  assert.equal(acha('anã').palavra, 'anão');
  assert.equal(acha('irmã').palavra, 'irmão');
  assert.equal(acha('gata').contouComo, true);
  assert.deepEqual(candidatosDeFeminino('gata', false), ['gato']);
  assert.deepEqual(candidatosDeFeminino('professora', false), ['professoro', 'professor']);
  assert.deepEqual(candidatosDeFeminino('irma', true), ['irmo', 'irmao']);
  assert.deepEqual(candidatosDeFeminino('a', false), []);
});

test('feminino depois do plural: gatas, professoras, anãs', () => {
  assert.equal(acha('gatas').palavra, 'gato');
  assert.equal(acha('professoras').palavra, 'professor');
  assert.equal(acha('anãs').palavra, 'anão');
  assert.equal(acha('irmãs').palavra, 'irmão');
  assert.equal(acha('freguesas').palavra, 'freguês');
});

test('o que não é palavra do jogo devolve null: vazio, espaço, número, hífen, texto longo, outra língua e palavra desconhecida', () => {
  for (const ruim of ['', '   ', 'dois mundos', 'a1', '123', 'casa-grande', 'casa!', 'x'.repeat(MAX_LETRAS + 1), 'zzzzzz', 'ღ', '日本語']) {
    assert.equal(acha(ruim), null, JSON.stringify(ruim));
  }
  assert.equal(acha('a'.repeat(MAX_LETRAS)), null, 'no limite, mas desconhecida');
  assert.equal(acha(undefined), null);
  assert.equal(acha(null), null);
  assert.equal(montarBusca([]).achar('casa'), null);
});

test('as funções de apoio: chave sem acento e limpeza do texto', () => {
  assert.equal(chaveSemAcento('Lençol Ação'), 'lencol acao');
  assert.equal(chaveSemAcento('avia\u0303o'), 'aviao');
  assert.equal(limparPalpite('  Ação  '), 'ação');
  assert.equal(limparPalpite('AVIA\u0303O'), 'avião');
});

test('a ordem da lista define os ids, e a busca não depende de nada além da lista', () => {
  const b = montarBusca(['zebra', 'abelha']);
  assert.equal(b.achar('abelha').id, 1);
  assert.equal(b.achar('zebra').id, 0);
});
