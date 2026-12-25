// Datas comemorativas do Instagram: temas, sugestões, regras de calendário e validação. Compartilhado
// entre o painel (tela "Datas comemorativas") e a API. A gravação fica em api/_lib/caderno/datas.js e
// as cores e os desenhos da arte, em api/_lib/instagram-datas.js.

// deslocamento: 80 dias antes da Páscoa ainda caem no mesmo ano. hora: a última rodada do dia é a das
// 23h, então 22h garante ao menos uma nova tentativa se o story falhar.
export const LIMITES_DATAS = Object.freeze({
  itens: 60, id: 40, nome: 32, titulo: 36, texto: 140, deslocamento: 80, hora: 22,
});

/** Temas da arte (as cores e os desenhos ficam em api/_lib/instagram-datas.js). */
export const TEMAS = Object.freeze({
  natal: 'Natal (árvore)',
  'ano-novo': 'Ano-Novo (fogos)',
  amor: 'Carinho (coração)',
  pascoa: 'Páscoa (ovo)',
  brasil: 'Brasil (bandeira)',
  junina: 'Festa junina (fogueira)',
  festa: 'Comemoração (presente)',
  hdl: 'HDL (escadinha do logo)',
});

const fixa = (dia, mes) => ({ tipo: 'fixa', dia, mes });
const sugestao = (id, nome, regra, tema, titulo, texto, ativo = false) => ({
  id, nome, regra, tema, titulo, texto, hora: 9, ativo,
});

// Lista inicial. Só o Natal nasce ligado: as outras são sugestões, para nenhum texto ir ao ar sem
// que alguém da HDL tenha revisado e ligado a data no painel.
export const SUGESTOES = Object.freeze([
  sugestao('ano-novo', 'Ano-Novo', fixa(1, 1), 'ano-novo', 'Feliz *Ano-Novo!*', 'Nós da HDL desejamos a todos um ano de saúde, boas ideias e projetos que saem do papel.'),
  sugestao('dia-da-mulher', 'Dia da Mulher', fixa(8, 3), 'amor', 'Dia da *Mulher*', 'Nosso respeito e admiração a todas as mulheres, hoje e em todos os dias do ano.'),
  sugestao('pascoa', 'Páscoa', { tipo: 'pascoa', deslocamento: 0 }, 'pascoa', 'Feliz *Páscoa!*', 'Nós da HDL desejamos a todos um dia de renovação, união e bons momentos.'),
  sugestao('dia-do-trabalho', 'Dia do Trabalho', fixa(1, 5), 'hdl', 'Feliz Dia do *Trabalho!*', 'Nosso reconhecimento a quem constrói o país todos os dias.'),
  sugestao('dia-das-maes', 'Dia das Mães', { tipo: 'semana', semana: 2, diaSemana: 0, mes: 5 }, 'amor', 'Feliz Dia das *Mães!*', 'Nosso carinho a todas as mães. Que o dia seja de abraço e boas lembranças.'),
  sugestao('dia-dos-namorados', 'Dia dos Namorados', fixa(12, 6), 'amor', 'Feliz Dia dos *Namorados!*', 'Que não falte carinho, parceria e tempo para quem importa.'),
  sugestao('sao-joao', 'São João', fixa(24, 6), 'junina', 'Viva *São João!*', 'Muito forró, comida boa e fogueira acesa. Boas festas a todos!'),
  sugestao('dia-dos-pais', 'Dia dos Pais', { tipo: 'semana', semana: 2, diaSemana: 0, mes: 8 }, 'festa', 'Feliz Dia dos *Pais!*', 'Nosso carinho a todos os pais. Que o dia seja de abraço e boas histórias.'),
  sugestao('independencia', 'Independência', fixa(7, 9), 'brasil', 'Viva a *Independência!*', 'Nós da HDL celebramos o Brasil e quem faz dele um lugar melhor.'),
  sugestao('dia-do-cliente', 'Dia do Cliente', fixa(15, 9), 'hdl', 'Obrigado, *cliente!*', 'Cada projeto começa com a sua confiança. Obrigado por construir com a gente.'),
  sugestao('dia-das-criancas', 'Dia das Crianças', fixa(12, 10), 'festa', 'Feliz Dia das *Crianças!*', 'Que nunca falte curiosidade, brincadeira e vontade de aprender.'),
  sugestao('profissional-de-ti', 'Dia do Profissional de TI', fixa(19, 10), 'hdl', 'Dia do Profissional de *TI*', 'Parabéns a quem transforma ideia em sistema funcionando.'),
  sugestao('consciencia-negra', 'Consciência Negra', fixa(20, 11), 'hdl', 'Dia da *Consciência Negra*', 'Memória, respeito e igualdade: um compromisso de todos os dias.'),
  sugestao('natal', 'Natal', fixa(25, 12), 'natal', 'Feliz *Natal!*', 'Nós da HDL desejamos a todos um Natal de paz, alegria e boas celebrações.', true),
]);

/* ---------- Calendário (sempre em texto AAAA-MM-DD, no fuso de Brasília) ---------- */

const doisDigitos = (n) => String(n).padStart(2, '0');
const emTexto = (d) => `${d.getUTCFullYear()}-${doisDigitos(d.getUTCMonth() + 1)}-${doisDigitos(d.getUTCDate())}`;

/** AAAA-MM-DD se o dia existir naquele mês e ano; senão null (ex.: 29/02 fora de ano bissexto). */
function dataExata(ano, mes, dia) {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia ? emTexto(d) : null;
}

/** Hoje em Brasília (UTC-3 fixo, como em api/_lib/caderno/agenda.js). */
export function hojeBrt(agora = new Date()) {
  return emTexto(new Date(new Date(agora).getTime() - 3 * 3600 * 1000));
}

/** Domingo de Páscoa (algoritmo gregoriano anônimo). */
export function pascoa(ano) {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(Date.UTC(ano, Math.floor(n / 31) - 1, (n % 31) + 1));
}

/** Dia em que a data cai no ano (AAAA-MM-DD), ou null se não cair. */
export function dataNoAno(regra, ano) {
  if (regra.tipo === 'fixa') return dataExata(ano, regra.mes, regra.dia);
  if (regra.tipo === 'unica') return regra.data.startsWith(`${ano}-`) ? regra.data : null;
  if (regra.tipo === 'pascoa') return emTexto(new Date(pascoa(ano).getTime() + regra.deslocamento * 86400000));
  // semana: 1 a 4 = n-ésimo dia da semana do mês; 5 = o último.
  if (regra.semana === 5) {
    const fim = new Date(Date.UTC(ano, regra.mes, 0));
    return dataExata(ano, regra.mes, fim.getUTCDate() - ((fim.getUTCDay() - regra.diaSemana + 7) % 7));
  }
  const primeiro = new Date(Date.UTC(ano, regra.mes - 1, 1)).getUTCDay();
  return dataExata(ano, regra.mes, 1 + ((regra.diaSemana - primeiro + 7) % 7) + (regra.semana - 1) * 7);
}

export const MESES = Object.freeze(['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']);
export const DIAS_SEMANA = Object.freeze(['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']);
export const SEMANAS = Object.freeze(['Primeira semana', 'Segunda semana', 'Terceira semana', 'Quarta semana', 'Última semana']);

/** Regra em texto: "25 de dezembro", "2º domingo de maio", "2 dias antes da Páscoa". */
export function descreverRegra(regra) {
  if (regra.tipo === 'fixa') return `${regra.dia} de ${MESES[regra.mes - 1]}`;
  if (regra.tipo === 'unica') return `Só em ${regra.data.split('-').reverse().join('/')}`;
  if (regra.tipo === 'pascoa') {
    const n = Math.abs(regra.deslocamento);
    return n ? `${n} dia${n > 1 ? 's' : ''} ${regra.deslocamento < 0 ? 'antes' : 'depois'} da Páscoa` : 'Domingo de Páscoa';
  }
  const feminino = regra.diaSemana >= 1 && regra.diaSemana <= 5;
  const ordem = regra.semana === 5 ? `Últim${feminino ? 'a' : 'o'}` : `${regra.semana}${feminino ? 'ª' : 'º'}`;
  return `${ordem} ${DIAS_SEMANA[regra.diaSemana]} de ${MESES[regra.mes - 1]}`;
}

/** Próxima ocorrência a partir de hoje, inclusive (AAAA-MM-DD), ou null (data única já passada). */
export function proximaOcorrencia(regra, hoje) {
  const ano = Number(hoje.slice(0, 4));
  // Até 8 anos: 29/02 pode ficar 8 anos sem ocorrer (virada de século).
  for (let a = ano; a <= ano + 8; a += 1) {
    const dia = dataNoAno(regra, a);
    if (dia && dia >= hoje) return dia;
  }
  return null;
}

/* ---------- Validação ---------- */

const RE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TEM_LETRA = /[A-Za-z0-9À-ÖØ-öø-ÿ]/;
const inteiro = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** Identificador a partir do nome ("Dia das Mães" → "dia-das-maes"), sem repetir os já usados. */
export function gerarId(nome, usados = []) {
  const base = String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').slice(0, LIMITES_DATAS.id - 4).replace(/^-+|-+$/g, '') || 'data';
  let id = base;
  for (let n = 2; usados.includes(id); n += 1) id = `${base}-${n}`;
  return id;
}

function validarRegra(r, erros) {
  const erro = (mensagem) => {
    erros.push({ campo: 'regra', mensagem });
    return null;
  };
  if (r?.tipo === 'fixa') {
    // 2028 é bissexto: aceita 29/02.
    if (!inteiro(r.mes, 1, 12) || !inteiro(r.dia, 1, 31) || !dataExata(2028, r.mes, r.dia)) return erro('Escolha um dia e um mês que existam.');
    return { tipo: 'fixa', dia: r.dia, mes: r.mes };
  }
  if (r?.tipo === 'semana') {
    if (!inteiro(r.semana, 1, 5) || !inteiro(r.diaSemana, 0, 6) || !inteiro(r.mes, 1, 12)) return erro('Escolha a semana, o dia da semana e o mês.');
    return { tipo: 'semana', semana: r.semana, diaSemana: r.diaSemana, mes: r.mes };
  }
  if (r?.tipo === 'pascoa') {
    const max = LIMITES_DATAS.deslocamento;
    if (!inteiro(r.deslocamento, -max, max)) return erro(`Use de ${-max} a ${max} dias em relação à Páscoa.`);
    return { tipo: 'pascoa', deslocamento: r.deslocamento };
  }
  if (r?.tipo === 'unica') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof r.data === 'string' ? r.data : '');
    if (!m || !dataExata(Number(m[1]), Number(m[2]), Number(m[3]))) return erro('Escolha uma data válida.');
    return { tipo: 'unica', data: r.data };
  }
  return erro('Escolha quando a data acontece.');
}

/** Valida uma data vinda do CMS. @returns { ok, erros: [{campo, mensagem}], item } */
export function validarData(entrada) {
  const e = entrada && typeof entrada === 'object' ? entrada : {};
  const erros = [];
  const textoDe = (campo, rotulo, obrigatorio) => {
    const valor = typeof e[campo] === 'string' ? e[campo].replace(/\s+/g, ' ').trim() : '';
    if (obrigatorio && !TEM_LETRA.test(valor)) erros.push({ campo, mensagem: `Preencha ${rotulo}.` });
    if (valor.length > LIMITES_DATAS[campo]) erros.push({ campo, mensagem: `Use até ${LIMITES_DATAS[campo]} caracteres.` });
    return valor;
  };
  if (typeof e.id !== 'string' || e.id.length > LIMITES_DATAS.id || !RE_ID.test(e.id)) erros.push({ campo: 'id', mensagem: 'Identificador inválido.' });
  const nome = textoDe('nome', 'o nome da data', true);
  const titulo = textoDe('titulo', 'o título da arte', true);
  const texto = textoDe('texto', 'a mensagem', false);
  const regra = validarRegra(e.regra, erros);
  if (typeof e.tema !== 'string' || !Object.hasOwn(TEMAS, e.tema)) erros.push({ campo: 'tema', mensagem: 'Escolha um tema.' });
  if (!inteiro(e.hora, 0, LIMITES_DATAS.hora)) erros.push({ campo: 'hora', mensagem: `Hora inválida (use de 0 a ${LIMITES_DATAS.hora}).` });
  if (typeof e.ativo !== 'boolean') erros.push({ campo: 'ativo', mensagem: 'Use verdadeiro ou falso.' });
  return {
    ok: erros.length === 0,
    erros,
    item: {
      id: e.id, nome, regra, tema: e.tema, titulo, texto, hora: e.hora, ativo: e.ativo,
    },
  };
}
