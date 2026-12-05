// Peças de interface comuns dos jogos diários (docs/jogos/diario/PLANO.md, seção 5). Reaproveita do Disco de Ouro o
// carregando, o erro e o aviso.
import { useEffect, useState } from 'react';
import type { Comunidade, Ensaio } from './contrato.js';
import { formatarPercentual, intervaloVisivel, percentualDe, rotuloPadraoDaFatia } from './comunidade.js';
import type { ResumoSequencia } from './sequencia.js';
import { TEXTOS } from './textos.js';
import { usePrimeiraVisita, chaveComoJogar } from './hooks';

export { Aviso, Carregando, ErroComTentativa } from '../disco-de-ouro/ui';

/** Rótulo de uma fatia do gráfico: o jogo troca o padrão por um com unidade ("até 30 s", "3 palpites"). */
export type RotuloDaFatia = (codigo: string, comunidade: Comunidade) => string;

/** Gráfico da comunidade em lista: o número está no texto, as barras só ajudam. */
export function GraficoComunidade({
  comunidade,
  meuCodigo,
  percentil,
  rotulo = rotuloPadraoDaFatia,
}: {
  comunidade: Comunidade;
  meuCodigo: string | null;
  percentil: number | null;
  rotulo?: RotuloDaFatia;
}) {
  const todas = comunidade.pessoas.map((pessoas, i) => ({
    codigo: comunidade.tipo === 'faixas' ? String(i) : comunidade.codigos[i],
    pessoas,
  }));
  // Faixas vazias nas pontas só poluem (jogos com 15 ou 17 faixas); a da própria pessoa fica sempre.
  const meuIndice = todas.findIndex((f) => f.codigo === meuCodigo);
  const [de, ate] = intervaloVisivel(comunidade.pessoas, meuIndice === -1 ? null : meuIndice);
  const fatias = todas.slice(de, ate + 1);
  return (
    <section className="jd-comunidade" aria-labelledby="jd-comunidade-titulo">
      <h3 id="jd-comunidade-titulo">{TEXTOS.fim.comunidade}</h3>
      <ul className="jd-grafico">
        {fatias.map(({ codigo, pessoas }) => {
          const minha = meuCodigo === codigo;
          const percentual = percentualDe(pessoas, comunidade.total);
          return (
            <li key={codigo} className={`jd-grafico-linha${minha ? ' jd-grafico-minha' : ''}`}>
              <span className="jd-grafico-nome">
                {rotulo(codigo, comunidade)}
                {minha && <b className="jd-voce"> ({TEXTOS.fim.voce})</b>}
              </span>
              <span className="jd-grafico-trilho" aria-hidden="true">
                <span className="jd-grafico-barra" style={{ width: `${Math.min(100, Math.max(0, percentual))}%` }} />
              </span>
              <span className="jd-grafico-valor">
                {formatarPercentual(percentual)} <span className="jd-grafico-pessoas">· {TEXTOS.fim.pessoas(pessoas)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="ddo-dica">{TEXTOS.fim.jogaramHoje(comunidade.total)}</p>
      {percentil !== null && <p className="jd-percentil">{TEXTOS.fim.percentil(percentil)}</p>}
    </section>
  );
}

export function PainelSequencia({ sequencia }: { sequencia: ResumoSequencia }) {
  const itens: [string, number][] = [
    [TEXTOS.sequencia.atual, sequencia.atual],
    [TEXTOS.sequencia.melhor, sequencia.melhor],
    [TEXTOS.sequencia.jogados, sequencia.jogados],
  ];
  return (
    <section className="jd-sequencia" aria-labelledby="jd-sequencia-titulo">
      <h3 id="jd-sequencia-titulo">{TEXTOS.sequencia.titulo}</h3>
      <dl className="jd-sequencia-lista">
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
    <p className="jd-proximo" aria-live="off">
      <span aria-hidden="true">
        {TEXTOS.fim.proximo} <time dateTime={proximoEm}>{hhmmss}</time>
      </span>
      <span className="sr-only">{TEXTOS.fim.proximoLeitor}</span>
    </p>
  );
}

/** "Como jogar": aberto só na primeira visita ao jogo. */
export function ComoJogar({ sigla, itens }: { sigla: string; itens: readonly string[] }) {
  const primeira = usePrimeiraVisita(chaveComoJogar(sigla));
  return (
    <details className="jd-como-jogar" open={primeira}>
      <summary>{TEXTOS.comoJogar.titulo}</summary>
      <ul>
        {itens.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </details>
  );
}

/** Selo "Ensaio" e, abaixo, a situação da fila real (só aparece quando o servidor informa). */
export function SeloEnsaio({ ensaio }: { ensaio: Ensaio }) {
  const fila = ensaio.filaReal === 'nao_se_aplica' ? null : ensaio.filaReal === 'ok' ? TEXTOS.ensaio.filaReal.ok(ensaio.dias) : TEXTOS.ensaio.filaReal[ensaio.filaReal];
  return (
    <div className="jd-ensaio" role="note">
      <span className="jd-selo-ensaio">{TEXTOS.ensaio.selo}</span>
      <p>{TEXTOS.ensaio.aviso}</p>
      {fila && <p className="jd-ensaio-fila">{fila}</p>}
    </div>
  );
}

/** Aviso de privacidade comum (D-24): fica dentro da casca, não no rodapé do site. */
export function AvisoPrivacidadeDiario() {
  return (
    <details className="ddo-privacidade jd-privacidade">
      <summary>{TEXTOS.creditos.privacidade}</summary>
      {TEXTOS.creditos.textoPrivacidade.map((p) => <p key={p}>{p}</p>)}
      <p>
        {TEXTOS.creditos.controlador} <a href="/#contato">{TEXTOS.creditos.linkContato}</a>.
      </p>
    </details>
  );
}
