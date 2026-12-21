// Colmeia (docs/jogos/colmeia/PLANO.md, seção 9): palavras de 4 letras ou mais com as 7 letras da colmeia, sempre com a do centro.
// A casca comum cuida de carga, envio, comunidade, sequência e compartilhar; aqui ficam a colmeia, o teclado e a revelação.
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import CascaDiaria, { type ContextoDoJogo } from '../diario/CascaDiaria';
import { criarClienteDiario } from '../diario/api.js';
import { REGRAS, avaliarTentativa, indiceDoConteudo, resumoDaPartida, type ConteudoColmeia } from './regras.js';
import { META } from './meta.js';
import { comFechamentoDeOntem, guardarDia } from './fechar-ontem.js';
import { linhasDoCompartilhar } from './compartilhar.js';
import { imagemDoResultado } from './imagem.js';
import {
  acrescentarLetra, achadasEmOrdem, apagarUltima, ehVitoria, embaralharFora, letrasDaPalavra, letrasDeFora, lerTecla,
  listaDoFim, progressoDoNivel, textoDaFalta,
} from './tela.js';
import { LINKS, TEXTOS, mensagemDaTentativa, rotuloDaFatia, textoDaAcao } from './textos.js';
import './colmeia.css';

type Ctx = ContextoDoJogo<ConteudoColmeia>;
type Mensagem = { texto: string; n: number } | null;

/** Link externo que abre em outra aba, com aviso para o leitor de tela. */
function Externo({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener">
      {children}
      <span className="sr-only"> ({TEXTOS.creditos.abreEmNovaAba})</span>
    </a>
  );
}

/** Créditos das duas fontes (MIT e CC BY 4.0), com links. */
function Creditos() {
  const t = TEXTOS.creditos;
  return (
    <>
      <p>
        {t.palavrasDo} <Externo href={LINKS.portilexicon}>PortiLexicon-UD</Externo> {t.palavrasDepois} <Externo href={LINKS.mit}>{t.mit}</Externo>).{' '}
        {t.frequencia} <Externo href={LINKS.nilc}>NILC-Embeddings</Externo> {t.frequenciaDepois} <Externo href={LINKS.ccby}>{t.ccby}</Externo>). {t.mudanca}
      </p>
      <p>{t.gerado}</p>
    </>
  );
}

/** Evita tirar o foco de onde está quando se toca num botão da colmeia com o mouse (Enter continua enviando a palavra). */
const manterFoco = (e: MouseEvent) => e.preventDefault();

function Tabuleiro({ conteudo, estado, dia, numero, jogar }: Ctx) {
  const [fora, setFora] = useState(() => letrasDeFora(conteudo));
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<Mensagem>(null);
  const [ok, setOk] = useState<string>('');
  const [confirmando, setConfirmando] = useState(false);
  const [abertas, setAbertas] = useState(() => typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches);
  const botaoEncerrar = useRef<HTMLButtonElement>(null);
  const botaoContinuar = useRef<HTMLButtonElement>(null);
  const voltar = useRef(false);
  const contagemErros = useRef(0);

  // O dia fica guardado no aparelho para encerrar a partida de ontem na próxima abertura (CM-Q2).
  useEffect(() => {
    guardarDia({ dia, numero, conteudo });
  }, [dia, numero, conteudo]);

  useEffect(() => {
    if (confirmando) botaoContinuar.current?.focus();
  }, [confirmando]);

  const progresso = progressoDoNivel(conteudo, estado);
  const achadas = achadasEmOrdem(estado);

  const mostrarErro = (mensagem: string) => {
    contagemErros.current += 1;
    setErro({ texto: mensagem, n: contagemErros.current });
    setOk('');
  };

  const digitar = (letra: string) => {
    const r = acrescentarLetra(texto, letra, conteudo);
    if (r.aviso) return mostrarErro(mensagemDaTentativa(r.aviso, conteudo.centro));
    setErro(null);
    setOk('');
    return setTexto(r.texto);
  };

  const apagar = () => {
    setErro(null);
    setTexto(apagarUltima(texto));
  };

  const embaralhar = () => setFora((atual) => embaralharFora(atual));

  const enviar = () => {
    const tentativa = avaliarTentativa(texto, conteudo, estado);
    if (!tentativa.ok) return mostrarErro(mensagemDaTentativa(tentativa.codigo, conteudo.centro));
    const r = jogar(tentativa.i);
    if (!r.ok) return mostrarErro(mensagemDaTentativa(r.codigo, conteudo.centro));
    // O anúncio para o leitor de tela é da casca (textoDaAcao); este texto é só o visual.
    setOk(textoDaAcao(r.ultimaAcao, { conteudo, estado: r.estado as { achadas: number[] }, jogadas: r.jogadas }).trim());
    setErro(null);
    return setTexto('');
  };

  const encerrar = () => {
    setConfirmando(false);
    jogar({ encerrar: true });
  };

  const cancelarEncerrar = () => {
    voltar.current = true;
    setConfirmando(false);
  };

  // O botão "Encerrar o dia" some durante a confirmação: o foco volta a ele só depois da renderização.
  useEffect(() => {
    if (!confirmando && voltar.current) {
      voltar.current = false;
      botaoEncerrar.current?.focus();
    }
  }, [confirmando]);

  // Teclado físico: letras, Backspace, Enter (envia) e Espaço (embaralha). O ouvinte sempre vê as ações da última renderização.
  const acoes = useRef({ digitar, apagar, enviar, embaralhar, bloqueado: confirmando });
  acoes.current = { digitar, apagar, enviar, embaralhar, bloqueado: confirmando };
  useEffect(() => {
    const aoTeclar = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || acoes.current.bloqueado) return;
      const alvo = e.target instanceof Element ? e.target : null;
      if (alvo?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const tecla = lerTecla(e.key);
      if (tecla.tipo === 'ignorar') return;
      // Enter e Espaço em botão, link ou resumo fazem a ação própria deles.
      if ((tecla.tipo === 'enviar' || tecla.tipo === 'embaralhar') && alvo?.closest('button, a, summary')) return;
      e.preventDefault();
      if (tecla.tipo === 'letra') acoes.current.digitar(tecla.letra);
      else acoes.current[tecla.tipo]();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, []);

  const letras = letrasDaPalavra(texto, conteudo.centro);
  const hexagono = (letra: string, posicao: number | null) => {
    const central = posicao === null;
    return (
      <button
        key={letra}
        type="button"
        className={`cm-hex ${central ? 'cm-hex--centro' : `cm-pos-${posicao}`}`}
        aria-label={central ? TEXTOS.tabuleiro.letraCentral(letra) : TEXTOS.tabuleiro.letra(letra)}
        onMouseDown={manterFoco}
        onClick={() => digitar(letra)}
      >
        <span className="cm-hex-miolo" aria-hidden="true">{letra}</span>
      </button>
    );
  };

  return (
    <div className="cm-tabuleiro">
      <p className="cm-palavra" aria-live="off">
        <span className="sr-only">{TEXTOS.tabuleiro.palavra}: </span>
        {letras.length === 0 ? (
          <span className="cm-palavra-vazia">{TEXTOS.tabuleiro.palavraVazia}</span>
        ) : (
          letras.map((l, i) => <span key={i} className={l.central ? 'cm-palavra-central' : undefined}>{l.letra}</span>)
        )}
      </p>
      <div className="cm-colmeia" role="group" aria-label={TEXTOS.tabuleiro.colmeia}>
        {hexagono(conteudo.centro, null)}
        {fora.map((letra, i) => hexagono(letra, i))}
      </div>
      <div className="cm-acoes">
        <button type="button" className="button ddo-botao-secundario" onMouseDown={manterFoco} onClick={texto === '' ? undefined : apagar} aria-disabled={texto === '' ? 'true' : undefined}>
          {TEXTOS.tabuleiro.apagar}
        </button>
        <button type="button" className="button ddo-botao-secundario" onMouseDown={manterFoco} onClick={embaralhar}>
          {TEXTOS.tabuleiro.embaralhar}
        </button>
        <button type="button" className="button button-primary" onMouseDown={manterFoco} onClick={enviar}>
          {TEXTOS.tabuleiro.enviar}
        </button>
      </div>
      <div className="cm-mensagens">
        <p className="cm-status cm-status--erro" role="status" aria-live="polite">{erro ? erro.texto + (erro.n % 2 === 0 ? ' ' : '') : ''}</p>
        <p className="cm-status cm-status--ok" aria-hidden="true">{ok}</p>
      </div>
      <div className="cm-nivel">
        <p className="cm-nivel-texto">
          <span>{TEXTOS.tabuleiro.nivel(progresso.nome)}</span>
          <span>{progresso.textoPontos}</span>
        </p>
        <div className="cm-barra" aria-hidden="true">
          <div className="cm-barra-cheia" style={{ width: `${progresso.largura}%` }} />
          {progresso.marcas.map((m) => <span key={m} className="cm-barra-marca" style={{ left: `${m}%` }} />)}
        </div>
        <p className="cm-nivel-falta">{textoDaFalta(progresso)}</p>
      </div>
      <div className="cm-achadas">
        <p className="cm-achadas-titulo">{TEXTOS.tabuleiro.achadas(achadas.length)}</p>
        {achadas.length > 0 && (
          <details open={abertas} onToggle={(e) => setAbertas(e.currentTarget.open)}>
            <summary>{TEXTOS.tabuleiro.verAchadas(achadas.length)}</summary>
            <ul className="cm-palavras">
              {achadas.map((i) => <ItemAchado key={i} conteudo={conteudo} i={i} />)}
            </ul>
          </details>
        )}
      </div>
      {achadas.length > 0 && !confirmando && (
        <button type="button" ref={botaoEncerrar} className="button ddo-botao-secundario cm-encerrar" onClick={() => setConfirmando(true)}>
          {TEXTOS.tabuleiro.encerrar}
        </button>
      )}
      {confirmando && (
        <div
          className="cm-confirma"
          role="group"
          aria-label={TEXTOS.tabuleiro.encerrar}
          onKeyDown={(e) => {
            if (e.key === 'Escape') cancelarEncerrar();
          }}
        >
          <p>{TEXTOS.tabuleiro.encerrarPergunta}</p>
          <div className="cm-acoes">
            <button type="button" className="button button-primary" onClick={encerrar}>{TEXTOS.tabuleiro.encerrarSim}</button>
            <button type="button" ref={botaoContinuar} className="button ddo-botao-secundario" onClick={cancelarEncerrar}>
              {TEXTOS.tabuleiro.encerrarNao}
            </button>
          </div>
        </div>
      )}
      <details className="cm-creditos">
        <summary>{TEXTOS.creditos.titulo}</summary>
        <Creditos />
      </details>
    </div>
  );
}

function ItemAchado({ conteudo, i }: { conteudo: ConteudoColmeia; i: number }) {
  const pangrama = indiceDoConteudo(conteudo)?.pangramas[i] ?? false;
  return (
    <li>
      {conteudo.palavras[i]}
      {pangrama && (
        <>
          {' '}
          <span className="cm-estrela" aria-hidden="true">★</span>
          <span className="sr-only"> ({TEXTOS.tabuleiro.pangrama})</span>
        </>
      )}
    </li>
  );
}

function Revelacao({ conteudo, estado }: Ctx) {
  const r = resumoDaPartida(conteudo, estado);
  return (
    <div className="cm-fim">
      <h2>{TEXTOS.fim.nivel(r.nivel.nome)}</h2>
      <p>{TEXTOS.fim.pontos(r.pontos, r.maximo, r.percentual)}</p>
      <p>{TEXTOS.fim.achou(r.achadas, r.total)}</p>
      <p>{TEXTOS.fim.pangramas(r.pangramasAchados, r.totalPangramas)}</p>
      <p className="cm-fim-lista">{TEXTOS.fim.lista}</p>
      <ul className="cm-lista-fim">
        {listaDoFim(conteudo, estado).map((p) => (
          <li key={p.i} className={p.achou ? 'cm-achou' : 'cm-nao-achou'}>
            <span>
              {p.palavra}
              {p.pangrama && (
                <>
                  {' '}
                  <span className="cm-estrela" aria-hidden="true">★</span>
                  <span className="cm-marca"> {TEXTOS.fim.pangrama}</span>
                </>
              )}
            </span>
            <span className="cm-marca">
              {p.achou && <span aria-hidden="true">✓ </span>}
              {p.achou ? TEXTOS.fim.achouMarca : TEXTOS.fim.naoAchouMarca}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Jogo() {
  // Antes de a casca montar a partida de hoje (na abertura e na virada), encerra a de ontem (CM-Q2).
  const cliente = useMemo(() => comFechamentoDeOntem(criarClienteDiario('colmeia')), []);
  return (
    <CascaDiaria<ConteudoColmeia>
      slug="colmeia"
      titulo={META.titulo}
      regras={REGRAS}
      cliente={cliente}
      comoJogar={TEXTOS.comoJogar}
      ehVitoria={ehVitoria}
      linhasCompartilhar={({ conteudo, estado }) => linhasDoCompartilhar({ conteudo, estado })}
      imagemCompartilhar={imagemDoResultado}
      textoDaAcao={(acao, { conteudo, estado, jogadas }) => textoDaAcao(acao, { conteudo, estado, jogadas })}
      rotuloDaFatia={(codigo) => rotuloDaFatia(codigo)}
      creditos={<div className="ddo-dica"><Creditos /></div>}
      fim={(ctx) => <Revelacao {...ctx} />}
    >
      {(ctx) => <Tabuleiro {...ctx} />}
    </CascaDiaria>
  );
}
