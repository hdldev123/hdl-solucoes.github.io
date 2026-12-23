import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, ExternalLink, Flame, Instagram, Mail, Newspaper } from 'lucide-react';
import { proximasColetas, proximasPostagensDetalhadas, validarConfig } from '../../../api/_lib/caderno/agenda.js';
import { enviar, ler, mensagemDe } from '../api.js';
import { rotuloCategoria } from '../../caderno/dados.js';
import { useSessao } from '../Contexto.jsx';
import { formatarData } from '../logica.js';
import {
  ROTULOS_EVENTO, ROTULOS_FLUXO, ROTULOS_FORMATO, ROTULOS_FORMATO_DESEMPENHO, agruparPorDia, dataHoraBrasilia, estadoExecucao, estadoInstagram,
  formatarNumero, formatarPercentual, formatarSegundos, horaBrasilia, horasDoDia, montarCronograma, opcoesIntervalo, resumoDiaInstagram, rotuloHora, rotuloIntervalo, rotuloItem, tempoRelativo,
} from '../agendaLogica.js';
import {
  Botao, Carregando, Mensagem, Pagina, Selo,
} from '../ui.jsx';

const ICONES_TIPO = { coleta: Newspaper, instagram: Instagram, newsletter: Mail };

function Destaque({ titulo, Icone, iso, agora, desligado }) {
  return (
    <div className="adm-cartao adm-agenda-destaque">
      <h3 className="adm-agenda-destaque-titulo"><Icone size={18} aria-hidden="true" /> {titulo}</h3>
      {iso ? (
        <>
          <p className="adm-agenda-destaque-hora"><time dateTime={iso}>{dataHoraBrasilia(iso)}</time></p>
          <p className="adm-ajuda">{tempoRelativo(iso, agora)} · horário de Brasília</p>
        </>
      ) : (
        <p className="adm-agenda-destaque-off">{desligado}</p>
      )}
    </div>
  );
}

function SelectHora({ id, valor, onChange, erro, descricao, desabilitado }) {
  return (
    <select
      id={id}
      className="adm-entrada"
      value={valor}
      onChange={(e) => onChange(Number(e.target.value))}
      aria-invalid={erro ? 'true' : undefined}
      aria-describedby={descricao}
      disabled={desabilitado}
    >
      {horasDoDia().map((h) => <option key={h} value={h}>{rotuloHora(h)}</option>)}
    </select>
  );
}

function Liga({ id, marcado, onChange, children, desabilitado, descricao }) {
  return (
    <label className="adm-check" htmlFor={id}>
      <input id={id} type="checkbox" checked={marcado} onChange={(e) => onChange(e.target.checked)} disabled={desabilitado} aria-describedby={descricao} />
      <span className="adm-check-caixa" aria-hidden="true" />
      <span>{children}</span>
    </label>
  );
}

function Erro({ id, erros }) {
  if (!erros?.length) return null;
  return <p className="adm-campo-erro" id={id}>{erros.join(' ')}</p>;
}

const copiaInstagram = (ig) => ({ ...ig, horarios: (ig.horarios || []).map((h) => ({ ...h })) });
const copiaRadar = (r) => ({ ...r, destinatarios: [...(r?.destinatarios || [])] });
const emailsDoTexto = (texto) => texto.split(/[\n,;]+/).map((e) => e.trim()).filter(Boolean);

function Formulario({ dados, podeEditar, aoSalvar }) {
  const [form, setForm] = useState(() => ({
    coleta: { ...dados.config.coleta }, instagram: copiaInstagram(dados.config.instagram), radar: copiaRadar(dados.config.radar),
  }));
  const [textoEmails, setTextoEmails] = useState(() => (dados.config.radar?.destinatarios || []).join('\n'));
  const [estado, setEstado] = useState({ tipo: '', texto: '' });
  const [salvando, setSalvando] = useState(false);

  const { ok, erros: lista } = useMemo(() => validarConfig(form), [form]);
  const erros = useMemo(() => {
    const m = {};
    for (const e of lista) (m[e.campo] ||= []).push(e.mensagem);
    return m;
  }, [lista]);

  const mudar = (grupo, campo) => (valor) => {
    setForm((f) => ({ ...f, [grupo]: { ...f[grupo], [campo]: valor } }));
    setEstado({ tipo: '', texto: '' });
  };

  const previa = useMemo(() => {
    if (!ok) return null;
    const ultimaPublicacao = dados.historico?.[0]?.publicadoEm || null;
    const agora = new Date(dados.agora);
    const coletas = proximasColetas(form, { agora, ultimaPublicacao, quantidade: 4 });
    const instagram = proximasPostagensDetalhadas(form, {
      agora, ultimaPublicacao, pendentes: dados.pendentesInstagram || 0, quantidade: 3,
    });
    return { coletas, instagram };
  }, [ok, form, dados]);

  const submeter = async (e) => {
    e.preventDefault();
    if (!ok || !podeEditar) return;
    setSalvando(true);
    setEstado({ tipo: '', texto: '' });
    const r = await enviar('agenda', { config: form });
    setSalvando(false);
    if (!r.ok) {
      setEstado({ tipo: 'erro', texto: mensagemDe(r, 'Não foi possível salvar os agendamentos.') });
      return;
    }
    setEstado({ tipo: 'status', texto: 'Agendamentos salvos.' });
    aoSalvar();
  };

  const restaurar = () => {
    setForm({ coleta: { ...dados.padrao.coleta }, instagram: copiaInstagram(dados.padrao.instagram), radar: copiaRadar(dados.padrao.radar) });
    setTextoEmails((dados.padrao.radar?.destinatarios || []).join('\n'));
    setEstado({ tipo: 'info', texto: 'Valores padrão preenchidos. Clique em Salvar para aplicar.' });
  };

  const mudarEmails = (texto) => {
    setTextoEmails(texto);
    mudar('radar', 'destinatarios')(emailsDoTexto(texto));
  };

  const horarios = form.instagram.horarios || [];
  const temReel = horarios.some((h) => h.formato === 'reel');
  const maxHorarios = dados.limites.horarios?.max ?? 6;
  const mudarHorario = (n, campo) => (valor) => {
    mudar('instagram', 'horarios')(horarios.map((h, k) => (k === n ? { ...h, [campo]: valor } : h)));
  };
  const removerHorario = (n) => mudar('instagram', 'horarios')(horarios.filter((_, k) => k !== n));
  const adicionarHorario = () => {
    const usadas = new Set(horarios.map((h) => h.hora));
    const livre = horasDoDia().find((h) => !usadas.has(h)) ?? 0;
    mudar('instagram', 'horarios')([...horarios, { hora: livre, formato: 'carrossel' }]);
  };

  const { coleta: c, instagram: i, radar: r } = form;
  const lim = dados.limites;
  const intervalos = opcoesIntervalo(lim.intervaloHoras);
  const maximos = Array.from({ length: lim.maxPorRodada.max - lim.maxPorRodada.min + 1 }, (_, k) => lim.maxPorRodada.min + k);
  const limitesRadar = lim.radar || { destinatarios: 10, limiteDia: { min: 1, max: 10 } };
  const avisosPorDia = Array.from({ length: limitesRadar.limiteDia.max - limitesRadar.limiteDia.min + 1 }, (_, k) => limitesRadar.limiteDia.min + k);
  const meta = dados.config.meta;
  const ro = !podeEditar;

  return (
    <form className="adm-agenda-form" onSubmit={submeter} noValidate>
      <fieldset className="adm-cartao adm-agenda-grupo" disabled={ro}>
        <legend className="adm-cartao-titulo"><Newspaper size={18} aria-hidden="true" /> Coleta de notícias</legend>
        <Liga id="adm-ag-coleta-ativa" marcado={c.ativa} onChange={mudar('coleta', 'ativa')}>Coleta ligada</Liga>
        <div className="adm-agenda-linha">
          <div className="adm-campo">
            <label className="adm-rotulo" htmlFor="adm-ag-coleta-inicio">Início da janela</label>
            <SelectHora id="adm-ag-coleta-inicio" valor={c.horaInicio} onChange={mudar('coleta', 'horaInicio')} erro={erros['coleta.horaInicio']} descricao="adm-ag-coleta-inicio-erro" />
            <Erro id="adm-ag-coleta-inicio-erro" erros={erros['coleta.horaInicio']} />
          </div>
          <div className="adm-campo">
            <label className="adm-rotulo" htmlFor="adm-ag-coleta-fim">Fim da janela</label>
            <SelectHora id="adm-ag-coleta-fim" valor={c.horaFim} onChange={mudar('coleta', 'horaFim')} erro={erros['coleta.horaFim']} descricao="adm-ag-coleta-fim-erro" />
            <Erro id="adm-ag-coleta-fim-erro" erros={erros['coleta.horaFim']} />
          </div>
        </div>
        <div className="adm-agenda-linha">
          <div className="adm-campo">
            <label className="adm-rotulo" htmlFor="adm-ag-intervalo">Intervalo mínimo entre notícias</label>
            <select
              id="adm-ag-intervalo"
              className="adm-entrada"
              value={c.intervaloHoras}
              onChange={(e) => mudar('coleta', 'intervaloHoras')(Number(e.target.value))}
              aria-invalid={erros['coleta.intervaloHoras'] ? 'true' : undefined}
              aria-describedby="adm-ag-intervalo-erro"
            >
              {intervalos.map((v) => <option key={v} value={v}>{rotuloIntervalo(v)}</option>)}
            </select>
            <Erro id="adm-ag-intervalo-erro" erros={erros['coleta.intervaloHoras']} />
          </div>
          <div className="adm-campo">
            <label className="adm-rotulo" htmlFor="adm-ag-max">Máximo de notícias por rodada</label>
            <select
              id="adm-ag-max"
              className="adm-entrada"
              value={c.maxPorRodada}
              onChange={(e) => mudar('coleta', 'maxPorRodada')(Number(e.target.value))}
              aria-invalid={erros['coleta.maxPorRodada'] ? 'true' : undefined}
              aria-describedby="adm-ag-max-erro"
            >
              {maximos.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
            <Erro id="adm-ag-max-erro" erros={erros['coleta.maxPorRodada']} />
          </div>
        </div>
      </fieldset>

      <fieldset className="adm-cartao adm-agenda-grupo" disabled={ro}>
        <legend className="adm-cartao-titulo"><Instagram size={18} aria-hidden="true" /> Postagem no Instagram</legend>
        <Liga id="adm-ag-ig-ativo" marcado={i.ativo} onChange={mudar('instagram', 'ativo')}>Postagem ligada</Liga>
        <div className="adm-agenda-linha">
          <div className="adm-campo">
            <label className="adm-rotulo" htmlFor="adm-ag-ig-inicio">Início da janela</label>
            <SelectHora id="adm-ag-ig-inicio" valor={i.horaInicio} onChange={mudar('instagram', 'horaInicio')} erro={erros['instagram.horaInicio']} descricao="adm-ag-ig-inicio-erro adm-ag-ig-janela-ajuda" />
            <Erro id="adm-ag-ig-inicio-erro" erros={erros['instagram.horaInicio']} />
          </div>
          <div className="adm-campo">
            <label className="adm-rotulo" htmlFor="adm-ag-ig-fim">Fim da janela</label>
            <SelectHora id="adm-ag-ig-fim" valor={i.horaFim} onChange={mudar('instagram', 'horaFim')} erro={erros['instagram.horaFim']} descricao="adm-ag-ig-fim-erro adm-ag-ig-janela-ajuda" />
            <Erro id="adm-ag-ig-fim-erro" erros={erros['instagram.horaFim']} />
          </div>
        </div>
        <p className="adm-ajuda" id="adm-ag-ig-janela-ajuda">
          A janela vale para os Stories automáticos (e para o modo antigo, sem horários fixos). Os carrosséis dos
          horários fixos saem mesmo fora dela.
        </p>
        <Liga id="adm-ag-ig-stories" marcado={i.stories !== false} onChange={mudar('instagram', 'stories')} descricao="adm-ag-ig-stories-ajuda">Stories automáticos</Liga>
        <p className="adm-ajuda" id="adm-ag-ig-stories-ajuda">
          Cada notícia nova publicada no site vira um Story com a arte da notícia, até 2 por coleta, só dentro da janela.
          A API do Instagram só publica nos Stories a arte da notícia, sem link para o post. Para um story
          clicável, que leva à postagem, compartilhe pelo app (avião de papel → &quot;Adicionar post ao seu
          story&quot;) e deixe esta opção desligada.
        </p>
        <Liga id="adm-ag-ig-trial" marcado={i.trialReels !== false} onChange={mudar('instagram', 'trialReels')} descricao="adm-ag-ig-trial-ajuda">
          Publicar Reels como teste (Trial Reels): aparecem primeiro só para quem não segue o perfil
        </Liga>
        <p className="adm-ajuda" id="adm-ag-ig-trial-ajuda">
          {temReel
            ? 'Vale para os horários com Reel automático: o Reel aparece primeiro para quem não segue o perfil e só vai para os seguidores se for bem.'
            : 'Nenhum horário usa Reel automático hoje, então esta opção não muda nada. Ela só vale para horários com o formato Reel automático.'}
        </p>

        <div className="adm-campo" role="group" aria-labelledby="adm-ag-ig-horarios-titulo">
          <p className="adm-rotulo" id="adm-ag-ig-horarios-titulo">Horários fixos</p>
          {horarios.length === 0 && <p className="adm-ajuda">Nenhum horário fixo: modo antigo, com um carrossel depois de cada coleta.</p>}
          {horarios.map((h, n) => (
            <div className="adm-agenda-linha adm-agenda-linha--horario" key={n}>
              <div className="adm-campo">
                <label className="adm-rotulo" htmlFor={`adm-ag-ig-h-${n}-hora`}>{`Hora do horário ${n + 1}`}</label>
                <SelectHora id={`adm-ag-ig-h-${n}-hora`} valor={h.hora} onChange={mudarHorario(n, 'hora')} erro={erros['instagram.horarios']} descricao="adm-ag-ig-horarios-erro" />
              </div>
              <div className="adm-campo">
                <label className="adm-rotulo" htmlFor={`adm-ag-ig-h-${n}-formato`}>{`Formato do horário ${n + 1}`}</label>
                <select
                  id={`adm-ag-ig-h-${n}-formato`}
                  className="adm-entrada"
                  value={h.formato}
                  onChange={(e) => mudarHorario(n, 'formato')(e.target.value)}
                  aria-invalid={erros['instagram.horarios'] ? 'true' : undefined}
                  aria-describedby="adm-ag-ig-horarios-erro"
                >
                  {Object.entries(ROTULOS_FORMATO).map(([v, rotulo]) => <option key={v} value={v}>{rotulo}</option>)}
                </select>
              </div>
              <Botao type="button" className="adm-botao adm-botao--secundario" onClick={() => removerHorario(n)} aria-label={`Remover horário ${n + 1}`}>
                Remover
              </Botao>
            </div>
          ))}
          <Erro id="adm-ag-ig-horarios-erro" erros={erros['instagram.horarios']} />
          <Botao type="button" className="adm-botao adm-botao--secundario" onClick={adicionarHorario} disabled={horarios.length >= maxHorarios}>
            Adicionar horário
          </Botao>
          <p className="adm-ajuda">
            Em cada horário (sempre aos 30 minutos, horário de Brasília), o sistema escolhe, entre as notícias das
            últimas 24 horas que ainda não viraram carrossel, a de maior potencial: editoria, empresa conhecida,
            ligação com o Brasil, se é recente e, com o tempo, o desempenho medido de cada editoria. As outras notícias
            continuam no site e nos Stories. Sem horários, volta o modo antigo: um carrossel depois de cada coleta.
          </p>
        </div>
        <p className="adm-ajuda">
          O Reel automático é opcional. O padrão publica só carrosséis às 07h30 e 19h30: para ter Reel automático,
          adicione um horário com o formato Reel automático.
        </p>
        <ul className="adm-ajuda adm-lista-simples">
          <li>A postagem só acontece se a variável INSTAGRAM_ATIVO do GitHub também estiver ligada.</li>
        </ul>
        <Mensagem tipo="info">
          <p><strong>Como fica um dia com esta configuração</strong></p>
          <ul className="adm-lista-simples">{resumoDiaInstagram(i).map((l) => <li key={l}>{l}</li>)}</ul>
        </Mensagem>
      </fieldset>

      <fieldset className="adm-cartao adm-agenda-grupo" disabled={ro}>
        <legend className="adm-cartao-titulo"><Flame size={18} aria-hidden="true" /> Radar de assunto quente</legend>
        <Liga id="adm-ag-radar-ativo" marcado={r.avisoAtivo} onChange={mudar('radar', 'avisoAtivo')}>
          Avisar o plantão por e-mail quando surgir um assunto quente
        </Liga>
        <Erro id="adm-ag-radar-ativo-erro" erros={erros['radar.avisoAtivo']} />
        <div className="adm-campo">
          <label className="adm-rotulo" htmlFor="adm-ag-radar-emails">E-mails do plantão</label>
          <textarea
            id="adm-ag-radar-emails"
            className="adm-entrada"
            rows={4}
            value={textoEmails}
            onChange={(e) => mudarEmails(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={erros['radar.destinatarios'] ? 'true' : undefined}
            aria-describedby={`adm-ag-radar-emails-ajuda${erros['radar.destinatarios'] ? ' adm-ag-radar-emails-erro' : ''}`}
          />
          <p className="adm-ajuda" id="adm-ag-radar-emails-ajuda">Um e-mail por linha, até {limitesRadar.destinatarios}.</p>
          <Erro id="adm-ag-radar-emails-erro" erros={erros['radar.destinatarios']} />
        </div>
        <div className="adm-agenda-linha">
          <div className="adm-campo">
            <label className="adm-rotulo" htmlFor="adm-ag-radar-limite">Máximo de avisos por dia</label>
            <select
              id="adm-ag-radar-limite"
              className="adm-entrada"
              value={r.limiteDia}
              onChange={(e) => mudar('radar', 'limiteDia')(Number(e.target.value))}
              aria-invalid={erros['radar.limiteDia'] ? 'true' : undefined}
              aria-describedby="adm-ag-radar-limite-erro"
            >
              {avisosPorDia.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
            <Erro id="adm-ag-radar-limite-erro" erros={erros['radar.limiteDia']} />
          </div>
        </div>
        <div className="adm-agenda-linha">
          <div className="adm-campo">
            <label className="adm-rotulo" htmlFor="adm-ag-radar-inicio">Início da janela</label>
            <SelectHora id="adm-ag-radar-inicio" valor={r.horaInicio} onChange={mudar('radar', 'horaInicio')} erro={erros['radar.horaInicio']} descricao="adm-ag-radar-inicio-erro" />
            <Erro id="adm-ag-radar-inicio-erro" erros={erros['radar.horaInicio']} />
          </div>
          <div className="adm-campo">
            <label className="adm-rotulo" htmlFor="adm-ag-radar-fim">Fim da janela</label>
            <SelectHora id="adm-ag-radar-fim" valor={r.horaFim} onChange={mudar('radar', 'horaFim')} erro={erros['radar.horaFim']} descricao="adm-ag-radar-fim-erro" />
            <Erro id="adm-ag-radar-fim-erro" erros={erros['radar.horaFim']} />
          </div>
        </div>
        <p className="adm-ajuda">
          O radar é atualizado a cada coleta. Um assunto vira quente quando 3 ou mais veículos o cobrem com placar alto.
          Cada assunto quente é avisado uma vez, com o kit de produção do Reel.
        </p>
      </fieldset>

      <section className="adm-cartao adm-agenda-previa" aria-labelledby="adm-ag-previa">
        <h3 className="adm-cartao-titulo" id="adm-ag-previa">Prévia com esta configuração</h3>
        {!ok && <p className="adm-ajuda">Corrija os campos destacados para ver a prévia.</p>}
        {ok && previa && (
          <>
            <p>
              {previa.coletas.length
                ? <>Com esta configuração, as próximas notícias sairiam às{' '}
                  <strong>{previa.coletas.map((t) => `${dataHoraBrasilia(t)}`).join(', ')}</strong>.</>
                : 'Com esta configuração, a coleta não publica nenhuma notícia.'}
            </p>
            <p>
              {previa.instagram.length
                ? <>Posts no Instagram previstos: <strong>{previa.instagram.map((p) => `${dataHoraBrasilia(p.iso)} (${ROTULOS_FORMATO[p.formato] || 'Carrossel'})`).join(', ')}</strong>.</>
                : 'Com esta configuração, não há posts no Instagram previstos.'}
            </p>
            <p className="adm-ajuda">Horários de Brasília, aproximados: supõem que cada rodada elegível publica uma notícia.</p>
          </>
        )}
      </section>

      <div className="adm-agenda-acoes">
        <Botao type="submit" className="adm-botao adm-botao--primario" carregando={salvando} disabled={ro || !ok} aria-describedby={ro ? 'adm-ag-sem-permissao' : undefined}>
          Salvar agendamentos
        </Botao>
        <Botao type="button" className="adm-botao adm-botao--secundario" onClick={restaurar} disabled={ro || salvando}>
          Restaurar padrão
        </Botao>
      </div>
      {ro && <p className="adm-ajuda" id="adm-ag-sem-permissao">Só administradores e editores alteram os agendamentos.</p>}
      <div aria-live="polite" className="adm-agenda-estado">
        {salvando && <p className="adm-ajuda">Salvando…</p>}
        {estado.tipo === 'status' && <p className="adm-agenda-ok">{estado.texto}</p>}
        {estado.tipo === 'info' && <p className="adm-ajuda">{estado.texto}</p>}
        {estado.tipo === 'erro' && <p className="adm-campo-erro" role="alert">{estado.texto}</p>}
      </div>
      {meta?.atualizadoEm && (
        <p className="adm-ajuda">
          Atualizado por {meta.atualizadoPor || 'alguém'} em {formatarData(meta.atualizadoEm)}.
        </p>
      )}
    </form>
  );
}

function TabelaDesempenho({ legenda, colunas, linhas }) {
  return (
    <div className="adm-tabela-rolagem">
      <table className="adm-tabela adm-tabela--desempenho">
        <caption className="adm-sr">{legenda}</caption>
        <thead>
          <tr>{colunas.map((c, i) => <th scope="col" key={c} className={i > 0 ? 'adm-num' : undefined}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.chave}>
              {l.celulas.map((c, k) => (k === 0
                ? <th scope="row" key={k}>{c}</th>
                : <td key={k} className="adm-num">{c}</td>))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const FORMATOS_COM_TEMPO = new Set(['reel', 'reel-autoral']);

// Post do Instagram (Reel autoral) ou notícia do Caderno (carrossel e Reel da automação).
function linkDoPost(m) {
  if (m.permalink) return m.permalink;
  if ((m.formato === 'carrossel' || m.formato === 'reel') && /^[a-z0-9-]+$/.test(m.slug || '')) return `/caderno/${m.slug}/`;
  return null;
}

function Desempenho({ desempenho }) {
  if (!desempenho) return null;
  const rotuloFormato = (f) => ROTULOS_FORMATO_DESEMPENHO[f] || f;
  const comTempo = desempenho.porFormato?.some((f) => FORMATOS_COM_TEMPO.has(f.formato));
  return (
    <section aria-labelledby="adm-ag-desempenho" className="adm-desempenho-secao">
      <h2 className="adm-agenda-secao" id="adm-ag-desempenho">Desempenho no Instagram (últimos 30 dias)</h2>
      {desempenho.total === 0 ? (
        <p className="adm-vazio">
          Ainda não há métricas. Elas aparecem 48 h depois de cada post e exigem a permissão de insights no token da Meta.
        </p>
      ) : (
        <>
          <p className="adm-ajuda" role="status">
            {formatarNumero(desempenho.total)} posts medidos. Envios e salvamentos aparecem em porcentagem do alcance: é o sinal que o Instagram mais usa para mostrar o post a quem não segue a conta.
          </p>
          <div className="adm-desempenho">
            <div className="adm-cartao">
              <h3 className="adm-agenda-dia">Por editoria</h3>
              <TabelaDesempenho
                legenda="Desempenho por editoria"
                colunas={['Editoria', 'Posts', 'Alcance médio', 'Envios', 'Salvos']}
                linhas={desempenho.porEditoria.map((e) => ({
                  chave: e.categoria,
                  celulas: [rotuloCategoria(e.categoria), formatarNumero(e.posts), formatarNumero(e.alcanceMedio), formatarPercentual(e.taxaEnvios), formatarPercentual(e.taxaSalvamentos)],
                }))}
              />
            </div>
            <div className="adm-cartao">
              <h3 className="adm-agenda-dia">Por horário</h3>
              <TabelaDesempenho
                legenda="Desempenho por horário de publicação"
                colunas={['Horário', 'Posts', 'Alcance médio', 'Envios']}
                linhas={desempenho.porHora.map((h) => ({
                  chave: h.hora,
                  celulas: [rotuloHora(h.hora), formatarNumero(h.posts), formatarNumero(h.alcanceMedio), formatarPercentual(h.taxaEnvios)],
                }))}
              />
            </div>
            <div className="adm-cartao">
              <h3 className="adm-agenda-dia">Por formato</h3>
              <TabelaDesempenho
                legenda="Desempenho por formato"
                colunas={['Formato', 'Posts', 'Alcance médio', 'Envios', 'Salvos', ...(comTempo ? ['Tempo assistido'] : [])]}
                linhas={desempenho.porFormato.map((f) => ({
                  chave: f.formato,
                  celulas: [
                    rotuloFormato(f.formato), formatarNumero(f.posts), formatarNumero(f.alcanceMedio), formatarPercentual(f.taxaEnvios), formatarPercentual(f.taxaSalvamentos),
                    ...(comTempo ? [formatarSegundos(f.tempoMedioAssistidoSeg)] : []),
                  ],
                }))}
              />
            </div>
            <div className="adm-cartao">
              <h3 className="adm-agenda-dia">Melhores posts</h3>
              <ol className="adm-desempenho-melhores">
                {desempenho.melhores.map((m) => {
                  const href = linkDoPost(m);
                  const externo = Boolean(m.permalink);
                  const nome = m.titulo || m.slug;
                  return (
                    <li key={`${m.formato}-${m.slug}`}>
                      {href ? (
                        <a className="adm-desempenho-titulo" href={href} {...(externo ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                          {nome}
                          {externo && <><ExternalLink size={14} aria-hidden="true" /><span className="adm-sr"> (abre em nova aba)</span></>}
                        </a>
                      ) : <span>{nome}</span>}
                      <span className="adm-mudo">
                        {[rotuloFormato(m.formato), m.categoria ? rotuloCategoria(m.categoria) : null, `alcance ${formatarNumero(m.alcance)}`, `${formatarPercentual(m.taxaEnvios)} de envios`].filter(Boolean).join(' · ')}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default function Agendamentos() {
  const { pode } = useSessao();
  const [estado, setEstado] = useState({ carregando: true, dados: null, erro: '' });
  const [versao, setVersao] = useState(0);

  const carregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    let vivo = true;
    ler('agenda').then((r) => {
      if (!vivo) return;
      if (r.ok) setEstado({ carregando: false, dados: r.dados, erro: '' });
      else setEstado((e) => ({ carregando: false, dados: e.dados, erro: mensagemDe(r, 'Não foi possível carregar os agendamentos.') }));
    });
    return () => { vivo = false; };
  }, [versao]);

  const { dados } = estado;
  const cronograma = useMemo(() => (dados ? agruparPorDia(montarCronograma(dados.previsao), dados.agora) : []), [dados]);

  return (
    <Pagina
      titulo="Agendamentos do Caderno"
      migalhas={[{ rotulo: 'Relatórios' }]}
      descricao="O Caderno HDL coleta notícias automaticamente dentro de uma janela de horário e as publica no Instagram logo depois. Aqui você vê o que vem pela frente e ajusta os parâmetros."
    >
      {estado.carregando && !dados && <Carregando />}
      {estado.erro && <Mensagem tipo="erro"><p>{estado.erro}</p></Mensagem>}
      {dados && (
        <div className="adm-agenda">
          <div className="adm-agenda-destaques">
            <Destaque titulo="Próxima notícia" Icone={Newspaper} iso={dados.previsao.coletas[0]} agora={dados.agora} desligado="Coleta desligada" />
            <Destaque titulo="Próximo post no Instagram" Icone={Instagram} iso={dados.previsao.instagram[0]} agora={dados.agora} desligado="Instagram desligado" />
            <Destaque titulo="Próxima newsletter" Icone={Mail} iso={dados.previsao.newsletter[0]} agora={dados.agora} desligado="Sem envio previsto" />
          </div>

          {dados.avisos.length > 0 && (
            <Mensagem tipo="aviso">
              <ul className="adm-lista-simples">{dados.avisos.map((a) => <li key={a}>{a}</li>)}</ul>
            </Mensagem>
          )}

          <section aria-labelledby="adm-ag-proximos">
            <h2 className="adm-agenda-secao" id="adm-ag-proximos"><CalendarClock size={18} aria-hidden="true" /> Próximos horários</h2>
            {cronograma.length === 0 ? <p className="adm-vazio">Nenhum horário previsto.</p> : (
              <div className="adm-agenda-dias">
                {cronograma.map((g) => (
                  <div className="adm-cartao" key={g.chave}>
                    <h3 className="adm-agenda-dia">{g.rotulo}</h3>
                    <ul className="adm-agenda-lista">
                      {g.itens.map((it) => {
                        const Icone = ICONES_TIPO[it.tipo];
                        return (
                          <li key={`${it.tipo}-${it.iso}`}>
                            <time dateTime={it.iso} className="adm-nowrap">{horaBrasilia(it.iso)}</time>
                            <Icone size={16} aria-hidden="true" />
                            <span>{rotuloItem(it)}</span>
                            <span className="adm-mudo">{tempoRelativo(it.iso, dados.agora)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="adm-ag-noticias">
            <h2 className="adm-agenda-secao" id="adm-ag-noticias">Últimas notícias</h2>
            {dados.pendentesInstagram > 0 && (
              <p className="adm-ajuda" role="status">
                {dados.curadoria
                  ? `${dados.pendentesInstagram} ${dados.pendentesInstagram === 1 ? 'notícia das últimas 24 h aguarda' : 'notícias das últimas 24 h aguardam'} curadoria para os horários fixos.`
                  : dados.pendentesInstagram === 1
                    ? '1 notícia das últimas 12 h ainda não foi postada no Instagram.'
                    : `${dados.pendentesInstagram} notícias das últimas 12 h ainda não foram postadas no Instagram.`}
              </p>
            )}
            {dados.historico.length === 0 ? <p className="adm-vazio">Nenhuma notícia para mostrar.</p> : (
              <div className="adm-tabela-rolagem">
                <table className="adm-tabela">
                  <caption className="adm-sr">Últimas notícias do Caderno e situação no Instagram</caption>
                  <thead>
                    <tr>
                      <th scope="col">Notícia</th>
                      <th scope="col">Publicada em</th>
                      <th scope="col">Instagram</th>
                      <th scope="col">Reel e Story</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dados.historico.map((n) => {
                      const s = estadoInstagram(n, dados.agora);
                      return (
                        <tr key={n.slug}>
                          <td>{n.titulo}{n.categoria && <> <span className="adm-mudo">· {rotuloCategoria(n.categoria)}</span></>}</td>
                          <td className="adm-nowrap"><time dateTime={n.publicadoEm}>{dataHoraBrasilia(n.publicadoEm)}</time></td>
                          <td><Selo tipo={s.tipo}>{s.texto}</Selo></td>
                          <td>
                            {n.instagram?.reel && <Selo tipo="ok">Reel</Selo>}
                            {n.instagram?.reel && n.instagram?.story && ' '}
                            {n.instagram?.story && <Selo tipo="ok">Story</Selo>}
                            {!n.instagram?.reel && !n.instagram?.story && <span className="adm-mudo">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <Desempenho desempenho={dados.desempenho} />

          {dados.execucoes.length > 0 && (
            <section aria-labelledby="adm-ag-exec">
              <h2 className="adm-agenda-secao" id="adm-ag-exec">Execuções recentes</h2>
              <div className="adm-tabela-rolagem">
                <table className="adm-tabela">
                  <caption className="adm-sr">Execuções recentes da coleta e do Instagram</caption>
                  <thead>
                    <tr>
                      <th scope="col">Fluxo</th>
                      <th scope="col">Situação</th>
                      <th scope="col">Quando</th>
                      <th scope="col">Origem</th>
                      <th scope="col"><span className="adm-sr">Detalhes</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {dados.execucoes.map((x) => {
                      const s = estadoExecucao(x.status, x.conclusao);
                      return (
                        <tr key={`${x.fluxo}-${x.criadoEm}-${x.url}`}>
                          <td>{ROTULOS_FLUXO[x.fluxo] || x.fluxo}</td>
                          <td><Selo tipo={s.tipo}>{s.texto}</Selo></td>
                          <td className="adm-nowrap"><time dateTime={x.criadoEm}>{dataHoraBrasilia(x.criadoEm)}</time></td>
                          <td>{ROTULOS_EVENTO[x.evento] || x.evento || '—'}</td>
                          <td className="adm-celula-acao">
                            {x.url && (
                              <a className="adm-agenda-link" href={x.url} target="_blank" rel="noopener noreferrer">
                                Ver no GitHub <ExternalLink size={14} aria-hidden="true" />
                                <span className="adm-sr"> (abre em nova aba)</span>
                              </a>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section aria-labelledby="adm-ag-config">
            <h2 className="adm-agenda-secao" id="adm-ag-config">Configuração</h2>
            <Formulario dados={dados} podeEditar={pode('agenda.editar')} aoSalvar={carregar} />
          </section>
        </div>
      )}
    </Pagina>
  );
}
