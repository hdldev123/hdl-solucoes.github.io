// Tela do fim da partida: resultado, revelação, comunidade, sequência e compartilhar (sem spoiler).
import { useCallback, useState } from 'react';
import { ArrowRight, Copy, ExternalLink, Pause, Play, Share2 } from 'lucide-react';
import type { DesafioAtivo } from '../contrato.js';
import { compartilharTexto, textoCompartilhar } from '../compartilhar.js';
import { gerarImagem, textoAlternativo } from '../imagem.js';
import FolhaCompartilhar from '../../compartilhar/FolhaCompartilhar';
import { linkCompleto } from '../../compartilhar/textos.js';
import type { calcularSequencia } from '../sequencia.js';
import { ROTAS } from '../contrato.js';
import { TEXTOS } from '../textos.js';
import { useFocoAoMudar, type TrechoUsavel } from '../hooks';
import { ContagemProximo, GraficoComunidade, PainelSequencia, Quadradinhos } from '../ui';

type Props = {
  desafio: DesafioAtivo;
  sequencia: ReturnType<typeof calcularSequencia>;
  trecho: TrechoUsavel;
  deslocamento: number;
  /** Já houve uma jogada nesta página: só então o foco vai ao resultado. */
  focar: boolean;
  aoOuvirDeNovo: () => void;
};

const SO_DEEZER = /^https:\/\/(www\.)?deezer\.com\//;
const SO_CAPA = /^https:\/\/[a-z0-9-]+\.dzcdn\.net\//;

function Capa({ url }: { url: string | null }) {
  const [falhou, setFalhou] = useState(false);
  if (!url || falhou || !SO_CAPA.test(url)) {
    return <div className="pa-capa pa-capa-vazia" aria-hidden="true" />;
  }
  return (
    <img
      className="pa-capa"
      src={url.replace('/250x250-', '/500x500-')}
      alt={TEXTOS.fim.capaAlt}
      width={500}
      height={500}
      decoding="async"
      onError={() => setFalhou(true)}
    />
  );
}

export default function TelaFim({ desafio, sequencia, trecho, deslocamento, focar, aoOuvirDeNovo }: Props) {
  const { partida, revelacao, comunidade } = desafio;
  const resultado = partida.resultado;
  const acertou = resultado !== null && resultado !== 'x';
  const titulo = useFocoAoMudar<HTMLHeadingElement>(`${desafio.dia}-${resultado}`, focar);
  const [aviso, setAviso] = useState('');
  const [folhaAberta, setFolhaAberta] = useState(false);
  const texto = resultado ? textoCompartilhar({ numero: desafio.numero, resultado, historico: partida.historico.join('') }) : '';
  const { numero } = desafio;
  const historico = partida.historico;
  const gerar = useCallback(
    () => gerarImagem({ numero, resultado: resultado ?? 'x', historico, sequencia, comunidade }),
    [numero, resultado, historico, sequencia, comunidade],
  );
  const fecharFolha = useCallback(() => setFolhaAberta(false), []);

  const copiar = async () => {
    const r = await compartilharTexto(texto, { clipboard: navigator.clipboard });
    setAviso(r === 'copiado' ? TEXTOS.fim.copiado : r === 'falhou' ? TEXTOS.fim.compartilharFalhou : '');
  };

  return (
    <section className="pa-fim" aria-labelledby="pa-titulo">
      <header className="ddo-secao-cabeca pa-cabeca">
        <span className="eyebrow">{TEXTOS.jogo.eyebrow}</span>
        <h1 id="pa-titulo">{TEXTOS.jogo.titulo(desafio.numero)}</h1>
      </header>

      <div aria-live="polite" className="pa-resultado">
        <h2 ref={titulo} tabIndex={-1} className={acertou ? 'pa-resultado-acertou' : 'pa-resultado-errou'}>
          {acertou ? TEXTOS.fim.acertou(resultado) : TEXTOS.fim.naoAcertou}
        </h2>
      </div>
      <Quadradinhos historico={partida.historico} />

      {revelacao && (
        <div className="pa-revelacao">
          <Capa url={revelacao.capa} />
          <div className="pa-revelacao-texto">
            <span className="eyebrow">{TEXTOS.fim.revelacao}</span>
            <h3 translate="no">{revelacao.titulo}</h3>
            <p className="pa-revelacao-artista" translate="no">{revelacao.artista}</p>
            <p className="ddo-dica">{TEXTOS.fim.ano(revelacao.ano)}</p>
            <div className="ddo-acoes">
              {desafio.audio && (
                <button type="button" className="button ddo-botao-secundario" onClick={aoOuvirDeNovo}>
                  {trecho.tocando ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
                  {trecho.tocando ? TEXTOS.fim.parar : TEXTOS.fim.ouvirDeNovo}
                </button>
              )}
              {SO_DEEZER.test(revelacao.linkDeezer) && (
                <a className="button ddo-botao-secundario" href={revelacao.linkDeezer} target="_blank" rel="noopener noreferrer">
                  {TEXTOS.fim.ouvirNoDeezer} <ExternalLink size={16} aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {comunidade && comunidade.total > 0 ? (
        <GraficoComunidade comunidade={comunidade} meu={resultado} />
      ) : (
        <p className="ddo-dica">{TEXTOS.fim.semComunidade}</p>
      )}

      {sequencia.jogados > 0 && <PainelSequencia sequencia={sequencia} />}

      <div className="ddo-acoes pa-compartilhar">
        <button type="button" className="button button-primary" onClick={() => setFolhaAberta(true)}>
          <Share2 size={18} aria-hidden="true" /> {TEXTOS.fim.compartilhar}
        </button>
        <button type="button" className="button ddo-botao-secundario" onClick={copiar}>
          <Copy size={18} aria-hidden="true" /> {TEXTOS.fim.copiar}
        </button>
      </div>
      <p className="ddo-status pa-status" aria-live="polite">{aviso}</p>

      {folhaAberta && resultado && (
        <FolhaCompartilhar
          gerar={gerar}
          nomeArquivo={`primeiro-acorde-${numero}.png`}
          alt={textoAlternativo({ numero, resultado, historico, sequencia })}
          texto={texto}
          tituloCompartilhamento={TEXTOS.jogo.nome}
          link={linkCompleto(ROTAS.jogo)}
          aoFechar={fecharFolha}
        />
      )}

      <ContagemProximo proximoEm={desafio.proximoEm} deslocamento={deslocamento} />

      <a className="text-link" href={ROTAS.hub}>
        {TEXTOS.geral.verJogos} <ArrowRight size={16} aria-hidden="true" />
      </a>
    </section>
  );
}
