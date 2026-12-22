import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ClipboardCopy, ExternalLink, Flame, RefreshCw, Sparkles } from 'lucide-react';
import { enviar, ler, mensagemDe } from '../api.js';
import { useSessao } from '../Contexto.jsx';
import { dataHoraBrasilia, tempoRelativo } from '../agendaLogica.js';
import {
  Botao, Carregando, Mensagem, Pagina, Selo,
} from '../ui.jsx';

const NIVEIS = {
  quente: { rotulo: 'Quente', tipo: 'erro' },
  morno: { rotulo: 'Morno', tipo: 'aviso' },
  frio: { rotulo: 'Frio', tipo: 'info' },
};

const ROTULOS_FORMATO = {
  'recorte-quente': 'Recorte quente comentado',
  testei: 'Testei pra você',
  'explica-60s': 'Explica em 60 segundos',
  'opiniao-dev': 'Opinião de dev',
  'humor-dev': 'Humor de dev',
};

export function textoDoRoteiro(kit) {
  const cenas = (kit.roteiro || []).map((c) => [
    `Cena ${c.cena} (${c.segundos} s)`,
    `Fala: ${c.fala}`,
    `Na tela: ${c.tela}`,
  ].join('\n'));
  return [`Formato: ${ROTULOS_FORMATO[kit.formato] || kit.formato}`, ...cenas, `Total: ${kit.duracaoSegundos} s`].join('\n\n');
}

function BotaoCopiar({ rotulo, texto }) {
  const [estado, setEstado] = useState('');
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setEstado('Copiado');
    } catch {
      setEstado('Não foi possível copiar. Selecione o texto e copie manualmente.');
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setEstado(''), 4000);
  };

  return (
    <span className="adm-radar-copiar">
      <button type="button" className="adm-botao adm-botao--secundario" onClick={copiar}>
        <ClipboardCopy size={16} aria-hidden="true" /> {rotulo}
      </button>
      <span className="adm-ajuda" role="status" aria-live="polite">
        {estado === 'Copiado' && <Check size={14} aria-hidden="true" />}{estado}
      </span>
    </span>
  );
}

function PainelKit({ id, kit, podeGerar, gerando, aoRegerar, titulo }) {
  const cabecalho = useRef(null);
  useEffect(() => { cabecalho.current?.focus(); }, []);

  return (
    <div className="adm-cartao" id={id} role="region" aria-labelledby={`${id}-titulo`}>
      <h3 className="adm-cartao-titulo" id={`${id}-titulo`} tabIndex={-1} ref={cabecalho}>Kit de Reel: {titulo}</h3>
      <p className="adm-ajuda">
        Gerado em <time dateTime={kit.geradoEm}>{dataHoraBrasilia(kit.geradoEm)}</time> (horário de Brasília). Revise antes de gravar.
      </p>

      <h4>Formato</h4>
      <p><strong>{ROTULOS_FORMATO[kit.formato] || kit.formato}</strong></p>
      <p>{kit.motivoFormato}</p>

      <h4>Ganchos</h4>
      <ol>{(kit.ganchos || []).map((g) => <li key={g}>{g}</li>)}</ol>

      <h4>Roteiro</h4>
      <div className="adm-tabela-rolagem">
        <table className="adm-tabela">
          <caption className="adm-sr">Roteiro do Reel, cena por cena</caption>
          <thead>
            <tr><th scope="col">Cena</th><th scope="col">Fala</th><th scope="col">Na tela</th><th scope="col">Segundos</th></tr>
          </thead>
          <tbody>
            {(kit.roteiro || []).map((c) => (
              <tr key={c.cena}><th scope="row">{c.cena}</th><td>{c.fala}</td><td>{c.tela}</td><td>{c.segundos}</td></tr>
            ))}
          </tbody>
          <tfoot>
            <tr><th scope="row" colSpan={3}>Total</th><td>{kit.duracaoSegundos} s</td></tr>
          </tfoot>
        </table>
      </div>

      <h4>Imagem oficial</h4>
      <ul>{(kit.imagemOficial || []).map((i) => <li key={i.onde}><strong>{i.onde}:</strong> {i.dica}</li>)}</ul>

      <h4>Direitos</h4>
      <Mensagem tipo="aviso"><p>{kit.direitos}</p></Mensagem>

      <h4>Legenda</h4>
      <pre className="adm-radar-legenda">{kit.legenda}</pre>

      <div className="adm-radar-acoes">
        <BotaoCopiar rotulo="Copiar roteiro" texto={textoDoRoteiro(kit)} />
        <BotaoCopiar rotulo="Copiar legenda" texto={kit.legenda} />
        {podeGerar && (
          <Botao className="adm-botao adm-botao--secundario" carregando={gerando} onClick={aoRegerar}>
            <RefreshCw size={16} aria-hidden="true" /> Gerar de novo
          </Botao>
        )}
      </div>
    </div>
  );
}

function Fontes({ veiculos }) {
  return (
    <ul className="adm-lista-simples">
      {veiculos.map((v) => (
        <li key={v.url}>
          <a href={v.url} target="_blank" rel="noopener noreferrer">
            {v.nome}<span className="adm-sr"> (abre em nova aba)</span> <ExternalLink size={12} aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function Radar() {
  const { pode } = useSessao();
  const podeGerar = pode('agenda.editar');
  const [estado, setEstado] = useState({ carregando: true, dados: null, erro: '' });
  const [kits, setKits] = useState({});
  const [aberto, setAberto] = useState(null);
  const [gerando, setGerando] = useState(null);
  const [gerandoModo, setGerandoModo] = useState('gerar');
  const [erroKit, setErroKit] = useState({ chave: '', texto: '' });

  const carregar = useCallback(() => {
    let vivo = true;
    ler('radar').then((r) => {
      if (!vivo) return;
      if (r.ok) setEstado({ carregando: false, dados: r.dados, erro: '' });
      else setEstado((e) => ({ carregando: false, dados: e.dados, erro: mensagemDe(r, 'Não foi possível carregar o radar.') }));
    });
    return () => { vivo = false; };
  }, []);

  useEffect(() => carregar(), [carregar]);

  const abrirKit = async (assunto, regerar = false) => {
    const { chave } = assunto;
    if (!regerar && kits[chave]) {
      setAberto((a) => (a === chave ? null : chave));
      return;
    }
    const soLer = !regerar && !podeGerar;
    const lerExistente = !regerar && Boolean(assunto.kitDisponivel);
    setGerandoModo(soLer || lerExistente ? 'ler' : 'gerar');
    setGerando(chave);
    setErroKit({ chave: '', texto: '' });
    const r = soLer || lerExistente ? await ler('radar-kit', { chave }) : await enviar('radar-kit', { chave, regerar });
    setGerando(null);
    if (!r.ok) {
      setErroKit({ chave, texto: mensagemDe(r, 'Não foi possível gerar o kit.') });
      return;
    }
    setKits((k) => ({ ...k, [chave]: r.dados.kit }));
    setAberto(chave);
  };

  const { dados } = estado;
  const assuntos = dados?.radar?.assuntos || [];
  const atualizadoEm = dados?.radar?.atualizadoEm;

  return (
    <Pagina
      titulo="Radar de assunto quente"
      migalhas={[{ rotulo: 'Relatórios' }]}
      descricao="Os assuntos mais comentados pelos veículos nas últimas 30 horas, atualizados a cada coleta. Use para decidir o próximo Reel autoral."
    >
      {estado.carregando && !dados && <Carregando />}
      {estado.erro && <Mensagem tipo="erro"><p>{estado.erro}</p></Mensagem>}
      {dados?.avisos?.length > 0 && (
        <Mensagem tipo="aviso"><ul className="adm-lista-simples">{dados.avisos.map((a) => <li key={a}>{a}</li>)}</ul></Mensagem>
      )}
      {dados && (
        <>
          <p className="adm-ajuda">
            {atualizadoEm
              ? <>Atualizado {tempoRelativo(atualizadoEm, dados.agora)} (<time dateTime={atualizadoEm}>{dataHoraBrasilia(atualizadoEm)}</time>, horário de Brasília).</>
              : 'Ainda sem atualização.'}
          </p>
          {assuntos.length === 0 ? (
            <p className="adm-vazio">O radar ainda não tem assuntos. Ele é preenchido na próxima coleta.</p>
          ) : (
            <div className="adm-tabela-rolagem">
              <table className="adm-tabela">
                <caption className="adm-sr">Assuntos do radar, do mais comentado para o menos comentado</caption>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Assunto</th>
                    <th scope="col">Nível</th>
                    <th scope="col">Placar</th>
                    <th scope="col">Veículos</th>
                    <th scope="col">Apareceu</th>
                    <th scope="col">Fontes</th>
                    <th scope="col">Reel</th>
                  </tr>
                </thead>
                <tbody>
                  {assuntos.map((a, i) => {
                    const nivel = NIVEIS[a.nivel] || NIVEIS.frio;
                    const id = `adm-radar-kit-${i}`;
                    const kit = kits[a.chave];
                    const disponivel = Boolean(kit) || a.kitDisponivel;
                    const aberta = aberto === a.chave && kit;
                    return [
                      <tr key={a.chave}>
                        <td>{i + 1}</td>
                        <th scope="row">
                          {a.tituloPt || a.titulo}
                          {a.tituloPt && <div className="adm-ajuda">Manchete original: {a.titulo}</div>}
                          {a.slug && <div><a href={`/caderno/${a.slug}`} target="_blank" rel="noopener noreferrer">Virou notícia<span className="adm-sr"> (abre em nova aba)</span></a></div>}
                        </th>
                        <td><Selo tipo={nivel.tipo}>{a.nivel === 'quente' && <Flame size={12} aria-hidden="true" />} {nivel.rotulo}</Selo></td>
                        <td>{a.placar}</td>
                        <td>{a.nVeiculos}</td>
                        <td>{tempoRelativo(a.primeiroVisto, dados.agora) || '—'}</td>
                        <td><Fontes veiculos={a.veiculos || []} /></td>
                        <td>
                          {(disponivel || podeGerar) ? (
                            <Botao
                              className="adm-botao adm-botao--secundario"
                              carregando={gerando === a.chave}
                              aria-expanded={kit ? Boolean(aberta) : undefined}
                              aria-controls={kit ? id : undefined}
                              onClick={() => abrirKit(a)}
                            >
                              <Sparkles size={16} aria-hidden="true" /> {disponivel ? 'Ver kit' : 'Gerar kit de Reel'}
                            </Botao>
                          ) : <span className="adm-mudo">Sem kit</span>}
                          {gerando === a.chave && <p className="adm-ajuda" role="status">{gerandoModo === 'ler' ? 'Carregando o kit…' : 'Gerando o kit (pode levar até 1 minuto)…'}</p>}
                          {erroKit.chave === a.chave && <p className="adm-campo-erro" role="alert">{erroKit.texto}</p>}
                        </td>
                      </tr>,
                      aberta && (
                        <tr key={`${a.chave}-kit`}>
                          <td colSpan={8}>
                            <PainelKit
                              id={id}
                              kit={kit}
                              titulo={a.titulo}
                              podeGerar={podeGerar}
                              gerando={gerando === a.chave}
                              aoRegerar={() => abrirKit(a, true)}
                            />
                          </td>
                        </tr>
                      ),
                    ];
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Pagina>
  );
}
