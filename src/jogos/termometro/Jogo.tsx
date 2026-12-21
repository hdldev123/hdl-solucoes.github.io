// Termômetro (docs/jogos/termometro/PLANO.md, seção 9): descubra a palavra secreta pela posição de cada palpite.
// A lista de palavras (pública) vem de um pedaço JS próprio, carregado só aqui, por import() com texto literal.
// A casca comum cuida de carga, envio, comunidade, sequência e compartilhar; aqui ficam o tabuleiro e a revelação.
import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { Lightbulb, RotateCcw } from 'lucide-react';
import CascaDiaria, { type ContextoDoJogo } from '../diario/CascaDiaria';
import {
  JOGADA_DESISTIR, JOGADA_DICA, MAX_DICAS, MAX_PALPITES, REGRAS, VALOR_NAO_ACERTOU, indiceDoConteudo,
  type ConteudoTermometro, type EstadoTermometro, type IndiceTermometro,
} from './regras.js';
import { montarBusca, type Busca } from './busca.js';
import { larguraDaBarra, rotuloDaPosicao, temperaturaDa } from './temperatura.js';
import { linhasDoCompartilhar } from './compartilhar.js';
import { imagemDoResultado } from './imagem.js';
import { TEXTOS, URL_ARTIGO, URL_LICENCA_MODELO, URL_MODELO, URL_PORTILEXICON, milhar, rotuloDaFatia } from './textos.js';
import { VOCABULARIOS } from './vocabulario-info.gerado.js';
import './termometro.css';

type Ctx = ContextoDoJogo<ConteudoTermometro>;
type Vocabulario = { palavras: string[]; busca: Busca; licencas: string };
type Carga = { estado: 'carregando' } | { estado: 'erro' } | { estado: 'versao' } | { estado: 'pronto'; vocabulario: Vocabulario };

/** Palavras mostradas na lista antes de "Mostrar todos". */
const LISTA_CURTA = 50;

// Cada lista é baixada uma vez por visita: a mais nova começa a vir assim que o Jogo monta (em paralelo com o desafio) e a
// promessa é a mesma quando o tabuleiro pede; se o desafio pedir outra versão, só essa outra é baixada. Os `import()` têm
// texto literal: uma versão nova do vocabulário (v2) entra aqui com mais uma linha.
const carregadores: Record<number, () => Promise<{ default: string[]; LICENCAS: string }>> = {
  0: () => import('./vocabulario.exemplo.gerado.js'),
  1: () => import('./vocabulario.v1.gerado.js'),
};
const VERSAO_MAIS_NOVA = Math.max(...Object.keys(carregadores).map(Number));
const emCache = new Map<number, Vocabulario>();
const promessas = new Map<number, Promise<Vocabulario>>();
let ultimaVersao: number | null = null;
// Quem mostra os créditos fora do tabuleiro (a casca) é avisado quando a lista da partida (a que o desafio pediu) está pronta.
const ouvintes = new Set<() => void>();

function carregarVocabulario(vocab: number): Promise<Vocabulario> {
  const pronto = emCache.get(vocab);
  if (pronto) return Promise.resolve(pronto);
  let p = promessas.get(vocab);
  if (!p) {
    p = carregadores[vocab]().then(
      (m) => {
        const v = { palavras: m.default, busca: montarBusca(m.default), licencas: m.LICENCAS };
        emCache.set(vocab, v);
        return v;
      },
      (erro) => { promessas.delete(vocab); throw erro; },
    );
    promessas.set(vocab, p);
  }
  return p;
}

function useVocabulario(vocab: number) {
  const conhecido = Object.prototype.hasOwnProperty.call(VOCABULARIOS, vocab) && vocab in carregadores;
  const [carga, setCarga] = useState<Carga>(() => {
    const v = emCache.get(vocab);
    return v ? { estado: 'pronto', vocabulario: v } : { estado: conhecido ? 'carregando' : 'versao' };
  });
  const [tentativa, setTentativa] = useState(0);
  const pronta = carga.estado === 'pronto';
  useEffect(() => {
    if (!pronta) return;
    ultimaVersao = vocab;
    ouvintes.forEach((avisar) => avisar());
  }, [pronta, vocab]);
  useEffect(() => {
    if (!conhecido || emCache.has(vocab)) return undefined;
    let vivo = true;
    setCarga({ estado: 'carregando' });
    carregarVocabulario(vocab).then(
      (vocabulario) => { if (vivo) setCarga({ estado: 'pronto', vocabulario }); },
      () => { if (vivo) setCarga({ estado: 'erro' }); },
    );
    return () => { vivo = false; };
  }, [vocab, conhecido, tentativa]);
  return { carga, tentar: () => setTentativa((n) => n + 1) };
}

/** Mostra o estado da lista de palavras (carregando, falha, versão desconhecida) ou entrega vocabulário e índice. */
function ComVocabulario({ conteudo, filho }: { conteudo: ConteudoTermometro; filho: (v: Vocabulario, indice: IndiceTermometro) => ReactNode }) {
  const { carga, tentar } = useVocabulario(conteudo.vocab);
  if (carga.estado === 'carregando') return <p className="tm-aviso" role="status">{TEXTOS.carregandoPalavras}</p>;
  if (carga.estado === 'versao') return <p className="tm-aviso" role="alert">{TEXTOS.atualizePagina}</p>;
  if (carga.estado === 'erro') {
    return (
      <div className="tm-aviso" role="alert">
        <p>{TEXTOS.falhaPalavras}</p>
        <button type="button" className="button ddo-botao-secundario" onClick={tentar}>
          <RotateCcw size={16} aria-hidden="true" /> {TEXTOS.tentarDeNovo}
        </button>
      </div>
    );
  }
  const indice = indiceDoConteudo(conteudo);
  if (!indice) return <p className="tm-aviso" role="alert">{TEXTOS.atualizePagina}</p>;
  return <>{filho(carga.vocabulario, indice)}</>;
}

/** Aviso de cada jogada aceita (tela e leitor de tela). `ctx.estado` já é o de depois da jogada. */
function textoDaAcao(acao: string, ctx: Pick<Ctx, 'conteudo' | 'estado'>): string {
  if (acao === 'acertou') return TEXTOS.avisos.acertou;
  if (acao === 'desistiu') return TEXTOS.avisos.desistiu;
  if (acao === 'limite') return TEXTOS.avisos.limite;
  const indice = indiceDoConteudo(ctx.conteudo);
  const palavras = emCache.get(ctx.conteudo.vocab)?.palavras;
  const ids = (ctx.estado as EstadoTermometro).ids;
  const id = ids[ids.length - 1];
  if (!indice || !palavras || id === undefined) return '';
  const texto = acao === 'dica' ? TEXTOS.avisos.dica : TEXTOS.avisos.palpite;
  return texto(palavras[id], indice.posicao[id]);
}

function Barra({ posicao, total }: { posicao: number; total: number }) {
  return (
    <span className="tm-barra" aria-hidden="true">
      <span className={`tm-barra-cheia tm-t-${temperaturaDa(posicao)}`} style={{ width: `${larguraDaBarra(posicao, total)}%` }} />
    </span>
  );
}

function Linha({ palavra, posicao, total, dica, destaque }: { palavra: string; posicao: number; total: number; dica: boolean; destaque?: boolean }) {
  return (
    <li className={`tm-linha tm-t-${temperaturaDa(posicao)}${destaque ? ' tm-linha--destaque' : ''}`}>
      <span className="sr-only">{TEXTOS.tabuleiro.linhaFalada(palavra, posicao)}{dica ? `, ${TEXTOS.tabuleiro.deDica}` : ''}</span>
      <span className="tm-linha-palavra" aria-hidden="true">{palavra}{dica && <small> ({TEXTOS.tabuleiro.deDica})</small>}</span>
      <span className="tm-linha-posicao" aria-hidden="true">{milhar(posicao)}</span>
      <span className="tm-linha-rotulo" aria-hidden="true">{rotuloDaPosicao(posicao)}</span>
      <Barra posicao={posicao} total={total} />
    </li>
  );
}

function Creditos() {
  const [, atualizar] = useState(0);
  useEffect(() => {
    const avisar = () => atualizar((n) => n + 1);
    ouvintes.add(avisar);
    return () => { ouvintes.delete(avisar); };
  }, []);
  const licencas = ultimaVersao !== null ? emCache.get(ultimaVersao)?.licencas : undefined;
  const exemplo = ultimaVersao === 0;
  const externo = (href: string, texto: string) => (
    <a href={href} target="_blank" rel="noopener noreferrer">{texto}<span className="sr-only"> ({TEXTOS.creditos.abreEmNovaAba})</span></a>
  );
  return (
    <details className="tm-creditos">
      <summary>{TEXTOS.creditos.resumo}</summary>
      {exemplo ? <p>{TEXTOS.creditos.ensaio}</p> : (
        <>
          <p>{TEXTOS.creditos.modelo}</p>
          <p>{TEXTOS.creditos.lista}</p>
          <p>
            {externo(URL_MODELO, TEXTOS.creditos.linkModelo)} · {externo(URL_LICENCA_MODELO, 'CC BY 4.0')} · {externo(URL_ARTIGO, TEXTOS.creditos.linkArtigo)} · {externo(URL_PORTILEXICON, TEXTOS.creditos.linkLista)}
          </p>
          {licencas && <pre className="tm-licencas">{licencas}</pre>}
        </>
      )}
    </details>
  );
}

function Tabuleiro({ conteudo, estado: estadoBruto, jogar }: Ctx) {
  return (
    <ComVocabulario conteudo={conteudo} filho={(v, indice) => <Campo vocabulario={v} indice={indice} estado={estadoBruto as EstadoTermometro} jogar={jogar} />} />
  );
}

/** Campo de palpite: o texto digitado fica aqui, então cada tecla não redesenha o tabuleiro nem a lista. `aoEnviar` devolve true se a jogada foi aceita. */
function FormularioDePalpite({ entrada, erro, aviso, aoEnviar }: {
  entrada: RefObject<HTMLInputElement>; erro: string; aviso: string; aoEnviar: (texto: string) => boolean;
}) {
  const [valor, setValor] = useState('');
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (aoEnviar(valor)) setValor('');
  };
  return (
    <form className="tm-campo" onSubmit={enviar} noValidate>
      <label htmlFor="tm-palpite">{TEXTOS.tabuleiro.campo}</label>
      <div className="tm-campo-linha">
        <input
          id="tm-palpite"
          ref={entrada}
          className="tm-entrada"
          type="text"
          value={valor}
          maxLength={60}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="send"
          aria-invalid={erro !== ''}
          aria-describedby="tm-erro tm-aviso-contou"
          onChange={(e) => setValor(e.target.value)}
        />
        <button type="submit" className="button button-primary">{TEXTOS.tabuleiro.chutar}</button>
      </div>
      <p id="tm-erro" className="tm-erro" aria-live="polite">{erro}</p>
      <p id="tm-aviso-contou" className="tm-contou" role="status">{aviso}</p>
    </form>
  );
}

function Campo({ vocabulario, indice, estado, jogar }: {
  vocabulario: Vocabulario; indice: IndiceTermometro; estado: EstadoTermometro; jogar: Ctx['jogar'];
}) {
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [todos, setTodos] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const pendente = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (pendente.current) clearTimeout(pendente.current); }, []);

  // A mensagem é limpa antes da nova, para o leitor de tela repetir o aviso mesmo quando o erro é o mesmo (como na Tarja Preta).
  const mostrarErro = (mensagem: string) => {
    if (pendente.current) clearTimeout(pendente.current);
    setErro('');
    if (mensagem) pendente.current = setTimeout(() => setErro(mensagem), 60);
  };
  const pergunta = useRef<HTMLParagraphElement>(null);
  const botaoDesistir = useRef<HTMLButtonElement>(null);
  const devolverFoco = useRef(false);

  useEffect(() => {
    if (confirmando) pergunta.current?.focus();
    else if (devolverFoco.current) {
      devolverFoco.current = false;
      botaoDesistir.current?.focus();
    }
  }, [confirmando]);

  const { ids, dicas, daDica } = estado;
  const ordenados = [...ids].sort((a, b) => indice.posicao[a] - indice.posicao[b]);
  const visiveis = todos ? ordenados : ordenados.slice(0, LISTA_CURTA);
  const ultimo = ids.length > 0 ? ids[ids.length - 1] : null;
  const dicaSet = new Set(daDica);

  const depoisDaJogada = () => {
    entrada.current?.focus();
  };

  const palpitar = (texto: string): boolean => {
    setAviso('');
    if (texto.trim() === '') { mostrarErro(TEXTOS.erros.vazio); return false; }
    const achado = vocabulario.busca.achar(texto);
    if (!achado) { mostrarErro(TEXTOS.erros.desconhecida); return false; }
    const r = jogar(achado.id);
    if (!r.ok) {
      mostrarErro(r.codigo === 'repetido' ? TEXTOS.erros.repetido(indice.posicao[achado.id]) : TEXTOS.erros.generico);
      return false;
    }
    mostrarErro('');
    if (achado.contouComo) setAviso(TEXTOS.avisos.contouComo(achado.palavra));
    depoisDaJogada();
    return true;
  };

  const pedirDica = () => {
    setAviso('');
    const r = jogar(JOGADA_DICA);
    if (!r.ok) return mostrarErro(TEXTOS.erros.semDica);
    mostrarErro('');
    depoisDaJogada();
  };

  const desistir = () => {
    setConfirmando(false);
    jogar(JOGADA_DESISTIR);
  };

  return (
    <div className="tm-tabuleiro">
      <p className="tm-contadores">
        <span>{TEXTOS.tabuleiro.palpites(ids.length)}</span>
        <span>{TEXTOS.tabuleiro.dicas(dicas)}</span>
        {ids.length >= MAX_PALPITES - 20 && <span className="tm-restam">{TEXTOS.tabuleiro.restam(MAX_PALPITES - ids.length)}</span>}
      </p>

      <FormularioDePalpite entrada={entrada} erro={erro} aviso={aviso} aoEnviar={palpitar} />

      {ultimo !== null && (
        <div className="tm-ultimo">
          <h2 className="tm-subtitulo">{TEXTOS.tabuleiro.ultimo}</h2>
          <ol className="tm-lista tm-lista--unica">
            <Linha palavra={vocabulario.palavras[ultimo]} posicao={indice.posicao[ultimo]} total={indice.total} dica={dicaSet.has(ultimo)} destaque />
          </ol>
        </div>
      )}

      <div className="tm-acoes">
        <button type="button" className="button ddo-botao-secundario" onClick={pedirDica} disabled={dicas >= MAX_DICAS}>
          <Lightbulb size={16} aria-hidden="true" /> {TEXTOS.tabuleiro.dica}
        </button>
        {confirmando ? null : (
          <button ref={botaoDesistir} type="button" className="button ddo-botao-secundario" onClick={() => setConfirmando(true)}>{TEXTOS.tabuleiro.desistir}</button>
        )}
      </div>
      {confirmando && (
        <div className="tm-desistir" role="group" aria-label={TEXTOS.tabuleiro.desistir}>
          <p ref={pergunta} tabIndex={-1}>{TEXTOS.tabuleiro.desistirPergunta}</p>
          <div className="tm-acoes">
            <button type="button" className="button button-primary" onClick={desistir}>{TEXTOS.tabuleiro.desistirConfirma}</button>
            <button type="button" className="button ddo-botao-secundario" onClick={() => { devolverFoco.current = true; setConfirmando(false); }}>{TEXTOS.tabuleiro.desistirCancela}</button>
          </div>
        </div>
      )}

      <section aria-labelledby="tm-lista-titulo">
        <h2 id="tm-lista-titulo" className="tm-subtitulo">{TEXTOS.tabuleiro.listaTitulo}</h2>
        {ids.length === 0 ? <p>{TEXTOS.tabuleiro.semPalpites}</p> : (
          <ol className="tm-lista">
            {visiveis.map((id) => (
              <Linha key={id} palavra={vocabulario.palavras[id]} posicao={indice.posicao[id]} total={indice.total} dica={dicaSet.has(id)} />
            ))}
          </ol>
        )}
        {ordenados.length > LISTA_CURTA && (
          <button type="button" className="button ddo-botao-secundario" onClick={() => setTodos((t) => !t)}>
            {todos ? TEXTOS.tabuleiro.mostrarMenos : TEXTOS.tabuleiro.mostrarTodos(ordenados.length)}
          </button>
        )}
      </section>
      <Creditos />
    </div>
  );
}

function Revelacao({ conteudo, estado: estadoBruto, fim }: Ctx) {
  const estado = estadoBruto as EstadoTermometro;
  const venceu = fim !== null && fim.valor !== undefined && fim.valor !== VALOR_NAO_ACERTOU;
  return (
    <ComVocabulario
      conteudo={conteudo}
      filho={(v, indice) => {
        const proximas = Array.from(indice.ordem.subarray(1, 101), (id, k) => ({ id, posicao: k + 2 }));
        const melhores = [...estado.ids].filter((id) => id !== indice.secreta).sort((a, b) => indice.posicao[a] - indice.posicao[b]).slice(0, 5);
        const dicaSet = new Set(estado.daDica);
        return (
          <div className="tm-fim">
            <h2>{venceu ? TEXTOS.fim.venceu(estado.ids.length, estado.dicas) : TEXTOS.fim.perdeu}</h2>
            {!venceu && <p>{estado.ids.length >= MAX_PALPITES ? TEXTOS.fim.perdeuLimite : TEXTOS.fim.perdeuDesistiu}</p>}
            <p className="tm-palavra-do-dia">{TEXTOS.fim.palavraEra} <strong>{v.palavras[indice.secreta]}</strong></p>
            <h3 className="tm-subtitulo">{TEXTOS.fim.maisProximas10}</h3>
            <ol className="tm-lista" start={2}>
              {proximas.slice(0, 10).map((p) => <Linha key={p.id} palavra={v.palavras[p.id]} posicao={p.posicao} total={indice.total} dica={false} />)}
            </ol>
            <details className="tm-mais">
              <summary>{TEXTOS.fim.maisProximas100}</summary>
              <ol className="tm-lista" start={2}>
                {proximas.map((p) => <Linha key={p.id} palavra={v.palavras[p.id]} posicao={p.posicao} total={indice.total} dica={false} />)}
              </ol>
            </details>
            <h3 className="tm-subtitulo">{TEXTOS.fim.seusMelhores}</h3>
            {melhores.length === 0 ? <p>{TEXTOS.fim.nenhumPalpite}</p> : (
              <ol className="tm-lista">
                {melhores.map((id) => <Linha key={id} palavra={v.palavras[id]} posicao={indice.posicao[id]} total={indice.total} dica={dicaSet.has(id)} />)}
              </ol>
            )}
          </div>
        );
      }}
    />
  );
}

export default function Jogo() {
  // Começa a baixar a lista mais nova já ao montar, sem esperar a resposta do desafio. Falha aqui é silenciosa:
  // o tabuleiro pede de novo (e mostra o erro com o botão "tentar de novo") se a lista ainda não estiver pronta.
  useEffect(() => { carregarVocabulario(VERSAO_MAIS_NOVA).catch(() => undefined); }, []);
  return (
    <CascaDiaria<ConteudoTermometro>
      slug="termometro"
      titulo="Termômetro"
      regras={REGRAS}
      comoJogar={TEXTOS.comoJogar}
      ehVitoria={(fim) => fim.valor !== undefined && fim.valor !== VALOR_NAO_ACERTOU}
      linhasCompartilhar={({ conteudo, estado, fim }) => {
        const indice = indiceDoConteudo(conteudo);
        const e = estado as EstadoTermometro;
        return indice
          ? linhasDoCompartilhar({ ids: e.ids, dicas: e.dicas, venceu: fim?.valor !== VALOR_NAO_ACERTOU, posicaoDe: (id) => indice.posicao[id] })
          : [];
      }}
      imagemCompartilhar={({ numero, conteudo, estado, fim }, extras) => {
        // Sem o índice do vocabulário não há temperatura para contar: fica só o texto.
        const indice = indiceDoConteudo(conteudo);
        const e = estado as EstadoTermometro;
        return indice ? imagemDoResultado({ numero, fim, ids: e.ids, dicas: e.dicas, posicaoDe: (id) => indice.posicao[id] }, extras) : null;
      }}
      textoDaAcao={textoDaAcao}
      rotuloDaFatia={rotuloDaFatia}
      creditos={<Creditos />}
      fim={(ctx) => <Revelacao {...ctx} />}
    >
      {(ctx) => <Tabuleiro {...ctx} />}
    </CascaDiaria>
  );
}
