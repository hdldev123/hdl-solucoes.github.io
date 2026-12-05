/* eslint-disable react-refresh/only-export-components */
// Página de teste local da casca dos jogos diários: `npm run dev` e abrir /src/jogos/diario/demo/index.html?cenario=<nome>.
// Cada cenário prepara o aparelho (localStorage) e um cliente falso da API, sem servidor. Não é registrada no site.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../../index.css';
import '../../../estilos/global.css';
import '../../jogos.css';
import { ErroApiJogo, type ClienteDiario } from '../api.js';
import { chaveLocal } from '../contrato.js';
import { diaDeBrasilia, proximaVirada } from '../dia.js';
import { gravarPartida, partidaNova } from '../partida-local.js';
import { gravarJson } from '../../disco-de-ouro/progresso.js';
import JogoFalso from './JogoFalso';

const CENARIOS = [
  'carregando', 'erro', 'antes', 'antes-sem-data', 'encerrada', 'indisponivel', 'pausado',
  'ensaio', 'jogando', 'fim', 'verificacao', 'pendente', 'comunidade-erro',
] as const;
type Cenario = (typeof CENARIOS)[number];

const params = new URLSearchParams(window.location.search);
const cenario = (CENARIOS as readonly string[]).includes(params.get('cenario') ?? '') ? (params.get('cenario') as Cenario) : 'jogando';

const hoje = diaDeBrasilia(Date.now());
const proximoEm = new Date(proximaVirada(Date.now())).toISOString();
const conteudo = { alvo: 5 };
const ENSAIO = { conteudo: 'exemplo', filaReal: 'sem_chave', dias: null } as const;

// Sigla só de teste: o demo grava em hdl-jogos:demo:*, longe das chaves de jogo real.
const SIGLA = 'demo';

// Aparelho: parte de uma partida limpa e prepara só o que o cenário pede.
gravarJson(chaveLocal(SIGLA, 'partida'), null);
gravarJson(chaveLocal(SIGLA, 'como-jogar'), cenario === 'jogando' ? null : true);
if (['fim', 'verificacao', 'pendente', 'comunidade-erro'].includes(cenario)) {
  const envio = cenario === 'fim' || cenario === 'comunidade-erro'
    ? { situacao: 'enviado' as const, enviadoEm: Date.now(), registrado: true }
    : { situacao: 'pendente' as const };
  gravarPartida(SIGLA, { ...partidaNova(hoje, 1), jogadas: [{ n: 2 }, { n: 5 }], fim: { codigo: '2', valor: 2 }, envio }, window.localStorage);
}

const ativo = (ensaio: typeof ENSAIO | null) => ({ status: 'ativo' as const, jogo: 'panelinhas', dia: hoje, numero: 7, proximoEm, ensaio, conteudo });
const semDesafio = (motivo: 'antes_do_inicio' | 'fila_encerrada' | 'indisponivel' | 'pausado', comecaEm: string | null = null) => ({
  status: 'sem_desafio' as const, jogo: 'panelinhas', motivo, dia: hoje, proximoEm, comecaEm, ensaio: null,
});
const comunidade = {
  jogo: 'panelinhas', dia: hoje, atualizadoEm: new Date(Date.now() - 120_000).toISOString(),
  comunidade: { tipo: 'categorias' as const, total: 40, codigos: ['1', '2', '3', 'x'], pessoas: [4, 18, 12, 6] },
};

function clienteFalso(): ClienteDiario {
  const espera = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 400));
  return {
    desafio: () => {
      if (cenario === 'carregando') return new Promise(() => {});
      if (cenario === 'erro') return Promise.reject(new ErroApiJogo(503, 'indisponivel', 'x'));
      if (cenario === 'antes') return espera(semDesafio('antes_do_inicio', '2026-12-20'));
      if (cenario === 'antes-sem-data') return espera(semDesafio('antes_do_inicio'));
      if (cenario === 'encerrada') return espera(semDesafio('fila_encerrada'));
      if (cenario === 'indisponivel') return espera(semDesafio('indisponivel'));
      if (cenario === 'pausado') return espera(semDesafio('pausado'));
      return espera(ativo(cenario === 'ensaio' ? ENSAIO : null));
    },
    enviarResultado: (corpo: { turnstile?: string }) => {
      // "pendente": o servidor está fora do ar. "verificacao": o servidor pede o Turnstile (403) e aceita o reenvio com token.
      if (cenario === 'verificacao' && !corpo.turnstile) return Promise.reject(new ErroApiJogo(403, 'verificacao_necessaria', 'x'));
      if (cenario === 'pendente') return Promise.reject(new ErroApiJogo(0, 'rede', 'Sem conexão com o servidor.'));
      return espera({ registrado: true, codigo: '2', valor: 2, agora: new Date().toISOString() });
    },
    comunidade: () => (cenario === 'comunidade-erro' ? Promise.reject(new ErroApiJogo(503, 'indisponivel', 'x')) : espera(comunidade)),
  } as ClienteDiario;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div className="site-shell jogos-shell">
      <main id="conteudo" className="jogos-main">
        <nav aria-label="Cenários" style={{ marginBottom: 24, fontSize: 14, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {CENARIOS.map((c) => (
            <a key={c} href={`?cenario=${c}`} style={{ fontWeight: c === cenario ? 700 : 400 }}>{c}</a>
          ))}
        </nav>
        <JogoFalso cliente={clienteFalso()} sigla={SIGLA} />
      </main>
    </div>
  </StrictMode>,
);
