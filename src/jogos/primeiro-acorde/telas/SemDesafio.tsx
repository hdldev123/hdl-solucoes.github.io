// Antes do início ou depois do fim da fila (ou com o desafio indisponível): sem música para jogar.
import { ArrowRight, RotateCcw } from 'lucide-react';
import { ROTAS, type SemDesafio as RespostaSemDesafio } from '../contrato.js';
import type { calcularSequencia } from '../sequencia.js';
import { TEXTOS } from '../textos.js';
import { useFocoAoMudar } from '../hooks';
import { PainelSequencia } from '../ui';

type Props = {
  resposta: RespostaSemDesafio;
  sequencia: ReturnType<typeof calcularSequencia>;
  aoTentar: () => void;
};

/** AAAA-MM-DD → DD/MM. */
function dataCurta(dia: string | null) {
  const m = dia ? /^\d{4}-(\d{2})-(\d{2})$/.exec(dia) : null;
  return m ? `${m[2]}/${m[1]}` : null;
}

export default function SemDesafio({ resposta, sequencia, aoTentar }: Props) {
  const titulo = useFocoAoMudar<HTMLHeadingElement>(resposta.motivo, false);
  const texto =
    resposta.motivo === 'antes_do_inicio'
      ? TEXTOS.semDesafio.antesDoInicio(dataCurta(resposta.comecaEm))
      : resposta.motivo === 'fila_encerrada'
        ? TEXTOS.semDesafio.filaEncerrada
        : TEXTOS.semDesafio.indisponivel;

  return (
    <section className="pa-sem-desafio" aria-labelledby="pa-titulo">
      <header className="ddo-secao-cabeca">
        <span className="eyebrow">{TEXTOS.jogo.eyebrow}</span>
        <h1 id="pa-titulo" ref={titulo} tabIndex={-1}>{TEXTOS.semDesafio.titulo}</h1>
        <p role="status">{texto}</p>
      </header>
      {sequencia.jogados > 0 && <PainelSequencia sequencia={sequencia} />}
      <div className="ddo-acoes">
        {resposta.motivo === 'indisponivel' && (
          <button type="button" className="button ddo-botao-secundario" onClick={aoTentar}>
            <RotateCcw size={16} aria-hidden="true" /> {TEXTOS.geral.tentarDeNovo}
          </button>
        )}
        <a className="button button-primary" href={ROTAS.hub}>
          {TEXTOS.geral.verJogos} <ArrowRight size={18} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
