// Peças de interface do Primeiro Acorde. Reaproveita do Disco de Ouro o logo, o carregando, o erro e o aviso.
import { useEffect, useRef, useState } from 'react';
import { Check, Circle, SkipForward, X } from 'lucide-react';
import { ETAPAS, RESULTADOS, segundosDaEtapa, ULTIMA_ETAPA, type Comunidade, type Marca, type Resultado } from './contrato.js';
import type { calcularSequencia } from './sequencia.js';
import { TEXTOS } from './textos.js';
import { LogoDeezer } from '../disco-de-ouro/ui';

export { Aviso, Carregando, ErroComTentativa } from '../disco-de-ouro/ui';

export function CreditosPrimeiroAcorde() {
  return (
    <div className="ddo-creditos">
      <a className="ddo-credito-deezer" href="https://www.deezer.com/" target="_blank" rel="noopener noreferrer">
        <span>{TEXTOS.creditos.previas}</span>
        <LogoDeezer />
      </a>
      <details className="ddo-privacidade">
        <summary>{TEXTOS.creditos.privacidade}</summary>
        {TEXTOS.creditos.textoPrivacidade.map((p) => <p key={p}>{p}</p>)}
        <p>
          {TEXTOS.creditos.controlador} <a href="/#contato">{TEXTOS.creditos.linkContato}</a>.
        </p>
      </details>
    </div>
  );
}

const ROTULO_MARCA: Record<Marca, string> = {
  a: TEXTOS.fim.quadroEstado.a,
  e: TEXTOS.fim.quadroEstado.e,
  p: TEXTOS.fim.quadroEstado.p,
};

function IconeMarca({ marca, tamanho = 18 }: { marca: Marca | null; tamanho?: number }) {
  if (marca === 'a') return <Check size={tamanho} aria-hidden="true" />;
  if (marca === 'e') return <X size={tamanho} aria-hidden="true" />;
  if (marca === 'p') return <SkipForward size={tamanho} aria-hidden="true" />;
  return <Circle size={tamanho - 8} aria-hidden="true" />;
}

/** As 4 etapas jogadas: ícone, cor e texto oculto para leitor de tela (a cor nunca é o único sinal). */
export function Quadradinhos({ historico }: { historico: readonly Marca[] }) {
  return (
    <ol className="pa-quadradinhos" aria-label={TEXTOS.fim.suaPartida}>
      {ETAPAS.map((s, i) => {
        const marca = historico[i] ?? null;
        return (
          <li key={s} className={`pa-quadrado${marca ? ` pa-quadrado-${marca}` : ''}`}>
            <IconeMarca marca={marca} />
            <span className="sr-only">{TEXTOS.fim.quadro(String(s), marca ? ROTULO_MARCA[marca] : TEXTOS.fim.quadroEstado.nao)}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Trilha das etapas durante o jogo: atual, errou, pulou ou futura. */
export function TrilhaEtapas({ etapa, historico }: { etapa: number; historico: readonly Marca[] }) {
  return (
    <ol className="pa-trilha" aria-label={TEXTOS.jogando.etapas}>
      {ETAPAS.map((s, i) => {
        const marca = historico[i] ?? null;
        const estado = marca ? (marca === 'e' ? 'errou' : marca === 'p' ? 'pulou' : 'acertou') : i === etapa ? 'atual' : 'futura';
        return (
          <li key={s} className={`pa-etapa pa-etapa-${estado}`} aria-current={estado === 'atual' ? 'step' : undefined}>
            <span className="pa-etapa-icone"><IconeMarca marca={marca} tamanho={16} /></span>
            <span aria-hidden="true">{TEXTOS.jogando.etapaSegundos(s)}</span>
            <span className="sr-only">
              {TEXTOS.jogando.etapaSegundos(s)}: {TEXTOS.jogando.etapaEstado[estado]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Barra do trecho em escala de 8 s: a parte liberada e o progresso de quem está tocando.
 * O progresso é escrito direto no elemento a cada quadro, sem renderizar o React 60 vezes por segundo.
 */
export function BarraTrecho({ etapa, tocando, progresso }: { etapa: number; tocando: boolean; progresso: () => number }) {
  const preenchido = useRef<HTMLSpanElement>(null);
  const liberado = segundosDaEtapa(etapa) / ETAPAS[ULTIMA_ETAPA];

  useEffect(() => {
    const el = preenchido.current;
    if (!el) return undefined;
    if (!tocando) {
      el.style.width = '0%';
      return undefined;
    }
    let quadro = 0;
    const passo = () => {
      el.style.width = `${Math.min(1, Math.max(0, progresso())) * 100}%`;
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [tocando, progresso, etapa]);

  return (
    <div className="pa-barra" aria-hidden="true">
      <div className="pa-barra-liberada" style={{ width: `${liberado * 100}%` }}>
        <span ref={preenchido} className="pa-barra-progresso" />
      </div>
      {ETAPAS.slice(0, -1).map((s) => (
        <i key={s} className="pa-barra-marca" style={{ left: `${(s / ETAPAS[ULTIMA_ETAPA]) * 100}%` }} />
      ))}
    </div>
  );
}

/** Gráfico da comunidade em lista: o número está no texto, as barras só ajudam. */
export function GraficoComunidade({ comunidade, meu }: { comunidade: Comunidade; meu: Resultado | null }) {
  return (
    <section className="pa-comunidade" aria-labelledby="pa-comunidade-titulo">
      <h3 id="pa-comunidade-titulo">{TEXTOS.fim.comunidade}</h3>
      <ul className="pa-grafico">
        {(RESULTADOS as readonly Resultado[]).map((r) => {
          const fatia = comunidade.resultados[r] ?? { pessoas: 0, percentual: 0 };
          const minha = meu === r;
          return (
            <li key={r} className={`pa-grafico-linha${minha ? ' pa-grafico-minha' : ''}${r === 'x' ? ' pa-grafico-x' : ''}`}>
              <span className="pa-grafico-nome">
                {TEXTOS.fim.comunidadeResultado[r]}
                {minha && <b className="pa-voce"> ({TEXTOS.fim.voce})</b>}
              </span>
              <span className="pa-grafico-trilho" aria-hidden="true">
                <span className="pa-grafico-barra" style={{ width: `${Math.min(100, Math.max(0, fatia.percentual))}%` }} />
              </span>
              <span className="pa-grafico-valor">
                {TEXTOS.fim.percentual(fatia.percentual)} <span className="pa-grafico-pessoas">· {TEXTOS.fim.pessoas(fatia.pessoas)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="ddo-dica">{TEXTOS.fim.jogaramHoje(comunidade.total)}</p>
    </section>
  );
}

type Sequencia = ReturnType<typeof calcularSequencia>;

export function PainelSequencia({ sequencia }: { sequencia: Sequencia }) {
  const itens: [string, number][] = [
    [TEXTOS.sequencia.atual, sequencia.atual],
    [TEXTOS.sequencia.melhor, sequencia.melhor],
    [TEXTOS.sequencia.jogados, sequencia.jogados],
  ];
  return (
    <section className="pa-sequencia" aria-labelledby="pa-sequencia-titulo">
      <h3 id="pa-sequencia-titulo">{TEXTOS.sequencia.titulo}</h3>
      <dl className="pa-sequencia-lista">
        {itens.map(([nome, valor]) => (
          <div key={nome}>
            <dt>{nome}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function doisDigitos(n: number) {
  return String(n).padStart(2, '0');
}

/** Contagem regressiva até a virada do desafio; o leitor de tela recebe um texto fixo (sem anunciar cada segundo). */
export function ContagemProximo({ proximoEm, deslocamento }: { proximoEm: string; deslocamento: number }) {
  const alvo = Date.parse(proximoEm);
  const [agora, setAgora] = useState(() => Date.now() + deslocamento);
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now() + deslocamento), 1000);
    return () => clearInterval(id);
  }, [deslocamento]);
  const falta = Number.isFinite(alvo) ? Math.max(0, Math.ceil((alvo - agora) / 1000)) : 0;
  const hhmmss = `${doisDigitos(Math.floor(falta / 3600))}:${doisDigitos(Math.floor((falta % 3600) / 60))}:${doisDigitos(falta % 60)}`;
  return (
    <p className="pa-proximo" aria-live="off">
      <span aria-hidden="true">
        {TEXTOS.fim.proximo} <time dateTime={proximoEm}>{hhmmss}</time>
      </span>
      <span className="sr-only">{TEXTOS.fim.proximoLeitor}</span>
    </p>
  );
}
