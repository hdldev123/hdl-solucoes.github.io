import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PADRAO, LIMITES, CHAVE_CONFIG, validarConfig, normalizarConfig, lerConfig, salvarConfig, horaBrt, dentroDaJanela,
  podeColetar, proximasColetas, proximaAtualizacao, proximasPostagens, podePostarInstagram, proximasNewsletters, MINUTO_PREVISTO,
  formatoDoHorario, modoAntigo, proximasPostagensDetalhadas, MINUTO_INSTAGRAM, FORMATOS_INSTAGRAM, podeAvisarRadar,
} from '../_lib/caderno/agenda.js';

const cfg = (coleta = {}, instagram = {}) => ({
  coleta: { ...PADRAO.coleta, ...coleta },
  instagram: { ...PADRAO.instagram, ...instagram },
  radar: { ...PADRAO.radar, destinatarios: [] },
});

const HORARIOS_COM_REEL = [{ hora: 7, formato: 'carrossel' }, { hora: 12, formato: 'reel' }, { hora: 19, formato: 'carrossel' }];

function redisFalso({ valor = null, erro = null } = {}) {
  const gravados = [];
  return {
    gravados,
    async get(chave) {
      if (erro) throw erro;
      assert.equal(chave, CHAVE_CONFIG);
      return valor;
    },
    async set(chave, v) { gravados.push([chave, v]); return 'OK'; },
  };
}

const campos = (r) => r.erros.map((e) => e.campo);

/* ---------- validarConfig / normalizarConfig ---------- */

test('validarConfig: configuração válida (e campos ausentes assumem o padrão)', () => {
  const r = validarConfig({ coleta: { horaInicio: 8, horaFim: 20, intervaloHoras: 2, maxPorRodada: 2, ativa: false }, instagram: { ativo: false, horaInicio: 9, horaFim: 18 } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.erros, []);
  assert.deepEqual(r.config.coleta, { ativa: false, horaInicio: 8, horaFim: 20, intervaloHoras: 2, maxPorRodada: 2 });
  // stories ausente assume o padrão (ligado).
  assert.deepEqual(r.config.instagram, {
    ativo: false, horaInicio: 9, horaFim: 18, stories: true, horarios: PADRAO.instagram.horarios.map((h) => ({ ...h })), trialReels: true,
  });
  const vazia = validarConfig({});
  assert.equal(vazia.ok, true);
  assert.deepEqual(vazia.config, { coleta: { ...PADRAO.coleta }, instagram: { ...PADRAO.instagram }, radar: { ...PADRAO.radar } });
});

test('validarConfig: horas invertidas ou fora de 0-23', () => {
  assert.deepEqual(campos(validarConfig({ coleta: { horaInicio: 20, horaFim: 8 } })), ['coleta.horaFim']);
  assert.deepEqual(campos(validarConfig({ instagram: { horaInicio: 12, horaFim: 11 } })), ['instagram.horaFim']);
  assert.ok(campos(validarConfig({ coleta: { horaInicio: -1 } })).includes('coleta.horaInicio'));
  assert.ok(campos(validarConfig({ coleta: { horaFim: 24 } })).includes('coleta.horaFim'));
  assert.ok(campos(validarConfig({ coleta: { horaInicio: 6.5 } })).includes('coleta.horaInicio'));
  assert.equal(validarConfig({ coleta: { horaInicio: 10, horaFim: 10 } }).ok, true);
});

test('validarConfig: intervalo fora do passo ou dos limites', () => {
  assert.deepEqual(campos(validarConfig({ coleta: { intervaloHoras: 2.3 } })), ['coleta.intervaloHoras']);
  assert.deepEqual(campos(validarConfig({ coleta: { intervaloHoras: 0.5 } })), ['coleta.intervaloHoras']);
  assert.deepEqual(campos(validarConfig({ coleta: { intervaloHoras: 24.5 } })), ['coleta.intervaloHoras']);
  assert.deepEqual(campos(validarConfig({ coleta: { intervaloHoras: '3' } })), ['coleta.intervaloHoras']);
  assert.equal(validarConfig({ coleta: { intervaloHoras: LIMITES.intervaloHoras.min } }).ok, true);
  assert.equal(validarConfig({ coleta: { intervaloHoras: LIMITES.intervaloHoras.max } }).ok, true);
  assert.equal(validarConfig({ coleta: { intervaloHoras: 4.5 } }).ok, true);
});

test('validarConfig: máximo por rodada fora do limite e flags não booleanas', () => {
  assert.deepEqual(campos(validarConfig({ coleta: { maxPorRodada: 0 } })), ['coleta.maxPorRodada']);
  assert.deepEqual(campos(validarConfig({ coleta: { maxPorRodada: LIMITES.maxPorRodada.max + 1 } })), ['coleta.maxPorRodada']);
  assert.deepEqual(campos(validarConfig({ coleta: { maxPorRodada: 1.5 } })), ['coleta.maxPorRodada']);
  assert.equal(validarConfig({ coleta: { maxPorRodada: LIMITES.maxPorRodada.max } }).ok, true);
  assert.deepEqual(campos(validarConfig({ coleta: { ativa: 'sim' } })), ['coleta.ativa']);
  assert.deepEqual(campos(validarConfig({ instagram: { ativo: 1 } })), ['instagram.ativo']);
});

test('validarConfig: entrada que não é objeto', () => {
  for (const entrada of [null, undefined, 'x', 42, true]) {
    const r = validarConfig(entrada);
    assert.equal(r.ok, false);
    assert.equal(r.erros.length, 1);
    assert.deepEqual(r.config.coleta, { ...PADRAO.coleta });
  }
});

test('normalizarConfig: mescla com o padrão, e inválida ou vazia volta ao padrão', () => {
  assert.deepEqual(normalizarConfig(null), { coleta: { ...PADRAO.coleta }, instagram: { ...PADRAO.instagram }, radar: { ...PADRAO.radar } });
  assert.deepEqual(normalizarConfig('lixo'), normalizarConfig(null));
  assert.equal(normalizarConfig({ coleta: { intervaloHoras: 99 } }).coleta.intervaloHoras, PADRAO.coleta.intervaloHoras);
  const parcial = normalizarConfig({ coleta: { horaInicio: 9 } });
  assert.equal(parcial.coleta.horaInicio, 9);
  assert.equal(parcial.coleta.horaFim, PADRAO.coleta.horaFim);
  // o padrão devolvido é cópia: alterar não contamina o PADRAO
  const copia = normalizarConfig(null);
  copia.coleta.horaInicio = 1;
  assert.equal(PADRAO.coleta.horaInicio, 6);
  // meta não vaza para a configuração
  assert.equal('meta' in normalizarConfig({ meta: { x: 1 } }), false);
});

/* ---------- lerConfig / salvarConfig ---------- */

test('lerConfig: sem chave, redis nulo ou erro devolvem o padrão', async () => {
  const padrao = { coleta: { ...PADRAO.coleta }, instagram: { ...PADRAO.instagram }, radar: { ...PADRAO.radar }, meta: null };
  assert.deepEqual(await lerConfig(redisFalso()), padrao);
  assert.deepEqual(await lerConfig(null), padrao);
  assert.deepEqual(await lerConfig(undefined), padrao);
  assert.deepEqual(await lerConfig(redisFalso({ erro: new Error('rede') })), padrao);
  assert.deepEqual(await lerConfig(redisFalso({ valor: '{json quebrado' })), padrao);
});

test('lerConfig: JSON salvo (string ou objeto) devolve config e meta', async () => {
  const salvo = { ...cfg({ horaInicio: 8, intervaloHoras: 2 }), meta: { atualizadoEm: '2026-12-01T10:00:00.000Z', atualizadoPor: 'ana' } };
  for (const valor of [JSON.stringify(salvo), salvo]) {
    const r = await lerConfig(redisFalso({ valor }));
    assert.equal(r.coleta.horaInicio, 8);
    assert.equal(r.coleta.intervaloHoras, 2);
    assert.deepEqual(r.meta, { atualizadoEm: '2026-12-01T10:00:00.000Z', atualizadoPor: 'ana' });
  }
  // salvo inválido (adulterado) cai no padrão, sem quebrar
  const ruim = await lerConfig(redisFalso({ valor: JSON.stringify({ coleta: { maxPorRodada: 50 } }) }));
  assert.equal(ruim.coleta.maxPorRodada, PADRAO.coleta.maxPorRodada);
});

test('salvarConfig: grava JSON com meta; inválida lança com erros', async () => {
  const redis = redisFalso();
  const agora = new Date('2026-12-02T12:00:00Z');
  const r = await salvarConfig(redis, cfg({ intervaloHoras: 2 }), { quem: 'ana', agora });
  assert.deepEqual(r.meta, { atualizadoEm: '2026-12-02T12:00:00.000Z', atualizadoPor: 'ana' });
  assert.equal(redis.gravados.length, 1);
  const [chave, bruto] = redis.gravados[0];
  assert.equal(chave, CHAVE_CONFIG);
  const guardado = JSON.parse(bruto);
  assert.equal(guardado.coleta.intervaloHoras, 2);
  assert.deepEqual(guardado.meta, r.meta);
  // o que foi salvo é lido de volta
  const volta = await lerConfig(redisFalso({ valor: bruto }));
  assert.equal(volta.coleta.intervaloHoras, 2);
  assert.equal(volta.meta.atualizadoPor, 'ana');

  const redis2 = redisFalso();
  await assert.rejects(
    salvarConfig(redis2, cfg({ maxPorRodada: 9 }), { quem: 'x' }),
    (e) => Array.isArray(e.erros) && e.erros[0].campo === 'coleta.maxPorRodada',
  );
  assert.equal(redis2.gravados.length, 0);
});

/* ---------- horário de Brasília ---------- */

test('horaBrt e dentroDaJanela (UTC-3, janela inclusiva)', () => {
  assert.equal(horaBrt('2026-12-02T12:00:00Z'), 9);
  assert.equal(horaBrt(new Date('2026-12-02T02:59:00Z')), 23);
  assert.equal(horaBrt('2026-12-02T03:00:00Z'), 0);
  const j = { horaInicio: 6, horaFim: 22 };
  assert.equal(dentroDaJanela('2026-12-02T08:59:00Z', j), false); // 05h59 BRT
  assert.equal(dentroDaJanela('2026-12-02T09:00:00Z', j), true); // 06h00
  assert.equal(dentroDaJanela('2026-12-03T01:59:00Z', j), true); // 22h59 BRT (hora 22 inclusa)
  assert.equal(dentroDaJanela('2026-12-03T02:00:00Z', j), false); // 23h00
});

/* ---------- podeColetar ---------- */

test('podeColetar: desativada, fora da janela, intervalo e ok', () => {
  const agora = new Date('2026-12-02T15:00:00Z'); // 12h BRT
  const desativada = podeColetar(cfg({ ativa: false }), { agora });
  assert.equal(desativada.pode, false);
  assert.match(desativada.motivo, /desativada/);

  const fora = podeColetar(cfg({ horaInicio: 13, horaFim: 20 }), { agora });
  assert.equal(fora.pode, false);
  assert.match(fora.motivo, /janela/);

  const recente = podeColetar(cfg(), { agora, ultimaPublicacao: '2026-12-02T14:00:00Z' });
  assert.equal(recente.pode, false);
  assert.match(recente.motivo, /60 min.*3\.5h.*150 min/);

  assert.equal(podeColetar(cfg(), { agora, ultimaPublicacao: '2026-12-02T11:30:00Z' }).pode, true); // exatamente 3h30
  assert.deepEqual(podeColetar(cfg(), { agora, ultimaPublicacao: '2026-12-01T11:00:00Z' }), { pode: true, motivo: '' });
  assert.equal(podeColetar(cfg(), { agora }).pode, true); // sem última publicação
  assert.equal(podeColetar(cfg(), { agora, ultimaPublicacao: 'data inválida' }).pode, true);
});

/* ---------- proximasColetas / proximaAtualizacao ---------- */

test('proximasColetas: respeita janela e intervalo atravessando a noite', () => {
  const agora = new Date('2026-12-02T12:00:00Z'); // 09h BRT
  const r = proximasColetas(cfg(), { agora, quantidade: 5 });
  assert.deepEqual(r, [
    '2026-12-02T12:05:00.000Z', // 09h05
    '2026-12-02T16:05:00.000Z', // +3h30 -> 16:05
    '2026-12-02T20:05:00.000Z',
    '2026-12-03T00:05:00.000Z', // 21h05 BRT, ainda na janela
    '2026-12-03T09:05:00.000Z', // noite pulada: 06h05 BRT
  ]);
  for (const iso of r) assert.equal(new Date(iso).getUTCMinutes(), MINUTO_PREVISTO);
});

test('proximasColetas: a última publicação empurra a primeira', () => {
  const agora = new Date('2026-12-02T12:00:00Z');
  const r = proximasColetas(cfg(), { agora, ultimaPublicacao: '2026-12-02T11:50:00Z', quantidade: 2 });
  assert.equal(r[0], '2026-12-02T16:05:00.000Z'); // 11:50 + 3h30 = 15:20 -> 16:05
  assert.equal(r[1], '2026-12-02T20:05:00.000Z');
});

test('proximasColetas: intervalo e janela do CMS', () => {
  const agora = new Date('2026-12-02T12:00:00Z');
  const hora = cfg({ intervaloHoras: 1, horaInicio: 10, horaFim: 11 }); // 10h-11h59 BRT = 13:00Z-14:59Z
  assert.deepEqual(proximasColetas(hora, { agora, quantidade: 4 }), [
    '2026-12-02T13:05:00.000Z',
    '2026-12-02T14:05:00.000Z',
    '2026-12-03T13:05:00.000Z',
    '2026-12-03T14:05:00.000Z',
  ]);
  assert.equal(proximaAtualizacao(hora, { agora }), '2026-12-02T13:05:00.000Z');
});

test('proximasColetas e proximaAtualizacao: desativada → vazio/null', () => {
  const agora = new Date('2026-12-02T12:00:00Z');
  assert.deepEqual(proximasColetas(cfg({ ativa: false }), { agora }), []);
  assert.equal(proximaAtualizacao(cfg({ ativa: false }), { agora }), null);
});

/* ---------- Instagram ---------- */

test('podePostarInstagram: desativado, fora da janela e ok', () => {
  const dentro = new Date('2026-12-02T15:00:00Z'); // 12h
  assert.equal(podePostarInstagram(cfg({}, { ativo: false }), { agora: dentro }).pode, false);
  assert.match(podePostarInstagram(cfg({}, { ativo: false }), { agora: dentro }).motivo, /desativada/);
  const fora = podePostarInstagram(cfg({}, { horaInicio: 14, horaFim: 18 }), { agora: dentro });
  assert.equal(fora.pode, false);
  assert.match(fora.motivo, /janela do Instagram/);
  assert.deepEqual(podePostarInstagram(cfg(), { agora: dentro }), { pode: true, motivo: '' });
});

test('proximasPostagens: janela do Instagram mais estreita que a da coleta', () => {
  const agora = new Date('2026-12-02T12:00:00Z');
  const c = cfg({}, { horaInicio: 10, horaFim: 12, horarios: [] }); // 13:00Z-15:59Z
  const r = proximasPostagens(c, { agora, quantidade: 3 });
  assert.ok(r.length >= 1);
  for (const iso of r) {
    assert.equal(dentroDaJanela(iso, c.instagram), true, iso);
    assert.equal(dentroDaJanela(iso, c.coleta), true, iso);
    assert.ok(Date.parse(iso) > agora.getTime());
  }
  assert.deepEqual([...r].sort(), r); // em ordem
});

test('proximasPostagens: pendentes primeiro, uma por rodada de hora em hora', () => {
  const agora = new Date('2026-12-02T12:00:00Z');
  const r = proximasPostagens(cfg({}, { horarios: [] }), { agora, pendentes: 3, quantidade: 4 });
  assert.equal(r.length, 4);
  // as 3 primeiras são rodadas consecutivas (uma por hora) sem esperar o intervalo da coleta
  assert.deepEqual(r.slice(0, 3), ['2026-12-02T12:10:00.000Z', '2026-12-02T13:10:00.000Z', '2026-12-02T14:10:00.000Z']);
  assert.ok(Date.parse(r[3]) > Date.parse(r[2]));
  // sem pendentes, a primeira vem depois da próxima coleta prevista
  const semPendentes = proximasPostagens(cfg({}, { horarios: [] }), { agora, quantidade: 1 });
  assert.equal(semPendentes[0], '2026-12-02T12:10:00.000Z');
});

test('proximasPostagens: Instagram ou coleta desativados → []', () => {
  const agora = new Date('2026-12-02T12:00:00Z');
  assert.deepEqual(proximasPostagens(cfg({}, { ativo: false, horarios: [] }), { agora, pendentes: 2 }), []);
  assert.deepEqual(proximasPostagens(cfg({ ativa: false }, { horarios: [] }), { agora, pendentes: 2 }), []);
});

/* ---------- Newsletter ---------- */

test('proximasNewsletters: horários fixos 07h-09h30 de Brasília', () => {
  // 06h BRT: os três primeiros do dia
  assert.deepEqual(proximasNewsletters(new Date('2026-12-02T09:00:00Z'), 3), [
    '2026-12-02T10:00:00.000Z', '2026-12-02T10:30:00.000Z', '2026-12-02T11:00:00.000Z',
  ]);
  // 09h15 BRT: 09h30 de hoje e depois 07h, 07h30 de amanhã
  assert.deepEqual(proximasNewsletters(new Date('2026-12-02T12:15:00Z'), 3), [
    '2026-12-02T12:30:00.000Z', '2026-12-03T10:00:00.000Z', '2026-12-03T10:30:00.000Z',
  ]);
  // exatamente no horário: estritamente depois
  assert.equal(proximasNewsletters(new Date('2026-12-02T10:00:00Z'), 1)[0], '2026-12-02T10:30:00.000Z');
  assert.equal(proximasNewsletters(new Date('2026-12-02T09:00:00Z')).length, 3);
});

test('stories: campo do CMS validado e combinado com INSTAGRAM_STORIES', async () => {
  const { storiesLigados } = await import('../_lib/caderno/agenda.js');
  assert.deepEqual(campos(validarConfig({ instagram: { stories: 'sim' } })), ['instagram.stories']);
  const desligado = validarConfig({ instagram: { stories: false } }).config;
  assert.equal(desligado.instagram.stories, false);
  const ligado = validarConfig({}).config;
  assert.equal(storiesLigados(ligado, {}), true);
  assert.equal(storiesLigados(ligado, { INSTAGRAM_STORIES: 'false' }), false);
  assert.equal(storiesLigados(desligado, {}), false);
  assert.equal(storiesLigados(desligado, { INSTAGRAM_STORIES: 'true' }), false);
});

/* ---------- Horários fixos do Instagram ---------- */

test('validarConfig: horários fixos válidos são ordenados e copiados', () => {
  const r = validarConfig({ instagram: { horarios: [{ hora: 19, formato: 'reel' }, { hora: 7, formato: 'carrossel' }], trialReels: false } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.config.instagram.horarios, [{ hora: 7, formato: 'carrossel' }, { hora: 19, formato: 'reel' }]);
  assert.equal(r.config.instagram.trialReels, false);
  assert.deepEqual(FORMATOS_INSTAGRAM, ['carrossel', 'reel']);
  assert.equal(MINUTO_INSTAGRAM, 30);
  assert.equal(LIMITES.horarios.max, 6);
});

test('validarConfig: horário duplicado, formato ruim, hora ruim, mais de 6 e trialReels não booleano', () => {
  const duplicado = validarConfig({ instagram: { horarios: [{ hora: 7, formato: 'reel' }, { hora: 7, formato: 'carrossel' }] } });
  assert.deepEqual(campos(duplicado), ['instagram.horarios']);
  assert.match(duplicado.erros[0].mensagem, /mais de um horário/);
  assert.deepEqual(campos(validarConfig({ instagram: { horarios: [{ hora: 7, formato: 'video' }] } })), ['instagram.horarios']);
  assert.deepEqual(campos(validarConfig({ instagram: { horarios: [{ hora: 24, formato: 'reel' }] } })), ['instagram.horarios']);
  assert.deepEqual(campos(validarConfig({ instagram: { horarios: 'x' } })), ['instagram.horarios']);
  const sete = Array.from({ length: 7 }, (_, h) => ({ hora: h, formato: 'carrossel' }));
  assert.deepEqual(campos(validarConfig({ instagram: { horarios: sete } })), ['instagram.horarios']);
  assert.equal(validarConfig({ instagram: { horarios: sete.slice(0, 6) } }).ok, true);
  assert.deepEqual(campos(validarConfig({ instagram: { trialReels: 'sim' } })), ['instagram.trialReels']);
});

test('config antiga sem horarios assume o padrão; lista vazia é modo antigo; padrão não é compartilhado', () => {
  const antiga = normalizarConfig({ instagram: { ativo: true, horaInicio: 6, horaFim: 22, stories: true } });
  assert.deepEqual(antiga.instagram.horarios, [{ hora: 7, formato: 'carrossel' }, { hora: 19, formato: 'carrossel' }]);
  assert.deepEqual(PADRAO.instagram.horarios.map((h) => h.formato), ['carrossel', 'carrossel']);
  assert.equal(modoAntigo(antiga), false);
  const vazia = validarConfig({ instagram: { horarios: [] } });
  assert.equal(vazia.ok, true);
  assert.equal(modoAntigo(vazia.config), true);
  antiga.instagram.horarios[0].hora = 3;
  assert.equal(PADRAO.instagram.horarios[0].hora, 7);
  assert.notEqual(normalizarConfig(null).instagram.horarios, PADRAO.instagram.horarios);
});

test('formatoDoHorario: formato do slot da hora de Brasília ou null', () => {
  const c = cfg({}, { horarios: HORARIOS_COM_REEL });
  assert.equal(formatoDoHorario(c, new Date('2026-12-02T10:30:00Z')), 'carrossel'); // 07h30
  assert.equal(formatoDoHorario(c, new Date('2026-12-02T15:30:00Z')), 'reel'); // 12h30
  assert.equal(formatoDoHorario(cfg(), new Date('2026-12-02T15:30:00Z')), null); // padrão: sem Reel automático
  assert.equal(formatoDoHorario(c, new Date('2026-12-02T16:30:00Z')), null); // 13h30
  assert.equal(formatoDoHorario(cfg({}, { horarios: [] }), new Date('2026-12-02T10:30:00Z')), null);
});

test('proximasPostagens (horários fixos): slots às HH:30 de Brasília, só com Instagram ativo', () => {
  const agora = new Date('2026-12-02T10:40:00Z'); // 07h40
  const c = cfg({}, { horarios: HORARIOS_COM_REEL });
  assert.deepEqual(proximasPostagens(cfg(), { agora, quantidade: 3 }), [
    '2026-12-02T22:30:00.000Z', '2026-12-03T10:30:00.000Z', '2026-12-03T22:30:00.000Z',
  ]);
  assert.deepEqual(proximasPostagens(c, { agora, quantidade: 4 }), [
    '2026-12-02T15:30:00.000Z', '2026-12-02T22:30:00.000Z', '2026-12-03T10:30:00.000Z', '2026-12-03T15:30:00.000Z',
  ]);
  assert.deepEqual(proximasPostagensDetalhadas(c, { agora, quantidade: 3 }), [
    { iso: '2026-12-02T15:30:00.000Z', formato: 'reel' },
    { iso: '2026-12-02T22:30:00.000Z', formato: 'carrossel' },
    { iso: '2026-12-03T10:30:00.000Z', formato: 'carrossel' },
  ]);
  assert.deepEqual(proximasPostagens(cfg({}, { ativo: false }), { agora }), []);
  // ignora a janela e a coleta desativada
  assert.equal(proximasPostagens(cfg({ ativa: false }, { horaInicio: 10, horaFim: 11 }), { agora, quantidade: 1 }).length, 1);
});

test('proximasPostagensDetalhadas (modo antigo): carrossel em cada previsão', () => {
  const agora = new Date('2026-12-02T12:00:00Z');
  const c = cfg({}, { horarios: [] });
  const det = proximasPostagensDetalhadas(c, { agora, pendentes: 2, quantidade: 3 });
  assert.deepEqual(det.map((d) => d.iso), proximasPostagens(c, { agora, pendentes: 2, quantidade: 3 }));
  assert.ok(det.every((d) => d.formato === 'carrossel'));
});

/* ---------- Radar ---------- */

const radar = (r) => ({ radar: { ...PADRAO.radar, destinatarios: [], ...r } });

test('PADRAO.radar e LIMITES.radar', () => {
  assert.deepEqual(PADRAO.radar, { avisoAtivo: true, destinatarios: [], limiteDia: 3, horaInicio: 7, horaFim: 22 });
  assert.deepEqual(LIMITES.radar, { destinatarios: 10, limiteDia: { min: 1, max: 10 } });
});

test('validarConfig: radar válido normaliza e-mails (minúsculas, sem espaços)', () => {
  const r = validarConfig(radar({ destinatarios: [' Ana@HDL.com ', 'bia@exemplo.com.br'], limiteDia: 5, horaInicio: 8, horaFim: 20, avisoAtivo: false }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.config.radar, { avisoAtivo: false, destinatarios: ['ana@hdl.com', 'bia@exemplo.com.br'], limiteDia: 5, horaInicio: 8, horaFim: 20 });
});

test('validarConfig: radar.destinatarios (inválido, repetido, mais de 10, não lista)', () => {
  const invalido = validarConfig(radar({ destinatarios: ['sem-arroba', 'a@b'] }));
  assert.deepEqual(campos(invalido), ['radar.destinatarios', 'radar.destinatarios']);
  const repetido = validarConfig(radar({ destinatarios: ['a@hdl.com', 'A@HDL.com'] }));
  assert.deepEqual(campos(repetido), ['radar.destinatarios']);
  assert.match(repetido.erros[0].mensagem, /repetido/);
  const onze = Array.from({ length: 11 }, (_, n) => `p${n}@hdl.com`);
  assert.deepEqual(campos(validarConfig(radar({ destinatarios: onze }))), ['radar.destinatarios']);
  assert.equal(validarConfig(radar({ destinatarios: onze.slice(0, 10) })).ok, true);
  assert.deepEqual(campos(validarConfig(radar({ destinatarios: 'a@hdl.com' }))), ['radar.destinatarios']);
});

test('validarConfig: radar.limiteDia, horas e avisoAtivo', () => {
  for (const limiteDia of [0, 11, 2.5, '3']) assert.deepEqual(campos(validarConfig(radar({ limiteDia }))), ['radar.limiteDia']);
  assert.equal(validarConfig(radar({ limiteDia: 1 })).ok, true);
  assert.equal(validarConfig(radar({ limiteDia: 10 })).ok, true);
  assert.deepEqual(campos(validarConfig(radar({ horaInicio: 20, horaFim: 8 }))), ['radar.horaFim']);
  assert.deepEqual(campos(validarConfig(radar({ horaInicio: -1 }))), ['radar.horaInicio']);
  assert.deepEqual(campos(validarConfig(radar({ horaFim: 24 }))), ['radar.horaFim']);
  assert.deepEqual(campos(validarConfig(radar({ avisoAtivo: 'sim' }))), ['radar.avisoAtivo']);
});

test('config antiga sem radar assume o padrão, com cópias independentes', () => {
  const antiga = normalizarConfig({ coleta: { horaInicio: 8 } });
  assert.deepEqual(antiga.radar, PADRAO.radar);
  antiga.radar.destinatarios.push('x@y.com');
  assert.deepEqual(PADRAO.radar.destinatarios, []);
  assert.notEqual(normalizarConfig(null).radar.destinatarios, PADRAO.radar.destinatarios);
  assert.notEqual(validarConfig({}).config.radar.destinatarios, PADRAO.radar.destinatarios);
});

test('podeAvisarRadar: desligado, sem destinatário, fora da janela e pode', () => {
  const dentro = new Date('2026-12-02T15:00:00Z'); // 12h BRT
  const c = (r) => ({ ...cfg(), ...radar({ destinatarios: ['a@hdl.com'], ...r }) });
  assert.deepEqual(podeAvisarRadar(c(), { agora: dentro }), { pode: true, motivo: '' });
  const desligado = podeAvisarRadar(c({ avisoAtivo: false }), { agora: dentro });
  assert.equal(desligado.pode, false);
  assert.match(desligado.motivo, /desligado no CMS/);
  const semDest = podeAvisarRadar(c({ destinatarios: [] }), { agora: dentro });
  assert.equal(semDest.pode, false);
  assert.match(semDest.motivo, /Nenhum destinatário/);
  const fora = podeAvisarRadar(c(), { agora: new Date('2026-12-02T09:00:00Z') }); // 06h BRT
  assert.equal(fora.pode, false);
  assert.equal(fora.motivo, 'Fora da janela do aviso (07h–22h de Brasília).');
  assert.equal(podeAvisarRadar(c(), { agora: new Date('2026-12-02T10:00:00Z') }).pode, true); // 07h
  assert.equal(podeAvisarRadar(c(), { agora: new Date('2026-12-03T02:00:00Z') }).pode, false); // 23h
});
