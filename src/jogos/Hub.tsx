// /jogos/: lista os minigames do registro (C8).
import { ArrowRight, AudioLines, Disc3 } from 'lucide-react';
import { JOGOS } from './registro.js';
import { TEXTOS } from './disco-de-ouro/textos.js';

export default function Hub() {
  return (
    <section className="jogos-hub" aria-labelledby="jogos-hub-titulo">
      <header className="ddo-secao-cabeca">
        <span className="eyebrow">Minigames</span>
        <h1 id="jogos-hub-titulo">{TEXTOS.hub.titulo}</h1>
        <p>{TEXTOS.hub.subtitulo}</p>
      </header>
      <ul className="jogos-lista">
        {JOGOS.map((jogo) => (
          <li key={jogo.slug} className={`jogos-cartao${jogo.status === 'em-breve' ? ' jogos-cartao-em-breve' : ''}`}>
            <span className="jogos-cartao-icone" aria-hidden="true">{jogo.slug === 'primeiro-acorde' ? <AudioLines size={34} /> : <Disc3 size={34} />}</span>
            <h2>{jogo.titulo}</h2>
            <p>{jogo.resumo}</p>
            {jogo.status === 'disponivel' ? (
              <a className="button button-primary" href={jogo.rota}>
                {TEXTOS.hub.jogar} <ArrowRight size={18} aria-hidden="true" />
              </a>
            ) : (
              <span className="jogos-em-breve">{TEXTOS.hub.emBreve}</span>
            )}
          </li>
        ))}
      </ul>
      <p className="ddo-dica">{TEXTOS.hub.maisEmBreve}</p>
    </section>
  );
}
