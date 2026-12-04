// Peças de interface compartilhadas pelo Disco de Ouro.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { ExternalLink, Pause, Play, RotateCcw } from 'lucide-react';
import { coresDaArte } from './arte.js';
import { linkDeezer, type Musica } from './contrato.js';
import { TEXTOS } from './textos.js';

/** Capa do Deezer; sem capa (ou se a imagem falhar), um disco com cores do id. */
export function Capa({ musica, ano, grande = false }: { musica: Musica; ano?: number; grande?: boolean }) {
  const [falhou, setFalhou] = useState(false);
  if (musica.capa && !falhou) {
    return (
      <img
        className={`ddo-capa${grande ? ' ddo-capa-grande' : ''}`}
        src={grande ? musica.capa.replace('/250x250-', '/500x500-') : musica.capa}
        alt=""
        loading="lazy"
        decoding="async"
        width={grande ? 500 : 250}
        height={grande ? 500 : 250}
        onError={() => setFalhou(true)}
      />
    );
  }
  const cores = coresDaArte(musica.id);
  const estilo = { '--rotulo': cores.rotulo, '--rotulo-escuro': cores.rotuloEscuro } as CSSProperties;
  return (
    <div className={`ddo-capa ddo-capa-arte${grande ? ' ddo-capa-grande' : ''}`} style={estilo} aria-hidden="true">
      <span>{ano ?? ''}</span>
    </div>
  );
}

/** Título e artista: nomes próprios não são traduzidos pelo navegador (PLANO D11). */
export function NomeMusica({ musica, comoTitulo = false }: { musica: Musica; comoTitulo?: boolean }) {
  const Titulo = comoTitulo ? 'h3' : 'strong';
  return (
    <span className="ddo-nome">
      <Titulo className="ddo-nome-titulo" translate="no" lang="pt-BR">{musica.titulo}</Titulo>
      <span className="ddo-nome-artista" translate="no" lang="pt-BR">{musica.artista}</span>
    </span>
  );
}

export function LinkDeezer({ musica, compacto = false }: { musica: Musica; compacto?: boolean }) {
  if (!musica.audio) return null;
  return (
    <a
      className={`ddo-link-deezer${compacto ? ' ddo-link-deezer-compacto' : ''}`}
      href={linkDeezer(musica.audio.deezerId)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${TEXTOS.ano.ouvirNoDeezer}: ${musica.titulo}`}
    >
      {compacto ? 'Deezer' : TEXTOS.ano.ouvirNoDeezer}
      <ExternalLink size={compacto ? 12 : 14} aria-hidden="true" />
    </a>
  );
}

export type EstadoDoPlay = 'parado' | 'carregando' | 'tocando';

/**
 * Botão redondo de ouvir/pausar sobre a capa. Carregando, mostra o anel girando e o clique cancela:
 * a pessoa vê na hora que a troca de música foi aceita, mesmo antes do som chegar.
 */
export function BotaoTocar({ estado, titulo, aoClicar, tamanho = 20 }: {
  estado: EstadoDoPlay;
  titulo: string;
  aoClicar: () => void;
  tamanho?: number;
}) {
  const acao = estado === 'parado' ? TEXTOS.ano.ouvir : estado === 'carregando' ? TEXTOS.ano.carregandoPrevia : TEXTOS.ano.pausar;
  return (
    <button
      type="button"
      className="ddo-tocar"
      onClick={aoClicar}
      aria-pressed={estado !== 'parado'}
      aria-busy={estado === 'carregando' || undefined}
    >
      {estado === 'carregando' ? (
        <span className="ddo-tocar-girando" aria-hidden="true" />
      ) : estado === 'tocando' ? (
        <Pause size={tamanho} aria-hidden="true" />
      ) : (
        <Play size={tamanho} aria-hidden="true" />
      )}
      <span className="sr-only">{acao}: {titulo}</span>
    </button>
  );
}

/** Logo do Deezer (diretrizes do Deezer, PLANO D22). TODO: trocar pelo arquivo oficial da marca. */
export function LogoDeezer() {
  return (
    <span className="ddo-logo-deezer" role="img" aria-label="Deezer">
      <span aria-hidden="true" className="ddo-logo-deezer-barras">
        <i /><i /><i /><i />
      </span>
      <span aria-hidden="true">Deezer</span>
    </span>
  );
}

export function CreditosJogo() {
  return (
    <div className="ddo-creditos">
      <a className="ddo-credito-deezer" href="https://www.deezer.com/" target="_blank" rel="noopener noreferrer">
        <span>{TEXTOS.creditos.previas}</span>
        <LogoDeezer />
      </a>
      <details className="ddo-privacidade">
        <summary>{TEXTOS.creditos.privacidade}</summary>
        {TEXTOS.creditos.textoPrivacidade.map((p) => <p key={p}>{p}</p>)}
        <p>
          {TEXTOS.creditos.controlador} <a href="/#contato">{TEXTOS.creditos.linkContato}</a>.
        </p>
      </details>
    </div>
  );
}

/** `tela`: carregamento da tela inteira (reserva a altura da janela, para o rodapé não pular quando o conteúdo chega). */
export function Carregando({ texto = TEXTOS.geral.carregando, tela = false }: { texto?: string; tela?: boolean }) {
  return (
    <div className={`ddo-carregando${tela ? ' ddo-carregando-tela' : ''}`} role="status">
      <span className="ddo-girando" aria-hidden="true" />
      <span>{texto}</span>
    </div>
  );
}

export function ErroComTentativa({ texto, aoTentar }: { texto: string; aoTentar: () => void }) {
  return (
    <div className="ddo-erro" role="alert">
      <p>{texto}</p>
      <button type="button" className="button ddo-botao-secundario" onClick={aoTentar}>
        <RotateCcw size={16} aria-hidden="true" /> {TEXTOS.geral.tentarDeNovo}
      </button>
    </div>
  );
}

export function Aviso({ children, tom = 'info' }: { children: ReactNode; tom?: 'info' | 'alerta' }) {
  return <p className={`ddo-aviso ddo-aviso-${tom}`} role={tom === 'alerta' ? 'alert' : 'status'}>{children}</p>;
}
