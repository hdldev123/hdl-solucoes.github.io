// Suas escolhas (PLANO §6): lista por ano, imagem 9:16, texto e entrada para o mata-mata.
import { useMemo, useState } from 'react';
import { ArrowLeft, Copy, Share2, Swords } from 'lucide-react';
import { indexarCatalogo, ROTAS, type Catalogo, type Musica } from '../contrato.js';
import { TEXTOS } from '../textos.js';
import Compartilhar from '../compartilhar/Compartilhar';
import { Aviso, Capa, LinkDeezer, NomeMusica } from '../ui';
import { useFocoAoMudar } from '../hooks';

type Props = {
  catalogo: Catalogo;
  anos: number[];
  escolhas: Record<string, string>;
  pendentes: string[];
  aoVoltar: () => void;
  aoIrAno: (ano: number) => void;
};

export default function TelaEscolhas({ catalogo, anos, escolhas, pendentes, aoVoltar, aoIrAno }: Props) {
  const titulo = useFocoAoMudar<HTMLHeadingElement>(true);
  const indice = useMemo(() => indexarCatalogo(catalogo), [catalogo]);
  const [compartilhar, setCompartilhar] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const itens = useMemo(
    () =>
      anos
        .map((ano) => ({ ano, musica: indice.get(escolhas[String(ano)])?.musica as Musica | undefined }))
        .filter((x): x is { ano: number; musica: Musica } => Boolean(x.musica)),
    [anos, escolhas, indice],
  );

  const copiarTexto = async () => {
    const texto = TEXTOS.escolhas.textoLista(itens.map(({ ano, musica }) => `${ano} — ${musica.titulo} (${musica.artista})`));
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'disco-de-ouro.txt';
      a.click();
      URL.revokeObjectURL(url);
    }
    setCopiado(true);
  };

  return (
    <section className="ddo-escolhas" aria-labelledby="ddo-escolhas-titulo">
      <div className="ddo-barra">
        <button type="button" className="ddo-botao-icone" onClick={aoVoltar}>
          <ArrowLeft size={18} aria-hidden="true" /> <span>{TEXTOS.ano.menu}</span>
        </button>
      </div>
      <header className="ddo-secao-cabeca">
        <h1 id="ddo-escolhas-titulo" ref={titulo} tabIndex={-1}>{TEXTOS.escolhas.titulo}</h1>
        <p>{TEXTOS.jogo.progresso(itens.length, anos.length)}</p>
      </header>

      {itens.length === 0 ? (
        <Aviso>{TEXTOS.escolhas.vazio}</Aviso>
      ) : (
        <div className="ddo-acoes">
          <button type="button" className="button button-primary" onClick={() => setCompartilhar(true)}>
            <Share2 size={18} aria-hidden="true" /> {TEXTOS.escolhas.compartilhar}
          </button>
          <button type="button" className="button ddo-botao-secundario" onClick={copiarTexto}>
            <Copy size={18} aria-hidden="true" /> {TEXTOS.escolhas.copiarTexto}
          </button>
          {itens.length >= 2 ? (
            <a className="button ddo-botao-secundario" href={ROTAS.mataMata}>
              <Swords size={18} aria-hidden="true" /> {TEXTOS.escolhas.irMataMata}
            </a>
          ) : (
            <span className="ddo-dica">{TEXTOS.escolhas.precisaDois}</span>
          )}
          <span className="sr-only" aria-live="polite">{copiado ? TEXTOS.escolhas.copiado : ''}</span>
        </div>
      )}

      <ol className="ddo-lista-anos">
        {anos.map((ano) => {
          const musica = indice.get(escolhas[String(ano)])?.musica;
          return (
            <li key={ano} className={musica ? '' : 'ddo-lista-vazia'}>
              <span className="ddo-lista-ano">{ano}</span>
              {musica ? (
                <>
                  <Capa musica={musica} ano={ano} />
                  <span className="ddo-lista-nome">
                    <NomeMusica musica={musica} />
                    {pendentes.includes(String(ano)) && <span className="ddo-genero">{TEXTOS.escolhas.pendente}</span>}
                  </span>
                  <LinkDeezer musica={musica} compacto />
                  <button type="button" className="ddo-link-discreto" onClick={() => aoIrAno(ano)}>{TEXTOS.escolhas.mudar}</button>
                </>
              ) : (
                <button type="button" className="ddo-link-discreto" onClick={() => aoIrAno(ano)}>{TEXTOS.ano.escolher}</button>
              )}
            </li>
          );
        })}
      </ol>

      {compartilhar && <Compartilhar tipo="escolhas" itens={itens} totalAnos={anos.length} aoFechar={() => setCompartilhar(false)} />}
    </section>
  );
}
