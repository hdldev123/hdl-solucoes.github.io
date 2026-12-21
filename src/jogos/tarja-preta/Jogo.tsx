// Tarja Preta (docs/jogos/tarja-preta/PLANO.md, seção 8): o começo de um artigo da Wikipédia com as palavras tapadas.
// A casca comum cuida de carga, envio, comunidade, sequência e compartilhar; aqui ficam o tabuleiro e a revelação.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { Lightbulb } from 'lucide-react';
import CascaDiaria, { type ContextoDoJogo } from '../diario/CascaDiaria';
import { COMUNS } from './comuns.js';
import {
  MAX_PALPITES, REGRAS, VALOR_NAO_REVELOU, contagem, dicasDoConteudo, indiceDoConteudo, motivoSemDica, normalizar, ocorrencias,
  resumoDaPartida,
  type ConteudoTarjaPreta, type EstadoTarjaPreta,
} from './regras.js';
import { MAX_LETRAS, RE_NORMALIZADA, dividir, tamanhoDaPalavra } from './texto.js';
import { linhasDoCompartilhar } from './compartilhar.js';
import { imagemDoResultado } from './imagem.js';
import { TEXTOS, linksDoArtigo, rotuloDaFatia } from './textos.js';
import './tarja-preta.css';

type Ctx = ContextoDoJogo<ConteudoTarjaPreta>;

/** A partir deste número de palpites aparece o aviso "Restam N palpites". */
const AVISO_A_PARTIR_DE = 380;
const BALAO_MS = 2200;

/** Aviso de cada palpite aceito (o mesmo texto vai à tela e ao leitor de tela). `ctx.estado` já é o de depois da jogada. */
function textoDaAcao(acao: string, ctx: Pick<Ctx, 'conteudo' | 'estado'>): string {
  if (acao === 'titulo') return TEXTOS.avisos.titulo;
  if (acao === 'limite') return TEXTOS.avisos.limite;
  if (acao === 'desistiu') return TEXTOS.avisos.desistiu;
  const { palpites, dicas } = ctx.estado as EstadoTarjaPreta;
  if (acao === 'dica') return TEXTOS.avisos.dica(dicas, dicasDoConteudo(ctx.conteudo)[dicas - 1] ?? '');
  const palavra = palpites[palpites.length - 1] ?? '';
  const n = ocorrencias(indiceDoConteudo(ctx.conteudo), palavra);
  return acao === 'achou' ? TEXTOS.avisos.achou(palavra, n) : TEXTOS.avisos.naoAchou(palavra);
}

/** Parágrafos do texto: `\n` num separador quebra o parágrafo. `desenhar` recebe cada palavra e o índice dela em `partes`. */
function paragrafosDe(partes: readonly string[], desenhar: (palavra: string, i: number) => ReactNode): ReactNode[][] {
  const paragrafos: ReactNode[][] = [[]];
  partes.forEach((parte, i) => {
    if (i % 2 === 1) {
      paragrafos[paragrafos.length - 1].push(desenhar(parte, i));
      return;
    }
    const [primeiro, ...resto] = parte.split('\n');
    if (primeiro) paragrafos[paragrafos.length - 1].push(primeiro);
    for (const r of resto) paragrafos.push(r ? [r] : []);
  });
  return paragrafos.filter((p) => p.some((x) => typeof x !== 'string' || x.trim() !== ''));
}

type Balao = { id: string; lado: 'esq' | 'dir' };

type PropsTexto = {
  partes: readonly string[];
  /** Prefixo do identificador de cada tarja (título e texto não repetem). */
  prefixo: string;
  /** Formas já reveladas por palpite. */
  feitos: ReadonlySet<string>;
  ultimo: string | null;
  /** No fim da partida tudo aparece. */
  tudoAberto?: boolean;
  balao?: Balao | null;
  aoTocar?: (id: string, lado: 'esq' | 'dir') => void;
};

type PropsPalavra = Omit<PropsTexto, 'partes'> & { palavra: string; i: number };

function PalavraDoJogo({ palavra, i, prefixo, feitos, ultimo, tudoAberto, balao, aoTocar }: PropsPalavra) {
  const forma = normalizar(palavra);
  const comum = COMUNS.has(forma);
  const revelada = feitos.has(forma);
  if (tudoAberto) {
    if (comum || revelada) return <>{palavra}</>;
    return <span className="tp-nao-revelada">{palavra}<span className="sr-only"> ({TEXTOS.fim.naoRevelada})</span></span>;
  }
  if (comum) return <>{palavra}</>;
  if (revelada) {
    const destaque = forma === ultimo;
    return <span className={destaque ? 'tp-revelada tp-destaque' : 'tp-revelada'} data-ultimo={destaque ? 'sim' : undefined}>{palavra}</span>;
  }
  const letras = tamanhoDaPalavra(palavra);
  const id = `${prefixo}${i}`;
  const aberto = balao?.id === id;
  const abrir = (alvo: HTMLSpanElement) => {
    const caixa = alvo.getBoundingClientRect();
    aoTocar?.(id, caixa.left > window.innerWidth / 2 ? 'dir' : 'esq');
  };
  const tocar = (e: MouseEvent<HTMLSpanElement>) => abrir(e.currentTarget);
  const teclar = (e: KeyboardEvent<HTMLSpanElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    abrir(e.currentTarget);
  };
  return (
    <span className="tp-tarja" role="button" tabIndex={0} style={{ width: `${(letras * 0.62).toFixed(2)}em` }} onClick={tocar} onKeyDown={teclar}>
      <span className="sr-only">{TEXTOS.tabuleiro.tapada(letras)}</span>
      {aberto && <span className={`tp-balao tp-balao--${balao?.lado}`} aria-hidden="true">{TEXTOS.tabuleiro.letras(letras)}</span>}
    </span>
  );
}

function TrechoDoJogo({ partes, className, ...resto }: PropsTexto & { className: string }) {
  const paragrafos = paragrafosDe(partes, (palavra, i) => <PalavraDoJogo key={i} palavra={palavra} i={i} {...resto} />);
  return (
    <div className={className}>
      {paragrafos.map((p, k) => <p key={k}>{p}</p>)}
    </div>
  );
}

function TituloDoJogo({ partes, grande, ...resto }: Omit<PropsTexto, 'prefixo'> & { grande?: boolean }) {
  const palavras = paragrafosDe(partes, (palavra, i) => <PalavraDoJogo key={i} palavra={palavra} i={i} prefixo="t" {...resto} />).flat();
  return (
    <p className={`tp-titulo${grande ? ' tp-titulo--grande' : ''}`}>
      {!grande && <span className="tp-titulo-rotulo">{TEXTOS.tabuleiro.titulo}</span>}
      <span>{palavras}</span>
    </p>
  );
}

type PropsArea = {
  conteudo: ConteudoTarjaPreta;
  feitos: ReadonlySet<string>;
  ultimo: string | null;
  balao: Balao | null;
  aoTocar: (id: string, lado: 'esq' | 'dir') => void;
};

/** Título e texto: só desenham de novo quando os palpites ou o balão mudam, não a cada tecla do campo. */
const AreaDoTexto = memo(function AreaDoTexto({ conteudo, feitos, ultimo, balao, aoTocar }: PropsArea) {
  return (
    <>
      <TituloDoJogo partes={conteudo.titulo} feitos={feitos} ultimo={ultimo} balao={balao} aoTocar={aoTocar} />
      <TrechoDoJogo className="tp-texto" partes={conteudo.partes} prefixo="x" feitos={feitos} ultimo={ultimo} balao={balao} aoTocar={aoTocar} />
    </>
  );
});

/** Campo de palpite: o texto digitado fica aqui, então cada tecla não renderiza o tabuleiro. `aoEnviar` devolve a mensagem de erro ou ''. */
function CampoDePalpite({ aoEnviar }: { aoEnviar: (bruto: string) => string }) {
  const [valor, setValor] = useState('');
  const [erro, setErro] = useState('');
  const entrada = useRef<HTMLInputElement>(null);
  const pendente = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (pendente.current) clearTimeout(pendente.current); }, []);

  // A mensagem é limpa antes da nova, para o leitor de tela repetir o aviso mesmo quando o erro é o mesmo.
  const mostrar = (mensagem: string) => {
    if (pendente.current) clearTimeout(pendente.current);
    setErro('');
    if (mensagem) pendente.current = setTimeout(() => setErro(mensagem), 60);
  };

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const mensagem = aoEnviar(valor);
    mostrar(mensagem);
    if (mensagem === '') {
      setValor('');
      entrada.current?.focus();
    }
  };

  return (
    <form className="tp-campo" onSubmit={enviar} noValidate>
      <label htmlFor="tp-palpite">{TEXTOS.tabuleiro.campo}</label>
      <div className="tp-campo-linha">
        <input
          id="tp-palpite"
          ref={entrada}
          className="tp-entrada"
          type="text"
          value={valor}
          maxLength={60}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="send"
          aria-invalid={erro !== ''}
          aria-describedby="tp-erro"
          onChange={(e) => setValor(e.target.value)}
        />
        <button type="submit" className="button button-primary">{TEXTOS.tabuleiro.revelar}</button>
      </div>
      <p id="tp-erro" className="tp-erro" role="alert">{erro}</p>
    </form>
  );
}

/** Lista numerada das dicas abertas. Texto puro (nunca HTML). `ultima` recebe o foco quando o botão some. */
function ListaDeDicas({ dicas, ultima }: { dicas: readonly string[]; ultima?: RefObject<HTMLLIElement> }) {
  return (
    <ol className="tp-dicas-lista">
      {dicas.map((texto, k) => <li key={k} ref={k === dicas.length - 1 ? ultima : undefined} tabIndex={k === dicas.length - 1 && ultima ? -1 : undefined}>{texto}</li>)}
    </ol>
  );
}

function Tabuleiro({ conteudo, estado: estadoBruto, jogar, ensaio }: Ctx) {
  const estado = estadoBruto as EstadoTarjaPreta;
  const palpites = estado.palpites;
  const total = contagem(estado);
  const todasAsDicas = dicasDoConteudo(conteudo);
  const abertas = todasAsDicas.slice(0, estado.dicas);
  const motivo = todasAsDicas.length > 0 ? motivoSemDica(estado, conteudo) : null;
  const indice = indiceDoConteudo(conteudo);
  const resumo = resumoDaPartida(conteudo, palpites);
  const feitos = useMemo(() => new Set(palpites), [palpites]);
  const ultimo = palpites.length > 0 ? palpites[palpites.length - 1] : null;
  const ocorrenciasDoUltimo = ultimo ? ocorrencias(indice, ultimo) : 0;

  const [balao, setBalao] = useState<Balao | null>(null);
  const [soAchou, setSoAchou] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const cursor = useRef(0);
  const pergunta = useRef<HTMLParagraphElement>(null);
  const botaoDesistir = useRef<HTMLButtonElement>(null);
  const devolverFoco = useRef(false);
  const botaoDica = useRef<HTMLButtonElement>(null);
  const ultimaDica = useRef<HTMLLIElement>(null);
  const focarDica = useRef(false);
  const [erroDica, setErroDica] = useState(false);

  // Depois de abrir uma dica o foco fica no botão; se ele sumiu (5ª dica ou sem saldo), vai para a última dica.
  useEffect(() => {
    if (!focarDica.current) return;
    focarDica.current = false;
    (botaoDica.current ?? ultimaDica.current)?.focus();
  }, [estado.dicas]);

  // Ao abrir a confirmação o foco vai à pergunta; ao cancelar, volta ao botão que a abriu.
  useEffect(() => {
    if (confirmando) pergunta.current?.focus();
    else if (devolverFoco.current) {
      devolverFoco.current = false;
      botaoDesistir.current?.focus();
    }
  }, [confirmando]);

  // O erro da dica some quando o botão some (5ª dica ou sem saldo).
  useEffect(() => {
    if (motivo !== null) setErroDica(false);
  }, [motivo]);

  // A próxima ocorrência recomeça no primeiro destaque a cada palpite novo.
  useEffect(() => {
    cursor.current = 0;
  }, [ultimo]);

  // O balão some sozinho.
  useEffect(() => {
    if (!balao) return undefined;
    const id = setTimeout(() => setBalao(null), BALAO_MS);
    return () => clearTimeout(id);
  }, [balao]);

  const tocarTarja = useCallback((id: string, lado: 'esq' | 'dir') => setBalao((atual) => (atual?.id === id ? null : { id, lado })), []);

  const irParaProxima = () => {
    const alvos = area.current?.querySelectorAll('[data-ultimo="sim"]');
    if (!alvos || alvos.length === 0) return;
    const alvo = alvos[cursor.current % alvos.length];
    cursor.current += 1;
    const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    alvo.scrollIntoView({ block: 'center', behavior: reduzir ? 'auto' : 'smooth' });
  };

  /** Confere e joga o palpite digitado. Devolve a mensagem de erro, ou '' se foi aceito. */
  const palpitar = (digitado: string): string => {
    setErroDica(false);
    const bruto = digitado.trim();
    if (bruto === '') return TEXTOS.erros.vazio;
    const partes = dividir(bruto);
    if (partes.length !== 3 || partes[0] !== '' || partes[2] !== '') return TEXTOS.erros.umaPalavra;
    const forma = normalizar(partes[1]);
    if (tamanhoDaPalavra(forma) > MAX_LETRAS) return TEXTOS.erros.longa;
    if (!RE_NORMALIZADA.test(forma)) return TEXTOS.erros.alfabeto;
    const r = jogar(forma);
    if (r.ok) return '';
    return r.codigo === 'comum' ? TEXTOS.erros.comum : r.codigo === 'repetido' ? TEXTOS.erros.repetido : TEXTOS.erros.generico;
  };

  const desistir = () => {
    setConfirmando(false);
    jogar({ desistir: true });
  };

  const pedirDica = () => {
    const r = jogar({ dica: true });
    setErroDica(!r.ok);
    if (r.ok) focarDica.current = true;
  };

  const lista = [...palpites].reverse().map((p) => ({ palavra: p, n: ocorrencias(indice, p) })).filter((x) => !soAchou || x.n > 0);

  return (
    <div className="tp-tabuleiro">
      <p className="tp-situacao" role="status">
        <span>{TEXTOS.tabuleiro.palpites(total, estado.dicas)}</span>
        <span>{TEXTOS.tabuleiro.tituloPlacar(resumo.tituloReveladas, resumo.tituloTotal)}</span>
        <span>{TEXTOS.tabuleiro.textoPlacar(resumo.textoPorcento)}</span>
      </p>
      {total >= AVISO_A_PARTIR_DE && <p className="tp-restam">{TEXTOS.tabuleiro.restam(MAX_PALPITES - total)}</p>}
      {ultimo && (
        <p className="tp-ultimo">
          <span>{TEXTOS.tabuleiro.itemPalpiteFalado(ultimo, ocorrenciasDoUltimo)}</span>
          {ocorrenciasDoUltimo > 0 && (
            <button type="button" className="button ddo-botao-secundario" onClick={irParaProxima}>{TEXTOS.tabuleiro.proxima}</button>
          )}
        </p>
      )}

      {todasAsDicas.length > 0 && (
        <section className="tp-dicas" aria-labelledby="tp-dicas-titulo">
          <h2 id="tp-dicas-titulo" className="tp-dicas-titulo">{TEXTOS.tabuleiro.dicasTitulo(estado.dicas)}</h2>
          {abertas.length > 0 && <ListaDeDicas dicas={abertas} ultima={ultimaDica} />}
          {motivo === null ? (
            <button ref={botaoDica} type="button" className="button ddo-botao-secundario tp-dicas-botao" onClick={pedirDica}>
              <Lightbulb size={16} aria-hidden="true" /> {TEXTOS.tabuleiro.pedirDica}
            </button>
          ) : (
            <p className="tp-dicas-aviso">{motivo === 'dica_sem_saldo' ? TEXTOS.tabuleiro.dicaSemSaldo : TEXTOS.tabuleiro.dicasAcabaram}</p>
          )}
          {erroDica && <p className="tp-erro" role="alert">{TEXTOS.erros.dica}</p>}
        </section>
      )}

      <div ref={area} className="tp-area">
        <AreaDoTexto conteudo={conteudo} feitos={feitos} ultimo={ultimo} balao={balao} aoTocar={tocarTarja} />
      </div>
      <p className="tp-credito">{ensaio?.conteudo === 'exemplo' ? TEXTOS.credito.ensaio : TEXTOS.credito.durante}</p>

      <CampoDePalpite aoEnviar={palpitar} />

      <details className="tp-palpites">
        <summary>{TEXTOS.tabuleiro.listaTitulo(palpites.length)}</summary>
        <div className="tp-palpites-corpo">
          <label className="tp-filtro">
            <input type="checkbox" checked={soAchou} onChange={(e) => setSoAchou(e.target.checked)} />
            {TEXTOS.tabuleiro.soAchou}
          </label>
          {lista.length === 0 ? (
            <p>{palpites.length === 0 ? TEXTOS.tabuleiro.semPalpites : TEXTOS.tabuleiro.semResultado}</p>
          ) : (
            <ul className="tp-lista">
              {lista.map((x) => (
                <li key={x.palavra} className={x.n === 0 ? 'tp-lista--vazio' : undefined}>
                  <span aria-hidden="true">{TEXTOS.tabuleiro.itemPalpite(x.palavra, x.n)}</span>
                  <span className="sr-only">{TEXTOS.tabuleiro.itemPalpiteFalado(x.palavra, x.n)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>

      <div className="tp-desistir">
        {confirmando ? (
          <div className="tp-desistir-confirma" role="group" aria-label={TEXTOS.tabuleiro.desistir}>
            <p ref={pergunta} tabIndex={-1}>{TEXTOS.tabuleiro.desistirPergunta}</p>
            <div className="tp-acoes">
              <button type="button" className="button button-primary" onClick={desistir}>{TEXTOS.tabuleiro.desistirConfirma}</button>
              <button type="button" className="button ddo-botao-secundario" onClick={() => { devolverFoco.current = true; setConfirmando(false); }}>{TEXTOS.tabuleiro.desistirCancela}</button>
            </div>
          </div>
        ) : (
          <button ref={botaoDesistir} type="button" className="button ddo-botao-secundario" onClick={() => setConfirmando(true)}>{TEXTOS.tabuleiro.desistir}</button>
        )}
      </div>
    </div>
  );
}

function LinkExterno({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      {children}<span className="sr-only"> ({TEXTOS.fim.abreEmNovaAba})</span>
    </a>
  );
}

function Revelacao({ conteudo, estado: estadoBruto, fim, ensaio }: Ctx) {
  const estado = estadoBruto as EstadoTarjaPreta;
  const venceu = fim !== null && fim.valor !== undefined && fim.valor !== VALOR_NAO_REVELOU;
  const feitos = useMemo(() => new Set(estado.palpites), [estado.palpites]);
  // No ensaio com a fila de exemplo, o texto é inventado: sem link nem atribuição da Wikipédia.
  const inventado = ensaio?.conteudo === 'exemplo';
  const links = linksDoArtigo(conteudo);
  const abertas = dicasDoConteudo(conteudo).slice(0, estado.dicas);
  return (
    <div className="tp-fim">
      <h2>{venceu ? TEXTOS.fim.venceu(fim.valor as number, estado.dicas) : TEXTOS.fim.perdeu}</h2>
      {!venceu && <p>{contagem(estado) >= MAX_PALPITES ? TEXTOS.fim.perdeuLimite : TEXTOS.fim.perdeuDesistiu}</p>}
      <TituloDoJogo partes={conteudo.titulo} grande feitos={feitos} ultimo={null} tudoAberto />
      <div aria-live="off">
        <TrechoDoJogo className="tp-texto" partes={conteudo.partes} prefixo="x" feitos={feitos} ultimo={null} tudoAberto />
      </div>
      {estado.dicas > 0 && (
        <div className="tp-dicas-fim" aria-live="off">
          <p>{TEXTOS.fim.dicasUsadas(estado.dicas)}</p>
          {abertas.length > 0 && <ListaDeDicas dicas={abertas} />}
        </div>
      )}
      {!inventado && <LinkExterno className="tp-ler" href={links.revisao}>{TEXTOS.fim.ler}</LinkExterno>}
      <p className="tp-credito tp-credito--fim">
        {inventado ? TEXTOS.credito.ensaio : (
          <>
            {TEXTOS.credito.artigoDe} “{conteudo.pagina}”, {TEXTOS.credito.daWikipedia}{' '}
            <LinkExterno href={links.revisao}>{TEXTOS.credito.revisaoDe(conteudo.dataRevisao)}</LinkExterno>,{' '}
            {TEXTOS.credito.autores} <LinkExterno href={links.historico}>{TEXTOS.credito.historico}</LinkExterno>.{' '}
            {TEXTOS.credito.licenca} <LinkExterno href={links.licenca}>{TEXTOS.credito.licencaNome}</LinkExterno>.{' '}
            {TEXTOS.credito.mudancas}
          </>
        )}
      </p>
    </div>
  );
}

export default function Jogo() {
  return (
    <CascaDiaria<ConteudoTarjaPreta>
      slug="tarja-preta"
      titulo="Tarja Preta"
      regras={REGRAS}
      comoJogar={TEXTOS.comoJogar}
      ehVitoria={(fim) => fim.valor !== undefined && fim.valor !== VALOR_NAO_REVELOU}
      linhasCompartilhar={({ conteudo, jogadas, fim }) => linhasDoCompartilhar({ conteudo, jogadas, fim })}
      imagemCompartilhar={imagemDoResultado}
      textoDaAcao={textoDaAcao}
      rotuloDaFatia={rotuloDaFatia}
      fim={(ctx) => <Revelacao {...ctx} />}
    >
      {(ctx) => <Tabuleiro {...ctx} />}
    </CascaDiaria>
  );
}
