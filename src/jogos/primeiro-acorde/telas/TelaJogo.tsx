// Tela de jogo: trilha das etapas, trecho, 4 opções e "Pular". O servidor decide tudo; aqui só se mostra o estado.
import { Pause, Play, SkipForward, Volume2 } from 'lucide-react';
import { ETAPAS, ULTIMA_ETAPA, segundosDaEtapa, type DesafioAtivo, type IdOpcao, type OpcaoPublica } from '../contrato.js';
import { TEXTOS } from '../textos.js';
import { useFocoAoMudar, usePrimeiraVisita, type TrechoUsavel } from '../hooks';
import { BarraTrecho, TrilhaEtapas } from '../ui';

type Props = {
  desafio: DesafioAtivo;
  /** Opções já na ordem deste aparelho; o envio usa o `id` do servidor. */
  opcoes: OpcaoPublica[];
  trecho: TrechoUsavel;
  enviando: boolean;
  /** Já houve uma jogada nesta página: só então o foco acompanha a troca de etapa. */
  focar: boolean;
  status: string;
  volume: number;
  aoMudarVolume: (v: number) => void;
  aoOuvir: () => void;
  aoEscolher: (id: IdOpcao) => void;
  aoPular: () => void;
};

function dataPorExtenso(dia: string) {
  return new Date(`${dia}T00:00:00Z`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export default function TelaJogo({ desafio, opcoes, trecho, enviando, focar, status, volume, aoMudarVolume, aoOuvir, aoEscolher, aoPular }: Props) {
  const { partida } = desafio;
  const etapa = partida.etapa;
  const segundos = segundosDaEtapa(etapa);
  const primeiraVisita = usePrimeiraVisita();
  const botaoOuvir = useFocoAoMudar<HTMLButtonElement>(etapa, focar);
  const eliminadas = new Set<string>(partida.eliminadas);
  const ultima = etapa >= ULTIMA_ETAPA;
  const salto = ultima ? 0 : ETAPAS[etapa + 1] - ETAPAS[etapa];
  const carregando = trecho.estado === 'carregando';

  return (
    <section className="pa-jogo" aria-labelledby="pa-titulo">
      <header className="ddo-secao-cabeca pa-cabeca">
        <span className="eyebrow">{TEXTOS.jogo.eyebrow}</span>
        <h1 id="pa-titulo">{TEXTOS.jogo.titulo(desafio.numero)}</h1>
        <p className="pa-data">{dataPorExtenso(desafio.dia)}</p>
      </header>

      <TrilhaEtapas etapa={etapa} historico={partida.historico} />

      <div className="pa-trecho">
        <BarraTrecho etapa={etapa} tocando={trecho.tocando} progresso={trecho.progresso} />
        <div className="pa-trecho-acoes">
          <button
            ref={botaoOuvir}
            type="button"
            className="button button-primary ddo-botao-grande pa-ouvir"
            onClick={aoOuvir}
            aria-busy={carregando || undefined}
          >
            {trecho.tocando ? <Pause size={22} aria-hidden="true" /> : <Play size={22} aria-hidden="true" />}
            <span>{trecho.tocando ? TEXTOS.jogando.parar : carregando ? TEXTOS.jogando.carregandoSom : TEXTOS.jogando.ouvir(segundos)}</span>
          </button>
          <label className="ddo-volume pa-volume">
            <Volume2 size={18} aria-hidden="true" />
            <span className="sr-only">{TEXTOS.jogando.volume}</span>
            <input type="range" min={0} max={100} step={5} value={volume} onChange={(e) => aoMudarVolume(Number(e.target.value))} />
          </label>
        </div>
        {trecho.estado === 'bloqueado' && <p className="ddo-aviso ddo-aviso-alerta" role="status">{TEXTOS.jogando.bloqueado}</p>}
      </div>

      <p className="ddo-status pa-status" aria-live="polite">{status}</p>

      <h2 className="pa-pergunta">{TEXTOS.jogando.pergunta}</h2>
      <ul className="pa-opcoes">
        {opcoes.map((o) => {
          const descartada = eliminadas.has(o.id);
          return (
            <li key={o.id}>
              <button
                type="button"
                className={`pa-opcao${descartada ? ' pa-opcao-descartada' : ''}`}
                disabled={descartada}
                aria-disabled={enviando || undefined}
                aria-busy={enviando || undefined}
                onClick={() => {
                  if (!enviando) aoEscolher(o.id);
                }}
              >
                <strong className="pa-opcao-titulo" translate="no">{o.titulo}</strong>
                <span className="pa-opcao-artista" translate="no">{o.artista}</span>
                {descartada && <span className="sr-only"> ({TEXTOS.jogando.descartada})</span>}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="ddo-acoes pa-pular-linha">
        <button
          type="button"
          className="button ddo-botao-secundario pa-pular"
          onClick={() => {
            if (!enviando) aoPular();
          }}
          aria-disabled={enviando || undefined}
          aria-busy={enviando || undefined}
        >
          <SkipForward size={18} aria-hidden="true" />
          {ultima ? TEXTOS.jogando.desistir : TEXTOS.jogando.pular(salto)}
        </button>
      </div>

      <details className="pa-como-jogar" open={primeiraVisita}>
        <summary>{TEXTOS.comoJogar.titulo}</summary>
        <ul>
          {TEXTOS.comoJogar.itens.map((t) => <li key={t}>{t}</li>)}
        </ul>
      </details>
    </section>
  );
}
