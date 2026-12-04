// Folha de compartilhamento: prévia da imagem 9:16, Web Share com arquivo no celular, download no resto.
import { useEffect, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { type Musica } from '../contrato.js';
import { TEXTOS } from '../textos.js';
import { Carregando } from '../ui';
import { useFocoAoMudar } from '../hooks';
import { gerarImagem } from './imagem.js';

type Props = {
  tipo: 'escolhas' | 'campea';
  itens: { ano: number; musica: Musica }[];
  totalAnos?: number;
  aoFechar: () => void;
};

export default function Compartilhar({ tipo, itens, totalAnos, aoFechar }: Props) {
  const titulo = useFocoAoMudar<HTMLHeadingElement>(true);
  const [imagem, setImagem] = useState<{ blob: Blob; url: string } | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let vivo = true;
    let url = '';
    gerarImagem({ tipo, itens, totalAnos }).then(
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
  }, [tipo, itens, totalAnos]);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoFechar();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [aoFechar]);

  const arquivo = imagem ? new File([imagem.blob], TEXTOS.compartilhar.arquivo, { type: 'image/png' }) : null;
  const podeCompartilhar = Boolean(arquivo && typeof navigator.canShare === 'function' && navigator.canShare({ files: [arquivo] }));

  const compartilhar = async () => {
    if (!arquivo) return;
    try {
      await navigator.share({ files: [arquivo], title: TEXTOS.jogo.nome });
    } catch {
      // Cancelado pela pessoa: nada a fazer.
    }
  };

  return (
    <div className="ddo-sobreposicao" onClick={aoFechar}>
      <div className="ddo-dialogo ddo-compartilhar" role="dialog" aria-modal="true" aria-labelledby="ddo-comp-titulo" onClick={(e) => e.stopPropagation()}>
        <div className="ddo-dialogo-cabeca">
          <h2 id="ddo-comp-titulo" ref={titulo} tabIndex={-1}>{TEXTOS.compartilhar.titulo}</h2>
          <button type="button" className="ddo-fechar" onClick={aoFechar}>{TEXTOS.geral.fechar}</button>
        </div>
        {falhou && <p className="ddo-aviso ddo-aviso-alerta" role="alert">{TEXTOS.compartilhar.falhou}</p>}
        {!falhou && !imagem && <Carregando texto={TEXTOS.compartilhar.gerando} />}
        {imagem && (
          <>
            <img className="ddo-previa-imagem" src={imagem.url} alt={tipo === 'campea' ? TEXTOS.compartilhar.tituloCampea : TEXTOS.compartilhar.tituloEscolhas} />
            <div className="ddo-acoes">
              {podeCompartilhar && (
                <button type="button" className="button button-primary" onClick={compartilhar}>
                  <Share2 size={18} aria-hidden="true" /> {TEXTOS.compartilhar.compartilhar}
                </button>
              )}
              <a className={`button ${podeCompartilhar ? 'ddo-botao-secundario' : 'button-primary'}`} href={imagem.url} download={TEXTOS.compartilhar.arquivo}>
                <Download size={18} aria-hidden="true" /> {TEXTOS.compartilhar.baixar}
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
