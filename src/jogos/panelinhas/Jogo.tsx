// Panelinhas (docs/jogos/panelinhas/PLANO.md, seção 8): 16 palavras, 4 grupos de 4. A casca comum cuida de carga, envio,
// comunidade, sequência e compartilhar; aqui ficam o tabuleiro e a revelação.
import { useEffect, useRef, useState } from 'react';
import CascaDiaria, { type ContextoDoJogo } from '../diario/CascaDiaria';
import { embaralharCom } from '../disco-de-ouro/embaralhar.js';
import { MAX_ERROS, NIVEIS, PALAVRAS_POR_GRUPO, REGRAS, TOTAL_PALAVRAS, nivelDaPalavra, type ConteudoPanelinhas, type EstadoPanelinhas } from './regras.js';
import { linhaDeQuadrados, linhasDoCompartilhar, niveisDaJogada, resumoDaTentativa } from './compartilhar.js';
import { imagemDoResultado } from './imagem.js';
import { TEXTOS, rotuloDoNivel } from './textos.js';
import './panelinhas.css';

type Ctx = ContextoDoJogo<ConteudoPanelinhas>;

/** Aviso de cada jogada boa (o mesmo texto vai à tela e ao leitor de tela). `ctx.estado` já é o de depois da jogada. */
function textoDaAcao(acao: string, ctx: Pick<Ctx, 'conteudo' | 'estado'>): string {
  const estado = ctx.estado as EstadoPanelinhas;
  const restantes = MAX_ERROS - estado.erros;
  if (acao.startsWith('achou:')) {
    const grupo = ctx.conteudo.grupos.find((g) => g.nivel === Number(acao.slice(6)));
    return grupo ? TEXTOS.avisos.achou(grupo.tema) : '';
  }
  return acao === 'quase' ? TEXTOS.avisos.quase(restantes) : acao === 'errou' ? TEXTOS.avisos.errou(restantes) : '';
}

/** Classe de tamanho da fonte, pelo tamanho da palavra (até 6, de 7 a 9 e de 10 a 12 caracteres). */
function classeDoTamanho(palavra: string) {
  const n = [...palavra].length;
  return n <= 6 ? 'pn-palavra--curta' : n <= 9 ? 'pn-palavra--media' : 'pn-palavra--longa';
}

function FaixaDoGrupo({ conteudo, nivel, achado = true }: { conteudo: ConteudoPanelinhas; nivel: number; achado?: boolean }) {
  const grupo = conteudo.grupos.find((g) => g.nivel === nivel);
  if (!grupo) return null;
  return (
    <li className={`pn-faixa pn-nivel-${nivel}${achado ? '' : ' pn-faixa--perdida'}`}>
      <span className="pn-faixa-nivel">{rotuloDoNivel(nivel)}</span>
      <strong className="pn-faixa-tema">{grupo.tema}</strong>
      <span className="pn-faixa-palavras">{grupo.itens.map((i) => conteudo.palavras[i]).join(', ')}</span>
      {!achado && <span className="pn-faixa-nao">{TEXTOS.fim.naoAchado}</span>}
    </li>
  );
}

function Tabuleiro({ conteudo, estado: estadoBruto, jogar, anunciar, focar }: Ctx) {
  const estado = estadoBruto as EstadoPanelinhas;
  const [ordem, setOrdem] = useState<number[]>(() => Array.from({ length: TOTAL_PALAVRAS }, (_, i) => i));
  const [selecao, setSelecao] = useState<number[]>([]);
  const [aviso, setAviso] = useState('');
  const [tremer, setTremer] = useState(false);
  const grade = useRef<HTMLDivElement>(null);

  const restantes = ordem.filter((i) => !estado.achados.includes(nivelDaPalavra(conteudo, i)));
  const errosRestantes = MAX_ERROS - estado.erros;

  // Depois de um grupo achado (e só depois de uma jogada), o foco vai ao primeiro botão da grade.
  useEffect(() => {
    if (focar) grade.current?.querySelector('button')?.focus();
    // Só a mudança de grupos achados move o foco; `focar` é lido nesse momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.achados.length]);

  const dizer = (texto: string) => {
    setAviso(texto);
    anunciar(texto);
  };

  const alternar = (indice: number) => {
    if (selecao.includes(indice)) return setSelecao(selecao.filter((i) => i !== indice));
    if (selecao.length >= PALAVRAS_POR_GRUPO) return dizer(TEXTOS.tabuleiro.maximo);
    setAviso('');
    setSelecao([...selecao, indice]);
    return undefined;
  };

  const enviar = () => {
    if (selecao.length !== PALAVRAS_POR_GRUPO) return;
    const r = jogar({ palavras: selecao });
    if (!r.ok) return dizer(r.codigo === 'ja_achada' ? TEXTOS.avisos.jaAchada : r.codigo === 'repetida' ? TEXTOS.avisos.repetida : '');
    // A casca já anunciou o texto da ação; a tela mostra o mesmo.
    setAviso(textoDaAcao(r.ultimaAcao, { conteudo, estado: r.estado }));
    if (r.ultimaAcao.startsWith('achou:')) setSelecao([]);
    else setTremer(true);
    return undefined;
  };

  return (
    <div className="pn-tabuleiro">
      {estado.achados.length > 0 && (
        <ul className="pn-achados" aria-label={TEXTOS.fim.gruposTitulo}>
          {estado.achados.map((nivel) => <FaixaDoGrupo key={nivel} conteudo={conteudo} nivel={nivel} />)}
        </ul>
      )}
      <div className={`pn-grade${tremer ? ' pn-tremer' : ''}`} ref={grade} role="group" aria-label={TEXTOS.tabuleiro.palavras} onAnimationEnd={() => setTremer(false)}>
        {restantes.map((i) => {
          const marcada = selecao.includes(i);
          return (
            <button
              key={i}
              type="button"
              className={`pn-palavra ${classeDoTamanho(conteudo.palavras[i])}${marcada ? ' pn-palavra--marcada' : ''}`}
              aria-pressed={marcada}
              onClick={() => alternar(i)}
            >
              {conteudo.palavras[i]}
            </button>
          );
        })}
      </div>
      <p className="pn-aviso">{aviso}</p>
      <p className="pn-erros">
        <span>{TEXTOS.tabuleiro.errosRestantes(errosRestantes)}</span>
        <span className="pn-marcadores" aria-hidden="true">
          {Array.from({ length: MAX_ERROS }, (_, k) => <span key={k} className={`pn-marcador${k < errosRestantes ? ' pn-marcador--cheio' : ''}`} />)}
        </span>
      </p>
      <div className="pn-acoes">
        <button type="button" className="button ddo-botao-secundario" onClick={() => setOrdem(embaralharCom(ordem, Math.random))}>
          {TEXTOS.tabuleiro.embaralhar}
        </button>
        <button type="button" className="button ddo-botao-secundario" disabled={selecao.length === 0} onClick={() => { setSelecao([]); setAviso(''); }}>
          {TEXTOS.tabuleiro.desmarcar}
        </button>
        <button type="button" className="button button-primary" disabled={selecao.length !== PALAVRAS_POR_GRUPO} onClick={enviar}>
          {TEXTOS.tabuleiro.enviar}
        </button>
      </div>
    </div>
  );
}

function Revelacao({ conteudo, estado: estadoBruto, jogadas, fim }: Ctx) {
  const estado = estadoBruto as EstadoPanelinhas;
  const venceu = fim?.codigo !== 'x';
  const tentativas = jogadas.map((j) => niveisDaJogada(conteudo, j));
  return (
    <>
      <h2>{venceu ? TEXTOS.fim.venceu : TEXTOS.fim.perdeu}</h2>
      {venceu && <p>{TEXTOS.fim.comErros(estado.erros)}</p>}
      <h3 className="pn-subtitulo">{TEXTOS.fim.gruposTitulo}</h3>
      <ul className="pn-achados">
        {NIVEIS.map((nivel) => <FaixaDoGrupo key={nivel} conteudo={conteudo} nivel={nivel} achado={estado.achados.includes(nivel)} />)}
      </ul>
      <h3 className="pn-subtitulo">{TEXTOS.fim.tentativasTitulo}</h3>
      {tentativas.length === 0 ? <p>{TEXTOS.fim.semTentativas}</p> : (
        <>
          <div className="pn-quadrados" aria-hidden="true">
            {tentativas.map((n, i) => <div key={i}>{linhaDeQuadrados(n)}</div>)}
          </div>
          <ol className="sr-only">
            {tentativas.map((n, i) => <li key={i}>{TEXTOS.fim.tentativa(i + 1, resumoDaTentativa(n))}</li>)}
          </ol>
        </>
      )}
    </>
  );
}

export default function Jogo() {
  return (
    <CascaDiaria<ConteudoPanelinhas>
      slug="panelinhas"
      titulo="Panelinhas"
      regras={REGRAS}
      comoJogar={TEXTOS.comoJogar}
      ehVitoria={(fim) => fim.codigo !== 'x'}
      linhasCompartilhar={({ conteudo, jogadas, fim }) => linhasDoCompartilhar({ conteudo, jogadas, fim })}
      imagemCompartilhar={imagemDoResultado}
      textoDaAcao={textoDaAcao}
      rotuloDaFatia={TEXTOS.fatia}
      fim={(ctx) => <Revelacao {...ctx} />}
    >
      {(ctx) => <Tabuleiro {...ctx} />}
    </CascaDiaria>
  );
}
