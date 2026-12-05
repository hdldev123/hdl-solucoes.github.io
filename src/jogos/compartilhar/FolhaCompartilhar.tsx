// Folha de compartilhamento comum aos jogos: prévia da imagem 9:16, compartilhar o arquivo com legenda
// (menu do aparelho), baixar e copiar o texto. Sem o menu do aparelho, "Baixar imagem" vira a ação principal.
import { useEffect, useMemo, useState } from 'react';
import { Copy, Download, Share2 } from 'lucide-react';
import { Carregando } from '../disco-de-ouro/ui';
import { useFocoAoMudar } from '../disco-de-ouro/hooks';
import { arquivoPng, compartilharImagem, copiarTexto, podeCompartilharArquivo } from './compartilhar.js';
import { TEXTOS_COMPARTILHAR as T } from './textos.js';

type Props = {
  /** Gera a imagem; chamada uma vez ao abrir. Mude a referência só quando os dados mudarem. */
  gerar: () => Promise<Blob>;
  /** Nome do arquivo baixado/compartilhado, ex.: 'primeiro-acorde-12.png'. */
  nomeArquivo: string;
  /** Texto alternativo da prévia. */
  alt: string;
  /** Legenda enviada junto com a imagem e copiada pelo botão "Copiar texto". */
  texto?: string;
  /** Título do compartilhamento (alguns destinos mostram). */
  tituloCompartilhamento?: string;
  aoFechar: () => void;
};

export default function FolhaCompartilhar({ gerar, nomeArquivo, alt, texto, tituloCompartilhamento, aoFechar }: Props) {
  const titulo = useFocoAoMudar<HTMLHeadingElement>(true);
  const [imagem, setImagem] = useState<{ blob: Blob; url: string } | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    let vivo = true;
    let url = '';
    setImagem(null);
    setFalhou(false);
    gerar().then(
      (blob) => {
        if (!vivo) return;
        url = URL.createObjectURL(blob);
        setImagem({ blob, url });
      },
      () => vivo && setFalhou(true),
    );
    return () => {
      vivo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [gerar]);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoFechar();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [aoFechar]);

  const arquivo = useMemo(() => (imagem ? arquivoPng(imagem.blob, nomeArquivo) : null), [imagem, nomeArquivo]);
  const podeCompartilhar = podeCompartilharArquivo(arquivo);

  const compartilhar = async () => {
    if (!arquivo) return;
    const r = await compartilharImagem({ arquivo, texto, titulo: tituloCompartilhamento });
    setAviso(r === 'compartilhado' ? T.compartilhado : r === 'falhou' ? T.compartilharFalhou : '');
  };
  const copiar = async () => {
    if (!texto) return;
    const r = await copiarTexto(texto);
    setAviso(r === 'copiado' ? T.copiado : T.copiarFalhou);
  };

  return (
    <div className="ddo-sobreposicao" onClick={aoFechar}>
      <div
        className="ddo-dialogo ddo-compartilhar"
        role="dialog"
        aria-modal="true"
        aria-labelledby="jogos-comp-titulo"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ddo-dialogo-cabeca">
          <h2 id="jogos-comp-titulo" ref={titulo} tabIndex={-1}>{T.titulo}</h2>
          <button type="button" className="ddo-fechar" onClick={aoFechar}>{T.fechar}</button>
        </div>
        {falhou && <p className="ddo-aviso ddo-aviso-alerta" role="alert">{T.falhou}</p>}
        {!falhou && !imagem && <Carregando texto={T.gerando} />}
        {imagem && (
          <>
            <img className="ddo-previa-imagem" src={imagem.url} alt={alt} width={1080} height={1920} />
            <p className="ddo-dica">{T.dica}</p>
            <div className="ddo-acoes">
              {podeCompartilhar && (
                <button type="button" className="button button-primary" onClick={compartilhar}>
                  <Share2 size={18} aria-hidden="true" /> {T.compartilhar}
                </button>
              )}
              <a
                className={`button ${podeCompartilhar ? 'ddo-botao-secundario' : 'button-primary'}`}
                href={imagem.url}
                download={nomeArquivo}
              >
                <Download size={18} aria-hidden="true" /> {T.baixar}
              </a>
              {texto && (
                <button type="button" className="button ddo-botao-secundario" onClick={copiar}>
                  <Copy size={18} aria-hidden="true" /> {T.copiarTexto}
                </button>
              )}
            </div>
          </>
        )}
        <p className="ddo-status" aria-live="polite">{aviso}</p>
      </div>
    </div>
  );
}
