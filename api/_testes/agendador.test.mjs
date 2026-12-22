import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dispararWorkflow, executarAgendamento, AGENDAMENTOS, ATRASO_MAX_MS, ATRASO_MAX_INSTAGRAM_MS } from '../caderno/agendador.js';

const ENV = { GITHUB_DISPATCH_TOKEN: 'ghp_teste' };

function fetchFalso(status = 204, corpo = '') {
  const chamadas = [];
  const fn = async (url, opcoes) => {
    chamadas.push({ url, opcoes, corpo: JSON.parse(opcoes.body) });
    return new Response(status === 204 ? null : corpo, { status });
  };
  return { fn, chamadas };
}

test('agendador: coleta dispara caderno-hdl.yml na main com agendado=true', async () => {
  const { fn, chamadas } = fetchFalso();
  const r = await dispararWorkflow('caderno-coleta', { env: ENV, fetchFn: fn });
  assert.equal(r.workflow, 'caderno-hdl.yml');
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].url, 'https://api.github.com/repos/hdldev123/hdl-solucoes.github.io/actions/workflows/caderno-hdl.yml/dispatches');
  assert.equal(chamadas[0].opcoes.method, 'POST');
  assert.equal(chamadas[0].opcoes.headers.Authorization, 'Bearer ghp_teste');
  assert.deepEqual(chamadas[0].corpo, { ref: 'main', inputs: { agendado: 'true' } });
});

test('agendador: newsletter dispara caderno-newsletter.yml sem inputs; GITHUB_REPO sobrescreve o repo', async () => {
  const { fn, chamadas } = fetchFalso(200, '{}');
  await dispararWorkflow('caderno-newsletter', { env: { ...ENV, GITHUB_REPO: 'org/outro' }, fetchFn: fn });
  assert.equal(chamadas[0].url, 'https://api.github.com/repos/org/outro/actions/workflows/caderno-newsletter.yml/dispatches');
  assert.deepEqual(chamadas[0].corpo, { ref: 'main', inputs: {} });
});

test('agendador: erros de configuração e da API viram exceção (500 no histórico da Vercel)', async () => {
  const { fn } = fetchFalso();
  await assert.rejects(dispararWorkflow('desconhecido', { env: ENV, fetchFn: fn }), /Agendamento desconhecido/);
  await assert.rejects(dispararWorkflow('caderno-coleta', { env: {}, fetchFn: fn }), /GITHUB_DISPATCH_TOKEN ausente/);
  const { fn: fn401 } = fetchFalso(401, '{"message":"Bad credentials"}');
  await assert.rejects(dispararWorkflow('caderno-coleta', { env: ENV, fetchFn: fn401 }), /GitHub respondeu 401.*Bad credentials/);
});

test('agendador: ocorrência muito atrasada é descartada; no prazo é disparada', async () => {
  const agora = new Date('2026-11-26T12:00:00Z');
  const { fn, chamadas } = fetchFalso();
  const velha = { name: 'caderno-coleta', executionId: 'e1', scheduledAt: new Date(agora.getTime() - ATRASO_MAX_MS - 60000) };
  assert.deepEqual(await executarAgendamento(velha, { env: ENV, fetchFn: fn, agora }), { disparado: false });
  assert.equal(chamadas.length, 0);
  const noPrazo = { name: 'caderno-coleta', executionId: 'e2', scheduledAt: new Date(agora.getTime() - 15 * 60000) };
  assert.deepEqual(await executarAgendamento(noPrazo, { env: ENV, fetchFn: fn, agora }), { disparado: true, workflow: 'caderno-hdl.yml' });
  assert.equal(chamadas.length, 1);
});

test('agendador: todo schedule do vercel.json aponta para o agendador e tem workflow mapeado', () => {
  const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  assert.deepEqual(config.functions['api/caderno/agendador.js'].experimentalTriggers, [{ type: 'schedule/v1beta' }]);
  const nomes = Object.keys(config.schedules);
  assert.deepEqual(nomes.sort(), Object.keys(AGENDAMENTOS).sort());
  for (const nome of nomes) {
    assert.equal(config.schedules[nome].function, 'api/caderno/agendador');
    assert.equal(config.schedules[nome].timezone, 'America/Sao_Paulo');
    const wf = readFileSync(new URL(`../../.github/workflows/${AGENDAMENTOS[nome].workflow}`, import.meta.url), 'utf8');
    assert.match(wf, /workflow_dispatch:/);
    for (const input of Object.keys(AGENDAMENTOS[nome].inputs)) assert.match(wf, new RegExp(`\\n\\s+${input}:`));
  }
});

function redisComConfig(config) {
  return { async get() { return config ? JSON.stringify(config) : null; } };
}
const metaColeta = (agora) => ({ name: 'caderno-coleta', executionId: 'e', scheduledAt: new Date(agora.getTime() - 60000) });
const cfgAgenda = (coleta = {}) => ({
  coleta: { ativa: true, horaInicio: 6, horaFim: 22, intervaloHoras: 3.5, maxPorRodada: 1, ...coleta },
  instagram: { ativo: true, horaInicio: 6, horaFim: 22 },
});

test('agendador: coleta desativada no CMS não dispara', async () => {
  const agora = new Date('2026-11-26T12:00:00Z'); // 09h BRT
  const { fn, chamadas } = fetchFalso();
  const r = await executarAgendamento(metaColeta(agora), { env: ENV, fetchFn: fn, agora, redis: redisComConfig(cfgAgenda({ ativa: false })) });
  assert.equal(r.disparado, false);
  assert.match(r.motivo, /desativada/);
  assert.equal(chamadas.length, 0);
});

test('agendador: fora da janela do CMS não dispara; dentro dispara', async () => {
  const { fn, chamadas } = fetchFalso();
  const janela = redisComConfig(cfgAgenda({ horaInicio: 10, horaFim: 12 }));
  const fora = new Date('2026-11-26T12:00:00Z'); // 09h BRT
  const r = await executarAgendamento(metaColeta(fora), { env: ENV, fetchFn: fn, agora: fora, redis: janela });
  assert.equal(r.disparado, false);
  assert.match(r.motivo, /fora da janela/);
  assert.equal(chamadas.length, 0);

  const dentro = new Date('2026-11-26T14:00:00Z'); // 11h BRT
  assert.deepEqual(
    await executarAgendamento(metaColeta(dentro), { env: ENV, fetchFn: fn, agora: dentro, redis: janela }),
    { disparado: true, workflow: 'caderno-hdl.yml' },
  );
  assert.equal(chamadas.length, 1);
  // 22h59 BRT ainda está na janela padrão; 23h00 não
  const noite = new Date('2026-11-27T01:59:00Z');
  assert.equal((await executarAgendamento(metaColeta(noite), { env: ENV, fetchFn: fn, agora: noite, redis: redisComConfig(null) })).disparado, true);
  const tarde = new Date('2026-11-27T02:00:00Z');
  assert.equal((await executarAgendamento(metaColeta(tarde), { env: ENV, fetchFn: fn, agora: tarde, redis: redisComConfig(null) })).disparado, false);
});

test('agendador: erro ao ler o Redis usa o padrão; newsletter ignora a config da coleta', async () => {
  const { fn, chamadas } = fetchFalso();
  const quebrado = { async get() { throw new Error('redis fora'); } };
  const agora = new Date('2026-11-26T12:00:00Z');
  assert.equal((await executarAgendamento(metaColeta(agora), { env: ENV, fetchFn: fn, agora, redis: quebrado })).disparado, true);
  const madrugada = new Date('2026-11-26T08:00:00Z'); // 05h BRT, fora da janela da coleta
  const nl = { name: 'caderno-newsletter', executionId: 'n', scheduledAt: new Date(madrugada.getTime() - 60000) };
  const desativada = redisComConfig(cfgAgenda({ ativa: false }));
  assert.deepEqual(await executarAgendamento(nl, { env: ENV, fetchFn: fn, agora: madrugada, redis: desativada }), { disparado: true, workflow: 'caderno-newsletter.yml' });
  assert.equal(chamadas.length, 2);
});

test('vercel.json: a coleta é chamada de hora em hora (o agendador filtra pela janela)', () => {
  const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  assert.equal(config.schedules['caderno-coleta'].schedule, '0 * * * *');
});

const metaIg = (agora) => ({ name: 'caderno-instagram', executionId: 'i', scheduledAt: new Date(agora.getTime() - 60000) });
const HORARIOS_COM_REEL = [{ hora: 7, formato: 'carrossel' }, { hora: 12, formato: 'reel' }, { hora: 19, formato: 'carrossel' }];
const redisIg = (instagram = {}) => redisComConfig({ ...cfgAgenda(), instagram: { ativo: true, horaInicio: 6, horaFim: 22, ...instagram } });

test('agendador: com a config padrão não dispara Reel às 12h30 (só carrosséis 07h30 e 19h30)', async () => {
  const { fn, chamadas } = fetchFalso();
  const agora = new Date('2026-11-26T15:30:00Z'); // 12h30 BRT
  const r = await executarAgendamento(metaIg(agora), { env: ENV, fetchFn: fn, agora, redis: redisComConfig(null) });
  assert.equal(r.disparado, false);
  assert.match(r.motivo, /12h/);
  const manha = new Date('2026-11-26T10:30:00Z'); // 07h30 BRT
  assert.equal((await executarAgendamento(metaIg(manha), { env: ENV, fetchFn: fn, agora: manha, redis: redisComConfig(null) })).disparado, true);
  assert.deepEqual(chamadas[0].corpo.inputs, { formato: 'carrossel', agendado: 'true' });
});

test('agendador: caderno-instagram dispara com formato e agendado=true no horário fixo', async () => {
  const { fn, chamadas } = fetchFalso();
  const agora = new Date('2026-11-26T15:30:00Z'); // 12h30 BRT: reel configurado
  const r = await executarAgendamento(metaIg(agora), { env: ENV, fetchFn: fn, agora, redis: redisIg({ horarios: HORARIOS_COM_REEL }) });
  assert.deepEqual(r, { disparado: true, workflow: 'caderno-instagram.yml' });
  assert.deepEqual(chamadas[0].corpo, { ref: 'main', inputs: { formato: 'reel', agendado: 'true' } });
  assert.match(chamadas[0].url, /caderno-instagram\.yml\/dispatches$/);
  assert.equal(AGENDAMENTOS['caderno-instagram'].workflow, 'caderno-instagram.yml');
});

test('agendador: caderno-instagram não dispara (inativo, modo antigo, hora sem slot)', async () => {
  const { fn, chamadas } = fetchFalso();
  const agora = new Date('2026-11-26T15:30:00Z');
  const inativo = await executarAgendamento(metaIg(agora), { env: ENV, fetchFn: fn, agora, redis: redisIg({ ativo: false }) });
  assert.equal(inativo.disparado, false);
  assert.match(inativo.motivo, /desativada/);
  const antigo = await executarAgendamento(metaIg(agora), { env: ENV, fetchFn: fn, agora, redis: redisIg({ horarios: [] }) });
  assert.equal(antigo.disparado, false);
  assert.match(antigo.motivo, /modo antigo/);
  const semSlot = new Date('2026-11-26T16:30:00Z'); // 13h30 BRT
  const r = await executarAgendamento(metaIg(semSlot), { env: ENV, fetchFn: fn, agora: semSlot, redis: redisComConfig(null) });
  assert.equal(r.disparado, false);
  assert.match(r.motivo, /13h/);
  const velha = { name: 'caderno-instagram', executionId: 'v', scheduledAt: new Date(agora.getTime() - ATRASO_MAX_MS - 60000) };
  assert.deepEqual(await executarAgendamento(velha, { env: ENV, fetchFn: fn, agora, redis: redisComConfig(null) }), { disparado: false });
  assert.equal(chamadas.length, 0);
});

test('agendador: caderno-instagram calcula o horário pelo agendamento, não pela entrega', async () => {
  const { fn, chamadas } = fetchFalso();
  const meta = { name: 'caderno-instagram', executionId: 'a', scheduledAt: new Date('2026-11-26T14:30:00Z') }; // 11h30 BRT
  const entrega = new Date('2026-11-26T15:10:00Z'); // 12h10 BRT
  const r = await executarAgendamento(meta, { env: ENV, fetchFn: fn, agora: entrega, redis: redisComConfig(null) });
  assert.equal(r.disparado, false);
  assert.match(r.motivo, /11h/);
  assert.equal(chamadas.length, 0);
});

test('agendador: caderno-instagram descarta entrega com mais de 50 min de atraso e aceita a pontual', async () => {
  const { fn, chamadas } = fetchFalso();
  const meta = { name: 'caderno-instagram', executionId: 'b', scheduledAt: new Date('2026-11-26T15:30:00Z') }; // 12h30 BRT
  const tarde = new Date(Date.parse('2026-11-26T15:30:00Z') + ATRASO_MAX_INSTAGRAM_MS + 5 * 60000); // 13h25 BRT
  const r = await executarAgendamento(meta, { env: ENV, fetchFn: fn, agora: tarde, redis: redisIg({ horarios: HORARIOS_COM_REEL }) });
  assert.equal(r.disparado, false);
  assert.match(r.motivo, /atraso/);
  assert.equal(chamadas.length, 0);
  const pontual = new Date('2026-11-26T15:31:00Z');
  assert.equal((await executarAgendamento(meta, { env: ENV, fetchFn: fn, agora: pontual, redis: redisIg({ horarios: HORARIOS_COM_REEL }) })).disparado, true);
  assert.deepEqual(chamadas[0].corpo.inputs, { formato: 'reel', agendado: 'true' });
});

test('vercel.json: caderno-instagram roda no minuto 30 de cada hora', () => {
  const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  assert.equal(config.schedules['caderno-instagram'].schedule, '30 * * * *');
});

test('dispararWorkflow: inputs opcionais se sobrepõem aos estáticos', async () => {
  const { fn, chamadas } = fetchFalso();
  await dispararWorkflow('caderno-coleta', { env: ENV, fetchFn: fn, inputs: { extra: '1' } });
  assert.deepEqual(chamadas[0].corpo.inputs, { agendado: 'true', extra: '1' });
});
