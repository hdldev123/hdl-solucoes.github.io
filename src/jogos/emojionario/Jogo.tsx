// Emojionário (docs/jogos/emojionario/PLANO.md, seção 8): tabuleiro e revelação sobre a CascaDiaria.
import { useEffect, useMemo, useRef } from 'react';
import { X } from 'lucide-react';
import CascaDiaria, { type ContextoDoJogo } from '../diario/CascaDiaria';
import { lerSementeDoJogo } from '../diario/embaralhar.js';
import { JOGOS_DIARIOS } from '../diario/contrato.js';
import { REGRAS, ROTULO_CATEGORIA } from './regras.js';
import { ordemDasOpcoes } from './ordem.js';
import { linhasCompartilhar } from './compartilhar.js';
import { imagemDoResultado } from './imagem.js';
import { TEXTOS } from './textos.js';
import './emojionario.css';

type Conteudo = { emojis: string; extra: string; categoria: keyof typeof ROTULO_CATEGORIA; opcoes: string[]; certa: number; porque: string };
type Estado = { descartadas: number[] };

function Tabuleiro({ conteudo, estado, numero, ultimaAcao, focar, jogar }: ContextoDoJogo<Conteudo>) {
  const { descartadas } = estado as Estado;
  const ordem = useMemo(() => ordemDasOpcoes(lerSementeDoJogo(JOGOS_DIARIOS.emojionario), numero), [numero]);
  const grupo = useRef<HTMLDivElement>(null);
  const antes = useRef(descartadas.length);

  // Depois de um erro (e só depois da primeira jogada), o foco vai à primeira opção ainda ativa.
  useEffect(() => {
    if (focar && descartadas.length > antes.current) grupo.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    antes.current = descartadas.length;
  }, [descartadas.length, focar]);

  return (
    <div className="em-tabuleiro">
      <section aria-labelledby="em-titulo-emojis">
        <h2 id="em-titulo-emojis" className="sr-only">{TEXTOS.tituloEmojis}</h2>
        <p className="em-emojis">{conteudo.emojis}</p>
      </section>
      <div className="em-pistas">
        <div className="em-pista">
          <h3>{TEXTOS.pista1}</h3>
          <p>{descartadas.length >= 1 ? TEXTOS.categoriaLiberada(ROTULO_CATEGORIA[conteudo.categoria]) : TEXTOS.pista1Bloqueada}</p>
        </div>
        <div className="em-pista">
          <h3>{TEXTOS.pista2}</h3>
          {descartadas.length >= 2 ? <p className="em-emojis em-emojis-extra">{conteudo.extra}</p> : <p>{TEXTOS.pista2Bloqueada}</p>}
        </div>
      </div>
      <p className="em-contador">{TEXTOS.palpites(REGRAS.maxJogadas - descartadas.length)}</p>
      <div className="em-opcoes" role="group" aria-label={TEXTOS.opcoes} ref={grupo}>
        {ordem.map((i) => {
          const descartada = descartadas.includes(i);
          return (
            <button
              key={i}
              type="button"
              className={`button ddo-botao-secundario em-opcao${descartada ? ' em-opcao-descartada' : ''}`}
              disabled={descartada}
              onClick={() => jogar({ opcao: i })}
            >
              {descartada && <X size={18} aria-hidden="true" />}
              <span>{conteudo.opcoes[i]}</span>
              {descartada && <span className="sr-only"> ({TEXTOS.descartada})</span>}
            </button>
          );
        })}
      </div>
      <p className="em-aviso">{TEXTOS.avisos[ultimaAcao] ?? ''}</p>
    </div>
  );
}

function Revelacao({ conteudo, fim }: ContextoDoJogo<Conteudo>) {
  return (
    <div className="em-revelacao">
      <h2>{TEXTOS.era(conteudo.opcoes[conteudo.certa])}</h2>
      <p className="em-resultado">{TEXTOS.resultado(fim?.codigo ?? 'x')}</p>
      <p className="em-categoria">{ROTULO_CATEGORIA[conteudo.categoria]}</p>
      <p className="em-emojis">{conteudo.emojis}</p>
      <p className="em-emojis em-emojis-extra">{conteudo.extra}</p>
      <h3>{TEXTOS.porque}</h3>
      <p>{conteudo.porque}</p>
    </div>
  );
}

export default function Jogo() {
  return (
    <CascaDiaria<Conteudo>
      slug="emojionario"
      titulo="Emojionário"
      regras={REGRAS}
      comoJogar={TEXTOS.comoJogar}
      ehVitoria={(fim) => fim.codigo !== 'x'}
      linhasCompartilhar={({ fim }) => linhasCompartilhar(fim)}
      imagemCompartilhar={imagemDoResultado}
      textoDaAcao={(acao) => TEXTOS.avisos[acao] ?? ''}
      rotuloDaFatia={(codigo) => TEXTOS.fatia(codigo)}
      creditos={<p className="ddo-dica">{TEXTOS.creditos}</p>}
      fim={(ctx) => <Revelacao {...ctx} />}
    >
      {(ctx) => <Tabuleiro {...ctx} />}
    </CascaDiaria>
  );
}
