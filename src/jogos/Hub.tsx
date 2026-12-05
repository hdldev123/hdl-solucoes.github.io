// /jogos/: lista os minigames do registro em 4 grupos (C8; docs/jogos/diario/PLANO.md, D-22).
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, AudioLines, Coins, Compass, Crown, Disc3, EyeOff, Hexagon, LayoutGrid, Smile, Thermometer } from 'lucide-react';
import { JOGOS_PRONTOS } from './registro.js';
import { GRUPOS } from './diario/contrato.js';
import { ESTREIA_DIARIOS } from './diario/estreia.js';
import { diaDeBrasilia } from './diario/dia.js';
import { visibilidadeDoJogo } from './diario/visibilidade.js';
import { ambienteDoNavegador } from './diario/ambiente';
import { TEXTOS } from './disco-de-ouro/textos.js';
import { lerJson } from './disco-de-ouro/progresso.js';

const ICONES: Record<string, LucideIcon> = {
  Disc3, AudioLines, LayoutGrid, Smile, Coins, Compass, Crown, EyeOff, Hexagon, Thermometer,
};

/** O histórico guarda `dias[AAAA-MM-DD]` por dia jogado (o do Primeiro Acorde tem o mesmo formato). */
function jogadoHoje(chaveHistorico: string | null, hoje: string): boolean {
  if (!chaveHistorico) return false;
  const historico = lerJson(chaveHistorico) as { dias?: Record<string, unknown> } | null;
  return Boolean(historico?.dias?.[hoje]);
}

export default function Hub() {
  const ambiente = ambienteDoNavegador();
  const hoje = diaDeBrasilia(Date.now());
  const visiveis = JOGOS_PRONTOS.map((jogo) => ({
    jogo,
    ...visibilidadeDoJogo(jogo, { ambiente, estreia: ESTREIA_DIARIOS, hoje }),
  })).filter((item) => item.visivel);
  const grupos = GRUPOS.map((grupo) => ({ grupo, itens: visiveis.filter((item) => item.jogo.grupo === grupo.id) })).filter((g) => g.itens.length > 0);

  return (
    <section className="jogos-hub" aria-labelledby="jogos-hub-titulo">
      <header className="ddo-secao-cabeca">
        <span className="eyebrow">Minigames</span>
        <h1 id="jogos-hub-titulo">{TEXTOS.hub.titulo}</h1>
        <p>{TEXTOS.hub.subtitulo}</p>
      </header>
      {grupos.map(({ grupo, itens }) => (
        <section key={grupo.id} className="jogos-grupo" aria-labelledby={`jogos-grupo-${grupo.id}`}>
          <h2 id={`jogos-grupo-${grupo.id}`} className="jogos-grupo-titulo">{grupo.titulo}</h2>
          <ul className="jogos-lista">
            {itens.map(({ jogo, ensaio }) => {
              const Icone = ICONES[jogo.icone] ?? Disc3;
              return (
                <li key={jogo.slug} className="jogos-cartao">
                  <span className="jogos-cartao-icone" aria-hidden="true"><Icone size={34} /></span>
                  <h3>
                    {jogo.titulo}
                    {ensaio ? <>{' '}<span className="jogos-selo-ensaio">Ensaio</span></> : null}
                  </h3>
                  {jogo.diario || jogadoHoje(jogo.chaveHistorico, hoje) ? (
                    <p className="jogos-selos">
                      {jogo.diario ? <span className="jogos-selo">Todo dia</span> : null}
                      {jogadoHoje(jogo.chaveHistorico, hoje) ? <span className="jogos-selo jogos-selo-feito">Jogado hoje</span> : null}
                    </p>
                  ) : null}
                  <p>{jogo.resumo}</p>
                  <a className="button button-primary" href={jogo.rota}>
                    {TEXTOS.hub.jogar} <ArrowRight size={18} aria-hidden="true" />
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="ddo-dica">{TEXTOS.hub.maisEmBreve}</p>
    </section>
  );
}
