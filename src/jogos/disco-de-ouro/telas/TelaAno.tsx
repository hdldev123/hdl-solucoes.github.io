// Tela do ano (PLANO §6): 10 cartas, revelação carta a carta no modo normal, escolha e resultado.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CalendarDays, Play, SkipForward, Volume2 } from 'lucide-react';
import { GENEROS, SEGUNDOS_REVELACAO, type Musica, type RespostaVoto } from '../contrato.js';
import { TEXTOS } from '../textos.js';
import { Aviso, BotaoTocar, Capa, LinkDeezer, NomeMusica, type EstadoDoPlay } from '../ui';
import { useFocoAoMudar, type EstadoAudio } from '../hooks';

type Props = {
  ano: number;
  musicas: Musica[];
  escolhida: string | undefined;
  resultado: RespostaVoto | 'local' | null;
  modoRapido: boolean;
  setModoRapido: (v: boolean) => void;
  volume: number;
  setVolume: (v: number) => void;
  audio: EstadoAudio;
  salvando: boolean;
  erro: string | null;
  aoEscolher: (id: string) => void;
  aoProximo: () => void;
  ehUltimo: boolean;
  aoAnterior?: () => void;
  aoMenu: () => void;
  aoPular: () => void;
};

export default function TelaAno(p: Props) {
  const { ano, musicas, escolhida, resultado, modoRapido, audio } = p;
  const revelarSozinho = !modoRapido && !escolhida && !resultado;
  const [revelados, setRevelados] = useState(revelarSozinho ? 0 : musicas.length);
  const tudoRevelado = revelados >= musicas.length;
  const titulo = useFocoAoMudar<HTMLHeadingElement>(`${ano}-${resultado ? 'resultado' : 'ano'}`);

  useEffect(() => {
    void audio.fonte.preparar(musicas.map((m) => m.audio).filter((f) => f !== null));
  }, [audio.fonte, musicas]);

  // Carta que está sendo revelada e se a revelação está ativa, em refs: o evento de áudio pode chegar
  // antes do próximo render, então o ouvinte é um só e lê sempre o valor atual.
  const atualRef = useRef(-1);
  const revelandoRef = useRef(false);
  revelandoRef.current = !modoRapido && !tudoRevelado && revelados > 0;

  const revelar = useCallback(
    (i: number) => {
      atualRef.current = i;
      setRevelados(i + 1);
      const faixa = musicas[i]?.audio;
      if (faixa && audio.fonte.disponivel(faixa)) void audio.fonte.tocar(faixa, { segundos: SEGUNDOS_REVELACAO });
      else if (i >= musicas.length) audio.fonte.pausar();
    },
    [audio.fonte, musicas],
  );

  // Começa a revelar ao entrar no ano (a pessoa já tocou na tela para chegar aqui).
  useEffect(() => {
    if (revelarSozinho) revelar(0);
    // Só na montagem: a tela é recriada a cada ano (key={ano}).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Modo rápido ligado no meio da revelação: mostra todas e para o som.
  useEffect(() => {
    if (modoRapido && !tudoRevelado) {
      setRevelados(musicas.length);
      audio.fonte.pausar();
    }
  }, [modoRapido, tudoRevelado, musicas.length, audio.fonte]);

  // Avança quando o trecho da carta atual termina ou falha.
  useEffect(
    () =>
      audio.fonte.aoEvento((e) => {
        if (!revelandoRef.current) return;
        const atual = musicas[atualRef.current]?.audio;
        if (atual && e.faixa?.deezerId === atual.deezerId && (e.tipo === 'terminou' || e.tipo === 'erro')) {
          revelar(atualRef.current + 1);
        }
      }),
    [audio.fonte, musicas, revelar],
  );

  // Carta sem prévia (ou já sabida indisponível): espera um pouco e segue.
  useEffect(() => {
    if (modoRapido || tudoRevelado || revelados === 0) return undefined;
    const faixa = musicas[revelados - 1]?.audio;
    if (faixa && audio.fonte.disponivel(faixa)) return undefined;
    const t = window.setTimeout(() => revelar(revelados), 1500);
    return () => window.clearTimeout(t);
  }, [modoRapido, tudoRevelado, revelados, musicas, audio.fonte, revelar]);

  // Na revelação, leva a carta que está tocando para a tela (no celular ela sai de vista).
  const cartasRef = useRef<(HTMLLIElement | null)[]>([]);
  useEffect(() => {
    if (!revelandoRef.current || revelados < 2) return;
    const carta = cartasRef.current[revelados - 1];
    if (!carta) return;
    const calma = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    carta.scrollIntoView({ block: 'nearest', behavior: calma ? 'auto' : 'smooth' });
  }, [revelados]);

  // Espaço pausa e retoma (fora de botões e campos).
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null;
      if (e.code !== 'Space' || alvo?.closest('button, a, input, select, textarea, summary')) return;
      e.preventDefault();
      if (audio.tocando !== null || audio.carregando !== null) audio.fonte.pausar();
      else {
        const faixa = musicas[Math.max(0, atualRef.current)]?.audio;
        if (faixa) {
          audio.fonte.desbloquear();
          void audio.fonte.tocar(faixa, { segundos: revelandoRef.current ? SEGUNDOS_REVELACAO : undefined });
        }
      }
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [audio.fonte, audio.tocando, audio.carregando, musicas]);

  const porId = new Map(resultado && resultado !== 'local' ? resultado.opcoes.map((o) => [o.id, o]) : []);
  const minhaOpcao = escolhida ? porId.get(escolhida) : undefined;
  const status = resultado
    ? resultado === 'local'
      ? TEXTOS.resultado.semPercentual
      : minhaOpcao
        ? TEXTOS.resultado.concordam(minhaOpcao.percentual)
        : ''
    : tudoRevelado
      ? TEXTOS.ano.liberado
      : TEXTOS.ano.revelando(revelados, musicas.length);

  const tocarOuPausar = (m: Musica) => {
    if (!m.audio) return;
    atualRef.current = musicas.indexOf(m);
    // Tocando ou ainda carregando: o clique para (não recomeça o carregamento).
    if (audio.tocando === m.audio.deezerId || audio.carregando === m.audio.deezerId) audio.fonte.pausar();
    else {
      audio.fonte.desbloquear();
      void audio.fonte.tocar(m.audio);
    }
  };

  return (
    <section className={`ddo-ano${resultado ? ' ddo-ano-resultado' : ''}`} aria-labelledby="ddo-ano-titulo">
      <div className="ddo-barra">
        <button type="button" className="ddo-botao-icone" onClick={p.aoMenu}>
          <ArrowLeft size={18} aria-hidden="true" /> <span>{TEXTOS.ano.menu}</span>
        </button>
        <button type="button" className="ddo-botao-icone" onClick={p.aoPular}>
          <CalendarDays size={18} aria-hidden="true" /> <span>{TEXTOS.jogo.pular}</span>
        </button>
        <label className="ddo-chave">
          <input type="checkbox" role="switch" checked={modoRapido} onChange={(e) => p.setModoRapido(e.target.checked)} />
          <span className="ddo-chave-trilho" aria-hidden="true" />
          <span>{TEXTOS.ano.modoRapido}</span>
        </label>
        <label className="ddo-volume">
          <Volume2 size={18} aria-hidden="true" />
          <span className="sr-only">{TEXTOS.ano.volume}</span>
          <input type="range" min={0} max={100} step={5} value={p.volume} onChange={(e) => p.setVolume(Number(e.target.value))} />
        </label>
      </div>

      <header className="ddo-ano-cabeca">
        <h1 id="ddo-ano-titulo" ref={titulo} tabIndex={-1}>
          {resultado ? TEXTOS.resultado.titulo(ano) : TEXTOS.ano.titulo(ano)}
        </h1>
        {!resultado && <p>{TEXTOS.ano.instrucao}</p>}
        <p className="ddo-status" aria-live="polite">{status}</p>
      </header>

      {audio.bloqueado && !resultado && (
        <button
          type="button"
          className="button button-primary ddo-desbloquear"
          onClick={() => {
            audio.fonte.desbloquear();
            const atual = musicas[Math.max(0, atualRef.current)];
            if (atual?.audio) void audio.fonte.tocar(atual.audio, { segundos: tudoRevelado ? undefined : SEGUNDOS_REVELACAO });
          }}
        >
          <Play size={18} aria-hidden="true" /> {TEXTOS.ano.toqueParaOuvir}
        </button>
      )}
      {p.erro && <Aviso tom="alerta">{p.erro}</Aviso>}

      <ol className="ddo-cartas">
        {musicas.map((m, i) => {
          const revelada = i < revelados;
          const tocando = Boolean(m.audio && audio.tocando === m.audio.deezerId);
          const play: EstadoDoPlay = tocando ? 'tocando' : m.audio && audio.carregando === m.audio.deezerId ? 'carregando' : 'parado';
          const semPrevia = !m.audio || audio.indisponiveis.has(m.audio.deezerId);
          const opcao = porId.get(m.id);
          const minha = escolhida === m.id;
          return (
            <li
              key={m.id}
              ref={(el) => {
                cartasRef.current[i] = el;
              }}
              className={['ddo-carta', revelada ? '' : 'ddo-carta-oculta', tocando ? 'ddo-carta-tocando' : '', minha ? 'ddo-carta-minha' : '']
                .filter(Boolean)
                .join(' ')}
              aria-hidden={revelada ? undefined : true}
            >
              {revelada ? (
                <>
                  <div className="ddo-carta-capa">
                    <Capa musica={m} ano={ano} />
                    {!resultado && tudoRevelado && !semPrevia && (
                      <BotaoTocar estado={play} titulo={m.titulo} aoClicar={() => tocarOuPausar(m)} />
                    )}
                    {tocando && <span className="ddo-equalizador" aria-hidden="true"><i /><i /><i /></span>}
                  </div>
                  <NomeMusica musica={m} />
                  <div className="ddo-carta-rodape">
                    <span className="ddo-genero">{GENEROS[m.genero as keyof typeof GENEROS] ?? m.genero}</span>
                    <LinkDeezer musica={m} compacto />
                  </div>
                  {semPrevia && !resultado && <span className="ddo-sem-previa">{TEXTOS.ano.previaIndisponivel}</span>}
                  {resultado ? (
                    <div className="ddo-percentual">
                      {opcao ? (
                        <>
                          <span className="ddo-percentual-barra" aria-hidden="true">
                            <span style={{ width: `${opcao.percentual}%` }} />
                          </span>
                          <strong>{String(opcao.percentual).replace('.', ',')}%</strong>
                          <span className="sr-only">, {TEXTOS.resultado.votos(opcao.votos)}</span>
                        </>
                      ) : null}
                      {minha && <span className="ddo-selo">{TEXTOS.ano.escolhida}</span>}
                    </div>
                  ) : (
                    <button
                      type="button"
                      className={`button ${minha ? 'button-primary' : 'ddo-botao-secundario'} ddo-escolher`}
                      disabled={!tudoRevelado || p.salvando}
                      onClick={() => p.aoEscolher(m.id)}
                      aria-label={`${TEXTOS.ano.escolher}: ${m.titulo}, ${m.artista}`}
                    >
                      {p.salvando && minha ? TEXTOS.ano.salvando : minha ? TEXTOS.ano.escolhida : TEXTOS.ano.escolher}
                    </button>
                  )}
                </>
              ) : (
                <div className="ddo-carta-verso" aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ol>

      <div className={`ddo-ano-rodape${resultado || !tudoRevelado ? ' ddo-ano-rodape-fixo' : ''}`}>
        {p.aoAnterior && (
          <button type="button" className="ddo-botao-icone" onClick={p.aoAnterior}>
            <ArrowLeft size={18} aria-hidden="true" /> <span>{TEXTOS.ano.anterior}</span>
          </button>
        )}
        {!resultado && !tudoRevelado && (
          <button type="button" className="ddo-botao-icone" onClick={() => revelar(revelados)}>
            <SkipForward size={18} aria-hidden="true" /> <span>{TEXTOS.ano.pularPrevia}</span>
          </button>
        )}
        {resultado && (
          <button type="button" className="button button-primary ddo-botao-grande" onClick={p.aoProximo}>
            {p.ehUltimo ? TEXTOS.resultado.verEscolhas : TEXTOS.resultado.proximo}
          </button>
        )}
      </div>
    </section>
  );
}
