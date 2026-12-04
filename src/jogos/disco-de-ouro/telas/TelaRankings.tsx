// Rankings (PLANO §6): mais escolhidas de cada década e top 7 + 3 por ano, ao vivo com cache de 60 s.
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { api } from '../api/cliente.js';
import { indexarCatalogo, type Catalogo, type RankingAno, type RespostaRankings, type ResultadoOpcao } from '../contrato.js';
import { TEXTOS } from '../textos.js';
import { Capa, Carregando, ErroComTentativa, NomeMusica } from '../ui';
import { useFocoAoMudar } from '../hooks';

type Props = { catalogo: Catalogo; anos: number[]; escolhas: Record<string, string>; aoVoltar: () => void };

export default function TelaRankings({ catalogo, escolhas, aoVoltar }: Props) {
  const titulo = useFocoAoMudar<HTMLHeadingElement>(true);
  const indice = useMemo(() => indexarCatalogo(catalogo), [catalogo]);
  const [dados, setDados] = useState<RespostaRankings | null>(null);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let vivo = true;
    setErro(false);
    api.rankings().then(
      (r) => vivo && setDados(r),
      () => vivo && setErro(true),
    );
    return () => {
      vivo = false;
    };
  }, [tentativa]);

  const decadas = useMemo(() => {
    if (!dados) return [];
    const melhores = new Map<number, { ano: number; opcao: ResultadoOpcao }>();
    for (const a of dados.anos) {
      const lider = a.top[0];
      if (!lider || lider.votos === 0) continue;
      const decada = Math.floor(a.ano / 10) * 10;
      const atual = melhores.get(decada);
      if (!atual || lider.votos > atual.opcao.votos) melhores.set(decada, { ano: a.ano, opcao: lider });
    }
    return [...melhores.entries()].sort((x, y) => x[0] - y[0]);
  }, [dados]);

  const segundos = dados ? Math.max(0, (Date.now() - Date.parse(dados.atualizadoEm)) / 1000) : 0;

  return (
    <section className="ddo-rankings" aria-labelledby="ddo-rankings-titulo">
      <div className="ddo-barra">
        <button type="button" className="ddo-botao-icone" onClick={aoVoltar}>
          <ArrowLeft size={18} aria-hidden="true" /> <span>{TEXTOS.ano.menu}</span>
        </button>
      </div>
      <header className="ddo-secao-cabeca">
        <h1 id="ddo-rankings-titulo" ref={titulo} tabIndex={-1}>{TEXTOS.rankings.titulo}</h1>
        {dados && <p>{TEXTOS.rankings.atualizado(segundos)}</p>}
      </header>

      {erro && <ErroComTentativa texto={TEXTOS.rankings.indisponivel} aoTentar={() => setTentativa((n) => n + 1)} />}
      {!erro && !dados && <Carregando tela />}

      {dados && (
        <>
          <h2 className="ddo-subtitulo">{TEXTOS.rankings.decadas}</h2>
          {decadas.length === 0 ? (
            <p className="ddo-dica">{TEXTOS.rankings.semVotos}</p>
          ) : (
            <ul className="ddo-decadas">
              {decadas.map(([decada, { ano, opcao }]) => {
                const musica = indice.get(opcao.id)?.musica;
                if (!musica) return null;
                return (
                  <li key={decada}>
                    <span className="eyebrow">{TEXTOS.rankings.decada(decada)}</span>
                    <Capa musica={musica} ano={ano} />
                    <NomeMusica musica={musica} />
                    <span className="ddo-dica">{ano} · {TEXTOS.resultado.votos(opcao.votos)}</span>
                  </li>
                );
              })}
            </ul>
          )}

          <h2 className="ddo-subtitulo">{TEXTOS.rankings.porAno}</h2>
          <ol className="ddo-ranking-anos">
            {dados.anos.filter((a) => a.total > 0).map((a) => (
              <RankingDoAno key={a.ano} ranking={a} meuVoto={escolhas[String(a.ano)]} indice={indice} />
            ))}
          </ol>
          {dados.anos.some((a) => a.total === 0) && (
            <p className="ddo-dica ddo-sem-votos">
              {TEXTOS.rankings.anosSemVotos} {dados.anos.filter((a) => a.total === 0).map((a) => a.ano).join(', ')}.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function RankingDoAno({ ranking, meuVoto, indice }: {
  ranking: RankingAno;
  meuVoto: string | undefined;
  indice: ReturnType<typeof indexarCatalogo>;
}) {
  const [mais, setMais] = useState(false);
  const linhas = mais ? [...ranking.top, ...ranking.resto] : ranking.top;
  return (
    <li className="ddo-ranking-ano">
      <h3>{ranking.ano} <span className="ddo-dica">{TEXTOS.resultado.votos(ranking.total)}</span></h3>
      {ranking.total === 0 ? (
        <p className="ddo-dica">{TEXTOS.rankings.semVotos}</p>
      ) : (
        <>
          <ol className="ddo-barras">
            {linhas.map((o) => {
              const musica = indice.get(o.id)?.musica;
              if (!musica) return null;
              const meu = o.id === meuVoto;
              return (
                <li key={o.id} className={meu ? 'ddo-barra-minha' : ''}>
                  <span className="ddo-barra-nome">
                    <span translate="no" lang="pt-BR">{musica.titulo}</span>
                    <span className="ddo-dica" translate="no" lang="pt-BR"> · {musica.artista}</span>
                    {meu && <span className="ddo-selo">{TEXTOS.rankings.seuVoto}</span>}
                  </span>
                  <span className="ddo-percentual-barra" aria-hidden="true"><span style={{ width: `${o.percentual}%` }} /></span>
                  <strong>{String(o.percentual).replace('.', ',')}%</strong>
                </li>
              );
            })}
          </ol>
          {ranking.resto.length > 0 && (
            <button type="button" className="ddo-link-discreto" onClick={() => setMais((v) => !v)} aria-expanded={mais}>
              {mais ? TEXTOS.rankings.menosTres : TEXTOS.rankings.maisTres}
            </button>
          )}
        </>
      )}
    </li>
  );
}
