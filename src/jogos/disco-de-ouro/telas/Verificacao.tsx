// Confirmação do Cloudflare Turnstile antes do primeiro voto da sessão (PLANO D7).
import { useEffect, useRef, useState } from 'react';
import { obterToken } from '../turnstile';
import { TEXTOS } from '../textos.js';
import { useFocoAoMudar } from '../hooks';

type Props = {
  aoToken: (token: string) => void;
  aoFalhaDeRede: () => void;
  aoCancelar: () => void;
  /** Textos próprios de outro jogo; sem eles valem os do Disco de Ouro. */
  titulo?: string;
  texto?: string;
};

export default function Verificacao({ aoToken, aoFalhaDeRede, aoCancelar, titulo: tituloDoJogo, texto }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const titulo = useFocoAoMudar<HTMLHeadingElement>(true);
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!caixa.current) return undefined;
    setFalhou(false);
    const { token, cancelar } = obterToken(caixa.current);
    let vivo = true;
    token.then(
      (t) => {
        if (vivo) aoToken(t);
      },
      (erro: Error) => {
        if (!vivo) return;
        // Script do Turnstile não carregou: provavelmente sem rede. O voto fica no aparelho.
        if (erro.message === 'cancelado') return;
        if (/não carregou|ausente/.test(erro.message)) aoFalhaDeRede();
        else setFalhou(true);
      },
    );
    return () => {
      vivo = false;
      cancelar();
    };
    // aoToken/aoFalhaDeRede mudam a cada render do pai; o widget só recomeça numa nova tentativa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tentativa]);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoCancelar();
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [aoCancelar]);

  return (
    <div className="ddo-sobreposicao">
      <div className="ddo-dialogo ddo-dialogo-estreito" role="dialog" aria-modal="true" aria-labelledby="ddo-verif-titulo">
        <h2 id="ddo-verif-titulo" ref={titulo} tabIndex={-1}>{tituloDoJogo ?? TEXTOS.verificacao.titulo}</h2>
        <p>{texto ?? TEXTOS.verificacao.texto}</p>
        <div ref={caixa} className="ddo-turnstile" />
        {falhou && (
          <p className="ddo-aviso ddo-aviso-alerta" role="alert">
            {TEXTOS.verificacao.falhou}{' '}
            <button type="button" className="ddo-link-discreto" onClick={() => setTentativa((n) => n + 1)}>
              {TEXTOS.geral.tentarDeNovo}
            </button>
          </p>
        )}
        <button type="button" className="ddo-fechar" onClick={aoCancelar}>{TEXTOS.geral.fechar}</button>
      </div>
    </div>
  );
}
