// Tela do Quanto Custava? sobre a casca dos jogos diários (docs/jogos/quanto-custava/PLANO.md, seção 8).
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Check, ExternalLink } from 'lucide-react';
import CascaDiaria, { type ContextoDoJogo, type PropsCasca } from '../diario/CascaDiaria';
import { LIMITE_CENTAVOS, MAX_CHUTES, REGRAS, dicaDoChute, faixaDosChutes } from './regras.js';
import { distanciaDoMaisPerto, formatarReais, lerReais } from './valor.js';
import { linhasDoCompartilhar } from './compartilhar.js';
import { imagemDoResultado } from './imagem.js';
import { TEXTOS, URL_TABELA_IPCA, mesPorExtenso } from './textos.js';
import './quanto-custava.css';

type Conteudo = {
  enunciado: string;
  preco: number;
  explicacao: string;
  fonte: string;
  url: string;
  corrigidoCentavos: number;
  refCorrecao: string;
};
type Estado = { chutes: number[] };
type Ctx = ContextoDoJogo<Conteudo>;

/** Só endereço `https://` vira link (QC-07). */
const ehHttps = (url: unknown): url is string => typeof url === 'string' && url.startsWith('https://');

const ICONES = { mais_caro: ArrowUp, mais_barato: ArrowDown, acertou: Check } as const;

function Faixa({ chutes, preco }: { chutes: number[]; preco: number }) {
  const { minimo, maximo } = faixaDosChutes(chutes, preco);
  const t = TEXTOS.tabuleiro.faixa;
  const texto = minimo !== null && maximo !== null ? t.entre(minimo, maximo) : minimo !== null ? t.acima(minimo) : maximo !== null ? t.abaixo(maximo) : null;
  return texto ? <p className="qc-faixa">{texto}</p> : null;
}

function Tabuleiro({ ctx }: { ctx: Ctx }) {
  const { conteudo, jogar, focar } = ctx;
  const chutes = (ctx.estado as Estado).chutes;
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const campo = useRef<HTMLInputElement>(null);

  // O foco volta ao campo depois de cada chute, mas só depois da primeira jogada desta visita.
  useEffect(() => {
    if (focar) campo.current?.focus();
  }, [chutes.length, focar]);

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const centavos = lerReais(texto);
    if (centavos === null) return setErro(TEXTOS.erros.ilegivel);
    if (centavos > LIMITE_CENTAVOS) return setErro(TEXTOS.erros.teto);
    const r = jogar({ centavos });
    if (!r.ok) return setErro(r.codigo === 'repetido' ? TEXTOS.erros.repetido : TEXTOS.erros.generico);
    setErro('');
    setTexto('');
    return undefined;
  };

  return (
    <div className="qc-tabuleiro">
      <h2 className="qc-enunciado">{conteudo.enunciado}</h2>
      <form className="qc-form" onSubmit={enviar} noValidate>
        <label htmlFor="qc-chute" className="qc-rotulo">{TEXTOS.tabuleiro.rotulo}<span className="sr-only"> (em reais)</span></label>
        <div className="qc-linha">
          <div className="qc-campo">
            <span className="qc-prefixo" aria-hidden="true">R$</span>
            <input
              id="qc-chute"
              ref={campo}
              type="text"
              inputMode="decimal"
              enterKeyHint="send"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              value={texto}
              onChange={(e) => { setTexto(e.target.value); if (erro) setErro(''); }}
              aria-invalid={erro ? true : undefined}
              aria-describedby={erro ? 'qc-erro' : undefined}
              placeholder="0,00"
            />
          </div>
          <button type="submit" className="button button-primary qc-botao">{TEXTOS.tabuleiro.botao}</button>
        </div>
        {erro && <p id="qc-erro" className="qc-erro" role="alert">{erro}</p>}
      </form>
      <Faixa chutes={chutes} preco={conteudo.preco} />
      {chutes.length > 0 && (
        <ol className="qc-chutes" aria-label={TEXTOS.tabuleiro.chutes}>
          {chutes.map((c) => {
            const dica = dicaDoChute(c, conteudo.preco);
            const Icone = ICONES[dica];
            return (
              <li key={c} className={`qc-chute qc-chute-${dica}`}>
                <Icone size={16} aria-hidden="true" />
                <span className="qc-chute-valor">{formatarReais(c)}</span>
                <span aria-hidden="true">·</span>
                <span>{TEXTOS.tabuleiro.dica[dica]}</span>
              </li>
            );
          })}
        </ol>
      )}
      <p className="qc-restantes">{TEXTOS.tabuleiro.restantes(MAX_CHUTES - chutes.length, MAX_CHUTES)}</p>
    </div>
  );
}

function Revelacao({ ctx }: { ctx: Ctx }) {
  const { conteudo, fim } = ctx;
  const chutes = (ctx.estado as Estado).chutes;
  const acertou = fim !== null && fim.codigo !== 'x';
  const distancia = distanciaDoMaisPerto(chutes, conteudo.preco);
  const mes = mesPorExtenso(conteudo.refCorrecao);
  const temCorrecao = mes !== null && Number.isSafeInteger(conteudo.corrigidoCentavos) && conteudo.corrigidoCentavos > 0;
  const t = TEXTOS.fim;
  return (
    <div className="qc-fim">
      <h2 className={acertou ? 'qc-resultado qc-resultado-bom' : 'qc-resultado'}>{acertou ? t.acertou(chutes.length) : t.errou}</h2>
      <p className="qc-enunciado-fim">{conteudo.enunciado}</p>
      <p className="qc-custava">{t.custava(conteudo.preco)}</p>
      {distancia && (
        <p>{distancia.exato ? t.exato : t.distancia(distancia.pct, distancia.sentido)}</p>
      )}
      {temCorrecao && (
        <p className="qc-corrigido">
          {t.corrigido(conteudo.corrigidoCentavos, mes)}{' '}
          <a href={URL_TABELA_IPCA} target="_blank" rel="noopener noreferrer">
            {t.tabelaIbge} <ExternalLink size={14} aria-hidden="true" /> <span className="sr-only">{t.abreEmNovaAba}</span>
          </a>
        </p>
      )}
      <p className="qc-explicacao">{conteudo.explicacao}</p>
      <p className="qc-fonte">
        {t.fonte}{' '}
        {ehHttps(conteudo.url) ? (
          <a href={conteudo.url} target="_blank" rel="noopener noreferrer">
            {conteudo.fonte} <ExternalLink size={14} aria-hidden="true" /> <span className="sr-only">{t.abreEmNovaAba}</span>
          </a>
        ) : conteudo.fonte}
      </p>
    </div>
  );
}

/** `cliente` e `siglaDeTeste` só servem à página de teste local; no site, a tela não recebe nada. */
export default function Jogo({ cliente, siglaDeTeste }: Pick<PropsCasca, 'cliente' | 'siglaDeTeste'> = {}) {
  return (
    <CascaDiaria<Conteudo>
      cliente={cliente}
      siglaDeTeste={siglaDeTeste}
      slug="quanto-custava"
      titulo="Quanto Custava?"
      regras={REGRAS}
      comoJogar={TEXTOS.comoJogar}
      ehVitoria={(fim) => fim.codigo !== 'x'}
      linhasCompartilhar={(ctx) => linhasDoCompartilhar({ chutes: (ctx.estado as Estado).chutes, preco: ctx.conteudo.preco, fim: ctx.fim })}
      imagemCompartilhar={(ctx, extras) => imagemDoResultado({ ...ctx, estado: ctx.estado as Estado }, extras)}
      textoDaAcao={(acao, ctx) => {
        const chutes = (ctx.estado as Estado).chutes;
        return TEXTOS.anuncio(acao, chutes[chutes.length - 1]);
      }}
      rotuloDaFatia={TEXTOS.fatia}
      creditos={<p className="ddo-dica">{TEXTOS.creditos}</p>}
      fim={(ctx) => <Revelacao ctx={ctx} />}
    >
      {(ctx) => <Tabuleiro ctx={ctx} />}
    </CascaDiaria>
  );
}
