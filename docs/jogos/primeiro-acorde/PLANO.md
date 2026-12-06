# Plano — Primeiro Acorde

Planejamento de 2026-12-04 · branch `feature/primeiro-acorde` · produto `site-hdl` · versão **1.15.0 (minor)** · plano da área de jogos em [../PLANO.md](../PLANO.md) (decisões D1–D32 do Disco de Ouro continuam valendo)

## Estado da construção

| Fase | Situação |
|---|---|
| Plano e contratos (este documento) | Feito em 2026-12-04 |
| T0 — contratos e base | Feito |
| A (servidor), B (script da fila), C1–C3 (cliente), D1 (docs) | Feitos |
| D2 — telas como construídas | Feito: [telas.md](telas.md) |
| E1 — testes integrados | Feito |
| Revisões (E3) e correções que vieram delas | Feitas |
| E2 — roteiro manual | Parcial: Playwright em 360, 390 e 1280 px, sem rolagem horizontal. Falta o iPhone real |
| Fila real de 30 dias | Curada, aprovada pelo dev e gerada cifrada em `api/_lib/jogos/primeiro-acorde/fila.gerada.js`, com estreia em 2026-12-04 |
| DEV2 — chave na Vercel (Production e Preview) | Pendente |
| DEV3 — teste do Deezer pela Vercel | Pendente |
| E2 no iPhone real, DEV5 (release) | Pendentes |

## 1. Entendimento

Minigame novo em `/jogos/primeiro-acorde/`: uma música por dia, a mesma para todo mundo, que vira à meia-noite de Brasília. A pessoa ouve trechos de 1, 2, 4 e 8 segundos da prévia do Deezer e escolhe entre 4 opções (título e artista). Errar descarta a opção e aumenta o trecho; pular aumenta o trecho. O servidor guarda a partida e confere a resposta, sem entregar nada que identifique a música antes do fim. No fim aparecem a revelação, o gráfico da comunidade, a sequência guardada no aparelho e um texto para compartilhar sem spoiler. A fila de 30 dias nasce de um CSV editado por gente e fica só no servidor.

**Achado que muda o plano:** o repositório `hdldev123/hdl-solucoes.github.io` é **público** (conferido com `gh repo view` em 2026-12-04). Um arquivo da fila em texto puro, commitado em qualquer branch, publica as respostas dos 30 dias. Por isso a fila vai **cifrada** para o repositório (PA-D9) e o CSV fica fora do git. O dev confirmou a fila cifrada em 2026-12-04 ([dúvida 1](#10-dúvidas)).

## 2. Decisões

| # | Decisão | Origem | Por quê |
|---|---|---|---|
| PA-D1 | O jogo entra na função única `api/jogos/[rota].js` com `?jogo=primeiro-acorde` e duas rotas: `GET desafio` e `POST palpite`. Nenhuma função nova | Sessão principal; D15 e D18 | O plano Hobby limita a 12 funções e o site tem 11 |
| PA-D2 | O dia é a data em UTC−3 fixo (`FUSO_BRASILIA_MIN = -180`): vira às 03:00 UTC. Só o servidor decide o dia; o cliente recebe `dia`, `agora` e `proximoEm` | Dev | Pedido do dev (sem horário de verão). Um relógio só evita que o relógio errado do aparelho mude o desafio. Se o horário de verão voltar, muda uma constante |
| PA-D3 | Mecânica: etapas de 1, 2, 4 e 8 s. Em cada etapa, uma ação: palpite ou pular. Acertou: fim, resultado = segundos da etapa. Errou: a opção sai e vai para a próxima etapa. Sobrou 1 opção, ou errou ou pulou na etapa de 8 s: fim, resultado `x`. Resultados possíveis: `1`, `2`, `4`, `8`, `x` | Sessão principal | Mecânica fechada com o dev. Não se ganha por eliminação |
| PA-D4 | A transição de estado é uma função pura em JS (`aplicarAcao`). O Redis grava por compare-and-set num script Lua (`SCRIPT_JOGADA`). O cliente manda `dia` e `etapa`; se não batem com o servidor, a resposta é 409 com o estado atual | Este plano | A lógica fica testável sem Lua; a gravação continua atômica, como no Disco de Ouro. O `etapa` impede que um duplo clique em "Pular" pule duas etapas. O `dia` impede que uma jogada enviada logo depois da meia-noite caia no desafio novo |
| PA-D5 | Prévia: o servidor lê só o campo `preview` de `api.deezer.com/track/{id}` e entrega a URL assinada ao navegador. Cache em memória e no Redis por `min(10 min, validade do token − 5 min)`. O `<audio>` toca direto do `dzcdn.net` | Ideia da sessão principal, validada aqui | Conferido em 2026-12-04: o token (`hdnea=exp=`) vale 15 min e não leva IP (`data=user_id=0,application_id=42`); o MP3 da prévia tem etiqueta ID3 vazia, então o arquivo não traz título nem artista. Alternativas na seção 4.5 |
| PA-D6 | Sem vazamento: antes do fim, a API só entrega as 4 opções (`id` de `1` a `4`, título e artista), a URL da prévia e o segundo de início. Nada de `deezerId`, capa, ano, link do Deezer nem marca da opção certa. A ordem das opções no servidor sai de um HMAC com a chave secreta, por dia; no aparelho, a ordem é embaralhada de novo com uma semente local | Pedido + este plano | Ordem derivada só de dados públicos deixaria calcular qual opção é a certa. A ordem local impede o spoiler "é a terceira" entre amigos |
| PA-D7 | Sessão: o mesmo cookie `hdl_jogos` e o mesmo `api/_lib/jogos/sessao.js`. Cookie com assinatura válida vale como sessão verificada, porque o servidor só emite o cookie depois do Turnstile. Sem cookie, a **primeira jogada** (palpite ou pular) exige Turnstile e cria a sessão. O Primeiro Acorde não lê nem grava chaves do Disco de Ouro | Pedido + este plano | Reaproveita a sessão sem acoplar os jogos. Efeito aceito: quem começa pelo Primeiro Acorde vê o Turnstile uma vez no Disco de Ouro, cuja regra não muda |
| PA-D8 | Limites: `GET desafio` usa a ação `jogos-leitura`. `POST palpite` usa a ação nova `jogos-palpite`: por sessão 30 a cada 10 min e 100 por dia; sem sessão (por IP) 120 a cada 10 min e 1.500 por dia; teto por IP 2.400 a cada 10 min e 30.000 por dia | Este plano, a partir de D32 | Uma partida tem no máximo 4 jogadas por dia. Sem sessão só chega a primeira jogada de cada pessoa, então valem os números do voto sem sessão e do teto do Disco de Ouro, calibrados na simulação de carga (CGNAT) |
| PA-D9 | A fila nasce em `scripts/jogos/primeiro-acorde/dados/fila.csv` (fora do git). O script gera `api/_lib/jogos/primeiro-acorde/fila.gerada.js`, um módulo JS com a fila **cifrada** (AES-256-GCM, `node:crypto`, chave `PRIMEIRO_ACORDE_CHAVE` na Vercel). O relatório da curadoria também fica fora do git | Este plano; **confirmada pelo dev em 2026-12-04** (dúvida 1, opção a) | O repositório é público. Módulo JS em vez de JSON + `includeFiles`: o `import` estático é rastreado pelo empacotador da Vercel sem configuração e não há leitura de arquivo em tempo de execução. Sem dependência nem serviço novo |
| PA-D10 | `inicio` (AAAA-MM-DD) fica em texto aberto no módulo gerado, fora da cifra: o dev muda à mão ou com `--inicio=`. Antes do início, sem data ou depois do último dia, `GET desafio` responde 200 com `status: "sem_desafio"` | Pedido | A data não é segredo, e o dev ajusta antes de publicar sem precisar da chave |
| PA-D11 | Áudio no navegador com um único `<audio>`. O corte usa o relógio da mídia (`currentTime`), conferido a cada quadro (`requestAnimationFrame`), no `timeupdate` e num temporizador de segurança. Web Audio API não entra | Este plano | No iPhone, a Web Audio API fica muda com a chave de silêncio ligada; o `<audio>` toca. Medir pelo relógio da mídia garante 1 s de som mesmo se a rede engasgar. Erro do corte ≤ 30 ms. Mesmo mecanismo do Disco de Ouro, sem depender de CORS |
| PA-D12 | Cada música tem `inicio` (segundo da prévia em que o trecho começa; 0 a 22, até 1 casa decimal; padrão 0) e `anotacao` (onde está o refrão ou o gancho). O script imprime a URL da prévia com `#t=inicio,inicio+8` para a pessoa ouvir e ajustar | Pedido ("prévia + anotação + ajuste") | O trecho de 8 s cabe nos 30 s da prévia. Nada de áudio é baixado nem guardado por nós |
| PA-D13 | Fim: revelação, gráfico da comunidade (contagem por resultado, sem o código da sessão), sequência no aparelho e texto para compartilhar. Imagem de compartilhamento fica fora desta versão | Pedido; imagem decidida aqui | Sem a capa, a imagem não diz nada; com a capa, é spoiler |
| PA-D14 | O texto compartilhado não tem link nem marca da HDL | Este plano, por coerência com D23 | D23 tirou marca e endereço do compartilhamento por causa dos termos do Deezer (III.1 e III.6). O dev pode pedir o link; muda uma linha de texto |
| PA-D15 | A partida fica no Redis por 2 dias, renovados a cada jogada. As contagens do dia não expiram (são agregadas, sem código de sessão). O cache da prévia dura no máximo 10 min | Este plano | Basta para o desafio do dia e para o aviso de privacidade dizer um prazo curto |
| PA-D16 | O servidor é a fonte do "um resultado por sessão por dia". O histórico do aparelho serve só à sequência: grava o primeiro resultado de cada dia e ignora os seguintes | Este plano | Sem conflito entre aparelho e servidor; limpar cookies permite jogar de novo, como em qualquer jogo anônimo (risco R4) |
| PA-D17 | Cliente em `src/jogos/primeiro-acorde/`, reaproveitando do Disco de Ouro: `turnstile.ts`, `telas/Verificacao.tsx` (ganha props opcionais de texto), `LogoDeezer`, `Carregando`, `ErroComTentativa` e `Aviso` de `ui.tsx`, `useFocoAoMudar` de `hooks.ts`, `embaralhar.js`, `lerJson`/`gravarJson` de `progresso.js` e as classes de `jogos.css`. CSS próprio em `primeiro-acorde.css`, com prefixo `pa-` | Este plano | Visual coerente e menos código; um arquivo de CSS por frente evita conflito |
| PA-D18 | Fila de exemplo (3 dias, em texto aberto, músicas públicas) em `fila.exemplo.js`. Vale na máquina do dev sem chave e, fora de produção, enquanto `fila.gerada.js` estiver vazio. Em produção, nunca | Este plano | Permite jogar em `vercel dev` e testar a prévia da Vercel antes da fila real; em produção, sem fila vira "sem desafio" |
| PA-D19 | Duas validações: a do CSV (regras de curadoria, só no script) e a da fila gerada (estrutura, no script e no servidor) | Este plano | O servidor recusa um arquivo corrompido em vez de quebrar ou vazar |
| PA-D20 | Curadoria: respostas de 2010 até o ano corrente; metade brasileiras, metade internacionais (diferença de no máximo 1); distratores do mesmo idioma, do mesmo grupo de estilo e a até 3 anos da resposta; sem resposta repetida; letra explícita só na versão limpa; faixa disponível no Brasil e nos EUA | Pedido + este plano (EUA) | A função roda em `iad1` (EUA), conferido pelo cabeçalho `x-vercel-id` de produção; a API do Deezer responde conforme o país de quem pede |
| PA-D21 | Mudar um dia que já foi ao ar ou mudar o `inicio` depois do lançamento é bloqueado pelo script, salvo com `--forcar` | Este plano | Partidas em andamento e o gráfico do dia guardam ids de opção por posição |
| PA-D22 | Versão minor: 1.15.0 (a `staging` está em 1.14.0) | Sessão principal | Funcionalidade nova, sem quebra de contrato |
| PA-D23 | Ajustes da sessão principal (2026-12-04): o script **não tem `--aberto`** (só grava fila cifrada; o servidor ainda lê o formato aberto, só para a fila de exemplo); `--gerar-chave` grava `PRIMEIRO_ACORDE_CHAVE` no `.env.local` sem mostrar o valor e recusa se a variável já existe (sem `--forcar`; para gerar outra, apague a linha); `--forcar` serve só para mudar dia já publicado ou `inicio` já passado; `ESTILOS` inclui `axe` e `gospel`; a chave vai para a Vercel em **Production e Preview** (Preview para testar na `staging`, pode sair depois; Development não precisa, o local usa `.env.local`); a fila real de 30 dias foi gerada cifrada com estreia em 2026-12-04; `--verificar` sai com código 1 também quando a fila acaba em 7 dias ou menos; o risco R4 foi ampliado e aceito pelo dev | Sessão principal e dev | Fila cifrada confirmada pelo dev (dúvida 1, opção a), então a opção de texto puro saiu do script. A chave de Development só serviria a quem roda `vercel dev` com variáveis da nuvem; o `.env.local` já cobre |
| PA-D24 | Revê PA-D13 e PA-D14: "Compartilhar resultado" abre a imagem 9:16 (resultado em destaque, as 4 etapas como trilha com largura proporcional a 1, 2, 4 e 8 s, comunidade e sequência) **sem título, artista, ano nem capa** (spoiler); o texto ganha o link do jogo. "Copiar" segue copiando o texto | Dev, 2026-12-05 (ver D33 do Disco de Ouro) | A imagem não precisa da capa para dizer algo: o tempo de acerto é o assunto |
| PA-D25 | Base dos jogos diários (2026-12-04): o PA **não muda de comportamento**, mas passa a reexportar peças-folha do motor novo. `contrato.js` reexporta as funções do dia de `src/jogos/diario/dia.js`; `cifra.js` vira invólucro da cifra comum, com o AAD do PA como padrão; `validar-fila.js` reexporta `validarModuloFila`; `compartilhar.js` reexporta `compartilharTexto`. Rotas, partida, `SCRIPT_JOGADA`, fila, chaves do Redis, limites e telas ficam como estão, e nenhum teste do PA muda | Dev ("o PA não muda") e [plano da base](../diario/PLANO.md#2-decisões), D-02 | O PA estreou em 2026-12-04; reexportar não muda nada do que ele faz. Registrado também em [ADR-003](../adr-003-motor-desafio-diario.md) |

## 3. Arquitetura e impacto

```mermaid
flowchart LR
  subgraph NAV["Navegador"]
    HUB["/jogos/ · hub"] --> PA["/jogos/primeiro-acorde/<br/>telas React, chunk sob demanda"]
    PA --> TOC["Tocador de trechos<br/>um &lt;audio&gt;"]
    PA --> LS[("localStorage<br/>histórico, semente, volume")]
  end
  subgraph VER["Vercel · função única api/jogos/[rota].js"]
    ROT["rotas.js<br/>?jogo=primeiro-acorde"] --> PAR["primeiro-acorde/rotas.js<br/>desafio · palpite"]
    PAR --> FIL["fila.js<br/>decifra fila.gerada.js"]
    PAR --> PRE["previa.js<br/>cache da URL"]
    PAR --> PTD["partida.js<br/>aplicarAcao (pura)"]
  end
  PA -->|"GET desafio / POST palpite"| ROT
  PAR --> REDIS[("Upstash Redis<br/>jogos:pa:*")]
  PAR -->|"siteverify na 1ª jogada sem sessão"| TS["Cloudflare Turnstile"]
  PRE -->|"GET /track/{id} (só lê preview)"| DZAPI["API do Deezer"]
  TOC -->|"MP3 da prévia (URL assinada)"| DZC["CDN do Deezer"]
  PA -->|"capa, só no fim"| DZC
  subgraph PIPE["Máquina do dev"]
    CSV["dados/fila.csv<br/>(fora do git)"] --> SCR["scripts/jogos/primeiro-acorde/fila.mjs"]
    SCR -->|"track, album, search"| DZAPI
    SCR --> REL["dados/relatorio.md<br/>(fora do git)"]
    SCR --> GER["fila.gerada.js<br/>(cifrada, vai para o git)"]
  end
  GER -.->|"PR + deploy"| FIL
```

| Área | O que muda |
|---|---|
| Dados | Chaves novas no Redis: `{prefixo}:pa:p:{dia}:{sid}` (partida, 2 dias), `{prefixo}:pa:c:{dia}` (contagem, sem validade), `{prefixo}:pa:previa:{deezerId}` (URL, ≤ 10 min) e limites `jogos-palpite`. localStorage novo `hdl-jogos:pa:*` |
| Contratos | API nova (2 rotas) na função única. `api/_lib/jogos/rotas.js` passa a carregar o catálogo do Disco de Ouro só para o Disco de Ouro. Formatos novos: CSV da fila e módulo `fila.gerada.js`. Nenhum contrato do Disco de Ouro muda; `Verificacao.tsx` ganha props opcionais |
| Segurança e LGPD | Fila cifrada; variável nova `PRIMEIRO_ACORDE_CHAVE`; chamada nova do servidor ao Deezer, sem dado de quem joga; partida ligada ao código da sessão por 2 dias; aviso de privacidade próprio do jogo |
| Outros produtos | Disco de Ouro: mesma função, mesmo cookie, mesma tabela de limites e mesmo widget do Turnstile. CMS e Caderno: mesma instância do Upstash, então o custo soma (R7). O item "Jogos" do menu já existe |
| Publicação | Continua com 11 funções; `vercel.json` não muda; variável nova na Vercel (Production e Preview) |

## 4. Contratos

### 4.1 `src/jogos/primeiro-acorde/contrato.js` (conteúdo exato; T0 cria)

Todas as frentes importam daqui. Só o arquiteto muda este arquivo; mudança vai para a tabela de decisões.

```js
// @ts-check
// Contrato do Primeiro Acorde (docs/jogos/primeiro-acorde/PLANO.md, seção 4).
// Usado pelas telas (src/jogos/primeiro-acorde/), pela API (api/_lib/jogos/primeiro-acorde/) e pelo script da fila
// (scripts/jogos/primeiro-acorde/). Este arquivo vai para o navegador: nunca importe aqui a fila nem nada de api/.
// Mudança aqui é mudança de contrato: só o arquiteto altera, e registra no PLANO.

export const JOGO = 'primeiro-acorde';

// ---- Mecânica (PA-D3) ----
/** Duração do trecho em cada etapa, em segundos (etapas 0 a 3). */
export const ETAPAS = Object.freeze([1, 2, 4, 8]);
export const ULTIMA_ETAPA = ETAPAS.length - 1;
export const OPCOES_POR_DIA = 4;
/** Ids das opções na API, na ordem em que o servidor as entrega. */
export const IDS_OPCOES = Object.freeze(['1', '2', '3', '4']);
/** Resultado da partida: segundos do trecho em que a pessoa acertou, ou 'x' (não acertou). */
export const RESULTADOS = Object.freeze(['1', '2', '4', '8', 'x']);
/** Marca de cada etapa jogada: acertou, errou ou pulou. */
export const MARCAS = Object.freeze({ acertou: 'a', errou: 'e', pulou: 'p' });
export const ACOES = Object.freeze(['palpite', 'pular']);

// ---- Áudio (PA-D5, PA-D11, PA-D12) ----
export const DURACAO_PREVIA = 30;
/** Último segundo em que o trecho pode começar: o trecho de 8 s precisa caber na prévia. */
export const INICIO_MAXIMO = DURACAO_PREVIA - ETAPAS[ULTIMA_ETAPA];
/** Link de prévia aceito (servidor de áudio do Deezer). */
export const RE_LINK_PREVIA = /^https:\/\/[a-z0-9-]+\.dzcdn\.net\/[^\s"'<>]+$/;

// ---- Fila (PA-D9, PA-D20) ----
export const VERSAO_FILA = 1;
export const DIAS_FILA_LANCAMENTO = 30;
export const ANO_MINIMO = 2010;
export const DISTANCIA_MAXIMA_ANOS = 3;

// ---- Dia do desafio (PA-D2): Brasília, UTC-3 fixo, sem horário de verão ----
export const FUSO_BRASILIA_MIN = -180;
const MINUTO_MS = 60 * 1000;
const DIA_MS = 24 * 60 * MINUTO_MS;
export const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;

// ---- Rotas, API e aparelho ----
export const ROTAS = Object.freeze({ hub: '/jogos/', jogo: '/jogos/primeiro-acorde/' });
export const URL_API = '/api/jogos';
export const ROTAS_API = Object.freeze({ desafio: 'desafio', palpite: 'palpite' });
export const CHAVES_LOCAIS = Object.freeze({
  historico: 'hdl-jogos:pa:historico',
  semente: 'hdl-jogos:pa:semente',
  volume: 'hdl-jogos:pa:volume',
  comoJogar: 'hdl-jogos:pa:como-jogar-visto',
});

/** Códigos de erro da API (seção 4.2). */
export const CODIGOS_ERRO = Object.freeze([
  'jogo_invalido', 'parametro_invalido', 'corpo_invalido', 'sem_desafio', 'dia_encerrado', 'etapa_desatualizada',
  'partida_encerrada', 'opcao_invalida', 'verificacao_necessaria', 'verificacao_falhou', 'limite', 'indisponivel',
]);

/**
 * @typedef {'1'|'2'|'3'|'4'} IdOpcao
 * @typedef {'1'|'2'|'4'|'8'|'x'} Resultado
 * @typedef {'a'|'e'|'p'} Marca
 * @typedef {'palpite'|'pular'} Acao
 * @typedef {'acertou'|'errou'|'pulou'|'desistiu'} UltimaAcao
 *
 * API: nada aqui identifica a música antes do fim (PA-D6).
 * @typedef {{ id: IdOpcao, titulo: string, artista: string }} OpcaoPublica
 * @typedef {{ url: string, inicio: number, expiraEm: string }} AudioDoDia
 * @typedef {{ etapa: number, historico: Marca[], eliminadas: IdOpcao[], resultado: Resultado | null }} PartidaPublica
 * @typedef {{ opcaoCorreta: IdOpcao, titulo: string, artista: string, ano: number, capa: string | null, linkDeezer: string }} Revelacao
 * @typedef {{ pessoas: number, percentual: number }} FatiaComunidade
 * @typedef {{ total: number, resultados: Record<Resultado, FatiaComunidade> }} Comunidade
 * @typedef {{
 *   status: 'jogando' | 'fim', dia: string, numero: number, partida: PartidaPublica,
 *   revelacao: Revelacao | null, comunidade: Comunidade | null
 * }} EstadoPartida
 * @typedef {EstadoPartida & {
 *   agora: string, proximoEm: string, verificado: boolean, opcoes: OpcaoPublica[], audio: AudioDoDia | null
 * }} DesafioAtivo
 * @typedef {{
 *   status: 'sem_desafio', motivo: 'antes_do_inicio' | 'fila_encerrada' | 'indisponivel',
 *   dia: string, agora: string, proximoEm: string, comecaEm: string | null
 * }} SemDesafio
 * @typedef {DesafioAtivo | SemDesafio} RespostaDesafio
 * @typedef {{ dia: string, etapa: number, acao: Acao, opcao?: IdOpcao, turnstile?: string }} CorpoPalpite
 * @typedef {EstadoPartida & { ultimaAcao: UltimaAcao }} RespostaPalpite
 * @typedef {{ erro: string, codigo?: string, dia?: string, estado?: EstadoPartida }} RespostaErro
 *
 * Fila: só no servidor e no script, nunca no navegador.
 * @typedef {{ titulo: string, artista: string }} OpcaoFila
 * @typedef {{ titulo: string, artista: string, ano: number, deezerId: number, capa: string | null, inicio: number }} RespostaFila
 * @typedef {{ dia: number, opcoes: OpcaoFila[], correta: number, resposta: RespostaFila }} DiaFila
 * @typedef {{ versao: 1, jogo: 'primeiro-acorde', geradoEm: string, rascunho: boolean, dias: DiaFila[] }} Fila
 * @typedef {{ iv: string, tag: string, dados: string }} Cifra   base64
 * @typedef {{ versao: 1, formato: 'cifrado', inicio: string | null, geradoEm: string, totalDias: number, cifra: Cifra }} ModuloFilaCifrado
 * @typedef {{ versao: 1, formato: 'aberto', inicio: string | null, fila: Fila }} ModuloFilaAberto
 * @typedef {ModuloFilaCifrado | ModuloFilaAberto} ModuloFila
 */

/** @param {unknown} dia @returns {dia is string} */
export function diaValido(dia) {
  if (typeof dia !== 'string' || !RE_DIA.test(dia)) return false;
  const t = Date.parse(`${dia}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === dia;
}

/** Dia do desafio (AAAA-MM-DD) no horário de Brasília. @param {number} agoraMs */
export function diaDeBrasilia(agoraMs) {
  return new Date(agoraMs + FUSO_BRASILIA_MIN * MINUTO_MS).toISOString().slice(0, 10);
}

/** @param {string} dia @param {number} n */
export function somarDias(dia, n) {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);
}

/** Dias de `de` até `ate` (negativo se `ate` vem antes). @param {string} de @param {string} ate */
export function diasEntre(de, ate) {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / DIA_MS);
}

/** Instante (ms) da próxima meia-noite de Brasília. @param {number} agoraMs */
export function proximaVirada(agoraMs) {
  return Date.parse(`${somarDias(diaDeBrasilia(agoraMs), 1)}T00:00:00Z`) - FUSO_BRASILIA_MIN * MINUTO_MS;
}

/** Número do desafio: 1 no dia de início. @param {string} inicio @param {string} dia */
export function numeroDoDesafio(inicio, dia) {
  return diasEntre(inicio, dia) + 1;
}

/** Duração do trecho (s) de uma etapa. @param {number} etapa */
export function segundosDaEtapa(etapa) {
  return ETAPAS[Math.min(Math.max(0, etapa), ULTIMA_ETAPA)];
}
```

### 4.2 API

Base `/api/jogos/{rota}?jogo=primeiro-acorde`. A rota vem do caminho; o `?rota=` que a Vercel acrescenta já é tratado por `lerQuery`. Regras herdadas do Disco de Ouro: erro `{ "erro": "…", "codigo": "…" }`; POST exige `Content-Type: application/json`; POST com `Origin` de outro host recebe 403; query fora da lista recebe 400 `parametro_invalido`; sem `JOGOS_SEGREDO_SESSAO` em produção ou prévia, 503 `indisponivel`; sem Redis, 503 `indisponivel`. Toda resposta das duas rotas tem `Cache-Control: no-store`.

**`GET desafio`** (`acao: 'jogos-leitura'`, `precisaSegredo: true`, sem parâmetros além de `jogo`). Não cria sessão nem cookie.

Desafio ativo, partida em andamento (exemplo; os textos são fictícios):

```json
{
  "status": "jogando",
  "dia": "2026-12-15",
  "numero": 1,
  "agora": "2026-12-15T13:00:00.000Z",
  "proximoEm": "2026-12-16T03:00:00.000Z",
  "verificado": false,
  "opcoes": [
    { "id": "1", "titulo": "Música A", "artista": "Artista A" },
    { "id": "2", "titulo": "Música B", "artista": "Artista B" },
    { "id": "3", "titulo": "Música C", "artista": "Artista C" },
    { "id": "4", "titulo": "Música D", "artista": "Artista D" }
  ],
  "audio": { "url": "https://cdnt-preview.dzcdn.net/api/1/1/…mp3?hdnea=exp=…", "inicio": 12.5, "expiraEm": "2026-12-15T13:14:00.000Z" },
  "partida": { "etapa": 1, "historico": ["e"], "eliminadas": ["3"], "resultado": null },
  "revelacao": null,
  "comunidade": null
}
```

- `verificado` é `true` quando há cookie com assinatura válida (PA-D7).
- `audio` é `null` quando o Deezer não devolveu prévia; a tela mostra erro com "Tentar de novo" (seção 5), **nunca** o link do Deezer antes do fim.
- Partida encerrada: `status: "fim"`, `partida.resultado` preenchido, `revelacao` e `comunidade` preenchidas:

```json
"revelacao": { "opcaoCorreta": "2", "titulo": "Música B", "artista": "Artista B", "ano": 2019, "capa": "https://cdn-images.dzcdn.net/images/cover/<32 hex>/250x250-000000-80-0-0.jpg", "linkDeezer": "https://www.deezer.com/track/<id>" },
"comunidade": { "total": 200, "resultados": { "1": { "pessoas": 20, "percentual": 10 }, "2": { "pessoas": 50, "percentual": 25 }, "4": { "pessoas": 60, "percentual": 30 }, "8": { "pessoas": 30, "percentual": 15 }, "x": { "pessoas": 40, "percentual": 20 } } }
```

- Sem desafio (200): `{ "status": "sem_desafio", "motivo": "antes_do_inicio" | "fila_encerrada" | "indisponivel", "dia", "agora", "proximoEm", "comecaEm": "2026-12-15" | null }`. `indisponivel` = fila ausente, chave ausente ou arquivo inválido (o servidor registra o motivo no log).
- `partida.etapa`: etapa atual (0 a 3) enquanto joga; no fim, a etapa em que acabou (`historico.length - 1`).
- `percentual`: uma casa decimal, função `percentual` de `src/jogos/disco-de-ouro/contrato.js`.
- `linkDeezer`: `linkDeezer(deezerId)` do mesmo arquivo.

**`POST palpite`** (`acao: 'jogos-palpite'`, `precisaSegredo: true`).

Corpo: `{ "dia": "2026-12-15", "etapa": 0, "acao": "palpite", "opcao": "3", "turnstile": "<só sem sessão>" }`. Em `pular`, `opcao` é ignorada.

Ordem de validação (o token do Turnstile é de uso único, então ele é conferido por último, antes de gravar):

1. Corpo: `dia` válido (`diaValido`), `etapa` inteiro de 0 a 3, `acao` em `ACOES`, `opcao` em `IDS_OPCOES` quando `acao = palpite`. Falhou: 400 `corpo_invalido`.
2. `dia` diferente do dia de hoje (`diaDeBrasilia(agora)`): 409 `dia_encerrado`, com `"dia": "<hoje>"` no corpo.
3. Sem desafio hoje: 404 `sem_desafio`.
4. Lê a partida (sem sessão, a partida é nova). Partida já encerrada: 409 `partida_encerrada` com `estado` (inclui `revelacao` e `comunidade`). `etapa` diferente da do servidor: 409 `etapa_desatualizada` com `estado`.
5. `aplicarAcao`: opção já descartada: 400 `opcao_invalida`.
6. Sem sessão: sem `turnstile`, 403 `verificacao_necessaria`; token recusado, 403 `verificacao_falhou`; sem chave do Turnstile fora da máquina do dev, 503 `indisponivel`. Aprovado: `novaSessao(segredo)`.
7. `SCRIPT_JOGADA`. Devolveu 0 (a partida mudou entre a leitura e a gravação): relê e responde 409 `etapa_desatualizada` com `estado`.
8. 200 `RespostaPalpite`, com `Set-Cookie` (cria a sessão na primeira jogada e renova o prazo nas outras, como o voto do Disco de Ouro).

Resposta 200:

```json
{ "status": "jogando", "dia": "2026-12-15", "numero": 1, "partida": { "etapa": 2, "historico": ["e", "p"], "eliminadas": ["3"], "resultado": null }, "revelacao": null, "comunidade": null, "ultimaAcao": "pulou" }
```

`ultimaAcao`: `acertou`, `errou` (também quando o erro encerra com `x`), `pulou` ou `desistiu` (pular na etapa de 8 s).

Outros erros: 415 sem JSON; 403 origem; 405; 429 `limite` com `Retry-After`; 503 `indisponivel`.

**Limites (PA-D8)**, acrescentados em `api/_lib/jogos/rotas.js`:

```js
// LIMITES_JOGOS
'jogos-palpite': [{ janela: 600, max: 30 }, { janela: 86400, max: 100 }],
// LIMITES_SEM_SESSAO_JOGOS
'jogos-palpite': [{ janela: 600, max: 120 }, { janela: 86400, max: 1500 }],
// TETO_POR_IP_JOGOS
'jogos-palpite': [{ janela: 600, max: 2400 }, { janela: 86400, max: 30000 }],
```

**Mudança em `api/_lib/jogos/rotas.js`** (só a frente A edita):

- `JOGOS = { [JOGO]: ROTAS_DISCO_DE_OURO, [JOGO_PA]: ROTAS_PRIMEIRO_ACORDE }`, com `JOGO_PA` de `src/jogos/primeiro-acorde/contrato.js` e `ROTAS_PRIMEIRO_ACORDE` de `./primeiro-acorde/rotas.js`.
- O catálogo do Disco de Ouro (`catTeste` ou `carregarCatalogoServidor`) só é carregado, e só dá 503 `catalogo_indisponivel`, quando `rotasDoJogo === ROTAS_DISCO_DE_OURO`. Para o Primeiro Acorde, `ctx.cat` é `null`.
- `ctx` ganha `deps` (o objeto recebido por `criarHandlerJogos`), para os testes injetarem `filaPrimeiroAcorde`.
- O comentário de `criarHandlerJogos` passa a listar `filaPrimeiroAcorde` (um `ModuloFila`, processado por `prepararFila` a cada requisição, sem cache).

### 4.3 Redis

`{prefixo}` é `jogos` em produção e `jogos-preview`, `jogos-development` ou `jogos-local` fora dela (D21), lido de `ctx.chaves.prefixo`.

| Chave | Tipo | Conteúdo | Validade |
|---|---|---|---|
| `{prefixo}:pa:p:{dia}:{sid}` | hash | `hist`: uma marca por etapa jogada (`a`, `e`, `p`), ex. `ep`; `elim`: ids descartados em ordem, ex. `3`; `res`: resultado (só no fim); `criadaEm`: ISO | 2 dias (`172800` s), renovada a cada jogada |
| `{prefixo}:pa:c:{dia}` | hash | `1`, `2`, `4`, `8`, `x` → pessoas | sem validade (agregado, sem `sid`) |
| `{prefixo}:pa:previa:{deezerId}` | string | JSON `{ "url", "expiraEm" }` | `min(600, segundos até expirar − 300)`; não grava se der menos de 30 |
| `{prefixo}:rl:jogos-palpite:{quem}:{janela}:{indice}` | inteiro | limites (`verificarLimite`) | a janela + 5 s |

`SCRIPT_JOGADA` (exportado por `api/_lib/jogos/primeiro-acorde/rotas.js`; conteúdo exato):

```lua
-- Jogada do Primeiro Acorde: grava o estado novo só se a partida não mudou desde a leitura (compare-and-set).
-- KEYS[1] partida da sessão no dia (hash); KEYS[2] contagem do dia (hash)
-- ARGV[1] histórico lido; ARGV[2] histórico novo; ARGV[3] descartadas novas; ARGV[4] resultado ('' se a partida segue)
-- ARGV[5] validade da partida (s); ARGV[6] criadaEm (ISO)
-- Devolve 0 (a partida mudou: nada gravado), 1 (gravado; a partida segue) ou a contagem do dia [1, 2, 4, 8, x] (gravado; fim)
if redis.call('HEXISTS', KEYS[1], 'res') == 1 then return 0 end
local atual = redis.call('HGET', KEYS[1], 'hist')
if not atual then atual = '' end
if atual ~= ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'hist', ARGV[2], 'elim', ARGV[3])
redis.call('HSETNX', KEYS[1], 'criadaEm', ARGV[6])
if ARGV[4] ~= '' then
  redis.call('HSET', KEYS[1], 'res', ARGV[4])
  redis.call('HINCRBY', KEYS[2], ARGV[4], 1)
end
redis.call('EXPIRE', KEYS[1], ARGV[5])
if ARGV[4] == '' then return 1 end
return redis.call('HMGET', KEYS[2], '1', '2', '4', '8', 'x')
```

- O Redis falso dos testes reproduz o script em JS, como `api/_testes/jogos.test.mjs` faz com `SCRIPT_VOTAR` (`if (script === SCRIPT_JOGADA) { … }`).
- **Custo por pessoa e dia:** cerca de 55 a 65 comandos (2 a 3 leituras do desafio e até 4 jogadas; cada requisição soma 2 `INCR` de limite). **Correção de 2026-12-04:** a estimativa original, de 30, não contava os comandos dentro do `EVAL`; o Upstash cobra 1 pelo `EVAL` e mais 1 por cada `redis.call` dele ([cobrança](https://upstash.com/docs/redis/overall/billing)). Com 1.000 pessoas por dia, são cerca de 1,7 a 2 milhões de comandos por mês (R7). Medição real: DEV6 do [plano da base](../diario/PLANO.md#6-tarefas).

### 4.4 Fila

#### 4.4.1 CSV — `scripts/jogos/primeiro-acorde/dados/fila.csv` (fora do git)

UTF-8, vírgula, aspas duplas quando o campo tem vírgula (mesmo leitor `lerCsv` de `scripts/jogos/disco-de-ouro/csv.mjs`). Uma linha por dia. Cabeçalho recomendado, nesta ordem:

```
dia,origem,titulo,artista,ano,idioma,estilo,deezer_id,inicio,anotacao,d1_titulo,d1_artista,d1_ano,d2_titulo,d2_artista,d2_ano,d3_titulo,d3_artista,d3_ano,fonte,revisado,nota
```

| Coluna | Obrigatória | Regra |
|---|---|---|
| `dia` | sim | 1, 2, 3…: sem lacuna nem repetição. A data é `inicio + dia − 1` |
| `origem` | sim | `br` ou `int`: origem do artista principal (o primeiro do crédito) |
| `titulo` | sim | A resposta como aparece na tela; 1–120 caracteres, sem espaço nas pontas |
| `artista` | sim | Como aparece na tela (participações como no lançamento); 1–120 caracteres |
| `ano` | sim | Lançamento da gravação: de 2010 até o ano corrente |
| `idioma` | sim | `pt`, `en`, `es` ou `outro`. Vale para os 4 (resposta e distratores) |
| `estilo` | sim | Grupo de estilo, que vale para os 4: `pop`, `rock`, `rap-trap`, `rnb-soul`, `eletronica`, `latina`, `funk`, `sertanejo`, `pagode-samba`, `forro-piseiro`, `mpb`, `axe`, `gospel`, `outros` (`axe` e `gospel` acrescentados pela sessão principal em 2026-12-04, como os grupos do Disco de Ouro) |
| `deezer_id` | no modo final | Faixa exata do Deezer (versão limpa). Vazio só no rascunho: o script busca e sugere no relatório |
| `inicio` | não | Segundo da prévia em que o trecho começa: 0 a 22, até 1 casa decimal com **ponto** (`12.5`). Vazio = 0 |
| `anotacao` | não | Onde está o refrão ou o gancho na prévia, para quem ajusta o `inicio`. Não vai para o jogo |
| `d1_titulo`, `d1_artista`, `d1_ano` (e `d2_…`, `d3_…`) | sim | Os 3 distratores. Mesmo idioma e mesmo grupo de estilo da resposta; ano a até 3 da resposta |
| `fonte` | sim | Onde a fama foi conferida (ranking anual, lista de mais tocadas; link) |
| `revisado` | sim | `sim` ou `nao`. O modo final recusa `nao` |
| `nota` | não | Livre; o script ignora |

**Erros** (o script não gera a fila):

- cabeçalho sem coluna obrigatória ou com coluna desconhecida (fora as da tabela);
- campo fora da regra da tabela;
- `|dN_ano − ano| > 3`;
- duas opções iguais no mesmo dia (comparadas por `chaveTituloArtista`);
- resposta repetida entre dias (mesmo par título e artista ou mesmo `deezer_id`);
- no modo final: menos de 30 dias, `revisado = nao`, `deezer_id` vazio ou `|br − int| > 1`;
- no Deezer, para a resposta: faixa inexistente; sem prévia ou `readable: false`; letra explícita (`faixaExplicita` do Disco de Ouro: use a versão limpa ou troque a música); `available_countries` sem `BR` ou sem `US`;
- dia que já foi ao ar (data ≤ hoje) mudou em relação à fila publicada, ou `inicio` mudou depois de já ter passado, sem `--forcar` (PA-D21).

**Avisos** (vão para o relatório e não impedem a geração):

- título ou artista diferente do Deezer (`pontuar`);
- ano do álbum diferente de `ano`;
- capa ausente;
- distrator não encontrado na busca do Deezer (confira a grafia);
- distrator que é a resposta de outro dia;
- distrator usado em mais de 2 dias;
- 3 dias seguidos com a mesma `origem`, ou o mesmo artista em dias seguidos;
- `inicio = 0` com `anotacao` vazia ("já ouviu a prévia?");
- resposta igual a uma do exemplo público (seção 4.4.6);
- a fila acaba em 7 dias ou menos.

#### 4.4.2 Módulo gerado — `api/_lib/jogos/primeiro-acorde/fila.gerada.js`

Escrito só pelo script. A única linha que pode ser editada à mão é `inicio`.

```js
// Gerado por scripts/jogos/primeiro-acorde/fila.mjs. Não edite à mão, exceto `inicio` (AAAA-MM-DD ou null).
// A fila vai cifrada (AES-256-GCM, chave PRIMEIRO_ACORDE_CHAVE) porque o repositório é público.
/** @type {import('../../../../src/jogos/primeiro-acorde/contrato.js').ModuloFila} */
export default {
  versao: 1,
  formato: 'cifrado',
  inicio: '2026-12-15',
  geradoEm: '2026-12-10T12:00:00.000Z',
  totalDias: 30,
  cifra: { iv: '<base64, 12 bytes>', tag: '<base64, 16 bytes>', dados: '<base64>' },
};
```

O texto cifrado é o JSON de uma `Fila`:

```json
{
  "versao": 1,
  "jogo": "primeiro-acorde",
  "geradoEm": "2026-12-10T12:00:00.000Z",
  "rascunho": false,
  "dias": [
    {
      "dia": 1,
      "opcoes": [{ "titulo": "…", "artista": "…" }, { "titulo": "…", "artista": "…" }, { "titulo": "…", "artista": "…" }, { "titulo": "…", "artista": "…" }],
      "correta": 2,
      "resposta": { "titulo": "…", "artista": "…", "ano": 2019, "deezerId": 123, "capa": "https://cdn-images.dzcdn.net/images/cover/<32 hex>/250x250-000000-80-0-0.jpg", "inicio": 12.5 }
    }
  ]
}
```

Até a fila real existir, o arquivo é só `export default null;` (T0). O servidor também lê o formato `{ versao: 1, formato: 'aberto', inicio, fila }`, mas só a fila de exemplo o usa: o script não grava esse formato (PA-D23).

#### 4.4.3 `validar-fila.js` (T0) — estrutura do módulo e da fila

`validarModuloFila(modulo)` → `{ ok, erros }`:

- objeto com `versao === 1`;
- `formato` `cifrado` ou `aberto`;
- `inicio` `null` ou `diaValido`;
- no cifrado: `geradoEm` ISO, `totalDias` inteiro ≥ 1, `cifra.iv` base64 de 12 bytes, `cifra.tag` base64 de 16 bytes e `cifra.dados` base64 não vazio;
- no aberto: `fila` é objeto.

`validarFila(fila, { modo: 'final' | 'parcial' })` → `{ ok, erros }`, com mensagens do tipo `dia 3: …`:

- `versao === VERSAO_FILA`, `jogo === JOGO`, `geradoEm` ISO, `rascunho` booleano;
- `dias` com 1 a 400 itens e `dias[i].dia === i + 1`;
- `opcoes` com `OPCOES_POR_DIA` itens; título e artista com 1–120 caracteres, sem espaço nas pontas; sem par repetido no dia (`chaveTituloArtista` de `src/jogos/disco-de-ouro/contrato.js`);
- `correta` inteiro de 0 a 3, e `resposta.titulo`/`resposta.artista` iguais aos de `opcoes[correta]`;
- `resposta.ano` inteiro de `ANO_MINIMO` a 2100;
- `deezerId` inteiro seguro > 0;
- `capa` `null` ou `RE_CAPA` (Disco de Ouro);
- `inicio` número finito de 0 a `INICIO_MAXIMO`, com no máximo 1 casa decimal (`Math.abs(inicio * 10 - Math.round(inicio * 10)) < 1e-9`);
- sem `deezerId` nem par título e artista de resposta repetidos entre dias;
- modo `final`: `rascunho === false` e pelo menos `DIAS_FILA_LANCAMENTO` dias.

#### 4.4.4 `cifra.js` (T0)

```js
export const AAD_FILA = 'primeiro-acorde:fila:v1';
export function gerarChave(): string                       // 32 bytes aleatórios em base64
export function chaveValida(chaveB64: unknown): boolean    // base64 que decodifica em exatamente 32 bytes
export function cifrar(texto: string, chaveB64: string, aad = AAD_FILA): Cifra   // AES-256-GCM, IV de 12 bytes aleatórios
export function decifrar(cifra: Cifra, chaveB64: string, aad = AAD_FILA): string // lança se chave, AAD ou dados não conferem
```

Só `node:crypto`. O `inicio` não entra no AAD, para o dev poder editá-lo.

#### 4.4.5 Ordem das opções (frente B, `ordem.mjs`)

`ordenarOpcoes(segredo: Buffer | string, numeroDoDia: number, opcoes: OpcaoFila[])` recebe `[resposta, d1, d2, d3]` e devolve `{ opcoes, correta }`:

1. Calcula `HMAC-SHA256(segredo, 'primeiro-acorde:ordem:' + numeroDoDia + ':' + opcoes.map(chaveTituloArtista).join('|'))`.
2. Faz um Fisher–Yates nos índices 0 a 3, tirando bytes do HMAC com rejeição (descarta o byte `b` quando `b >= 256 - (256 % (i + 1))`).

Assim a ordem é estável entre gerações enquanto o dia não muda (PA-D21) e não dá para calcular sem a chave (PA-D6). O `segredo` é a chave da fila.

#### 4.4.6 Fila de exemplo — `api/_lib/jogos/primeiro-acorde/fila.exemplo.js` (T0)

Módulo `{ versao: 1, formato: 'aberto', inicio: null, fila: { versao: 1, jogo: 'primeiro-acorde', geradoEm: '2026-12-04T00:00:00.000Z', rascunho: true, dias: [...] } }`. O `inicio` vira o dia corrente quando o servidor carrega o exemplo. Faixas conferidas no Deezer em 2026-12-04 (prévia, sem letra explícita, BR e US); `capa` = `https://cdn-images.dzcdn.net/images/cover/<hash>/250x250-000000-80-0-0.jpg`; `inicio` = 0.

| Dia | `opcoes` (nesta ordem) | `correta` | Resposta: ano, `deezerId`, hash da capa |
|---|---|---|---|
| 1 | Tusa — KAROL G, Nicki Minaj · Hawái — Maluma · **Envolver — Anitta** · Bichota — KAROL G | 2 | 2021 · 1539306892 · `d4057cde2b30078608ff0b71c63f23e6` |
| 2 | **Blinding Lights — The Weeknd** · Levitating — Dua Lipa · Watermelon Sugar — Harry Styles · Don't Start Now — Dua Lipa | 0 | 2019 · 908604612 · `fd00ebd6d30d7253f813dba3bb1c66a9` |
| 3 | Closer — The Chainsmokers, Halsey · Something Just Like This — The Chainsmokers, Coldplay · Perfect — Ed Sheeran · **Shape of You — Ed Sheeran** | 3 | 2017 · 139470659 · `107c2b43f10c249077c1f7618563bb63` |

### 4.5 Prévia no servidor (frente A, `previa.js`)

`obterPrevia(ctx, deezerId)` devolve `{ url, expiraEm }` ou `null`:

1. **Memória** (Map no módulo): usa se faltam pelo menos 5 min para expirar.
2. **Redis** `GET {prefixo}:pa:previa:{deezerId}`: mesma regra; guarda na memória. Falha do Redis aqui não derruba a rota: segue para o Deezer.
3. **Deezer** `GET ${URL_API_DEEZER}/track/${deezerId}`:
   - tempo limite de 4 s (`AbortController`), com `ctx.fetchFn`;
   - lê só `error`, `readable` e `preview`. Com `error`, `readable === false` ou `preview` vazio ou fora de `RE_LINK_PREVIA`, devolve `null` e guarda essa falha na memória por 60 s, para não insistir no Deezer;
   - `expiraEm` sai de `hdnea=exp=(\d+)` × 1000; se não houver, agora + 10 min;
   - grava no Redis com `SET chave JSON EX ttl`, em que `ttl = min(600, floor((expiraEm − agora) / 1000) − 300)`, só se `ttl ≥ 30`.
4. O log de falha não traz a URL. `_limparCachePrevias()` é exportada só para os testes.

**Avaliação da ideia (pedida pela sessão principal).** Ela se sustenta: o token vale 15 min e não leva IP; o `<audio>` não precisa de CORS (o `dzcdn` libera CORS mesmo assim); o MP3 não traz título; a URL da prévia não traz título nem artista, e ainda assim ferramentas externas podem identificar a faixa (risco R4, aceito). Riscos: R2 (o Deezer recusar ou responder diferente para o IP da Vercel, que roda nos EUA), R4 (a URL abre os 30 s da prévia, e apps de reconhecimento de música ou consultas à API pública do Deezer podem identificar a faixa) e R5 (a faixa perde a prévia no dia).

Alternativas avaliadas:

| Alternativa | Veredito |
|---|---|
| JSONP no navegador, como o Disco de Ouro | Descartada: entrega o `deezerId` (a resposta) ao navegador |
| A função repassar ou cortar o áudio | Descartada: baixa áudio do Deezer, gasta banda e tempo de função e contraria a regra "nunca baixar nem guardar áudio" |
| Web Audio API com `fetch` do MP3 | Descartada como base: fica muda no iPhone com a chave de silêncio ligada (PA-D11) |
| Worker gratuito do Cloudflare buscando a URL | Reserva, se R2 se confirmar. É serviço novo: precisa do "sim" do dev |

### 4.6 Áudio no navegador (frente C2, `src/jogos/primeiro-acorde/audio/trecho.js`)

```js
/**
 * @typedef {'ocioso'|'carregando'|'pronto'|'tocando'|'bloqueado'|'erro'} EstadoTrecho
 * @typedef {{ tipo: EstadoTrecho, codigo?: 'midia'|'rede', segundos?: number }} EventoTrecho
 * @typedef {Object} TocadorTrecho
 * @property {(url: string, inicio: number) => void} carregar   troca a fonte e pré-carrega; emite 'carregando' e depois 'pronto' ou 'erro'
 * @property {() => void} desbloquear   chamar de forma síncrona no toque da pessoa (iOS), sem trocar o src
 * @property {(segundos: number) => Promise<void>} tocar   de inicio a inicio+segundos, pelo relógio da mídia; interrompe o anterior
 * @property {() => void} parar
 * @property {() => number} progresso   0 a 1 do trecho atual (a tela lê a cada quadro)
 * @property {(volume: number) => void} definirVolume   0 a 100 (o iOS ignora)
 * @property {(ouvinte: (e: EventoTrecho) => void) => () => void} aoEvento   devolve a função de cancelar
 * @property {() => void} destruir
 */
/** @param {{ criarAudio?: () => HTMLAudioElement, agendarQuadro?: (f: FrameRequestCallback) => number,
 *   cancelarQuadro?: (id: number) => void, agendar?: typeof setTimeout, cancelar?: typeof clearTimeout }} [deps]
 *  @returns {TocadorTrecho} */
export function criarTocadorTrecho(deps) {}
export const ANTECIPACAO_S = 0.02;
export const LIMITE_CARREGAR_MS = 10000;
```

Como o tocador funciona:

- **Pré-carga.** `carregar` põe `preload = 'auto'` e `src = url#t=inicio`: o `#t=` posiciona o Safari antes dos metadados. O primeiro `canplay` emite `pronto`; `error` emite `erro` com código `midia`. A tela chama `carregar` assim que o desafio chega, antes do primeiro toque.
- **Tocar dentro do gesto.** `tocar` chama `audio.play()` de forma síncrona, sem `await` antes, para valer o toque da pessoa no iOS. Antes disso, se `readyState >= 1`, faz `currentTime = inicio`.
- **Corte.** Com `fim = inicio + segundos`, para quando `currentTime >= fim − ANTECIPACAO_S`. A conferência roda em três lugares:
  - a cada quadro (`requestAnimationFrame`);
  - em cada `timeupdate`, que continua com a aba em segundo plano;
  - num temporizador de segurança, armado a cada `playing` para `(fim − currentTime) × 1000 + 50` ms. Se a mídia engasgou e ainda falta, ele se rearma.
  
  Ao parar: `pause()`, `currentTime = inicio` (já posiciona a próxima repetição) e evento `pronto`. Erro esperado: até 1 quadro (~16 ms) mais a latência do `pause`.
- **Estados de erro.**
  - `play()` recusado com `NotAllowedError`: `bloqueado`.
  - Outra falha: `erro` com código `midia`.
  - Sem `playing` em `LIMITE_CARREGAR_MS`: `erro` com código `rede`.
- **`desbloquear`.** Se o elemento ainda não tocou nesta página, dá `play()` mudo e `pause()` no mesmo toque. Isso deixa tocar sozinho o trecho maior depois da resposta do servidor, mesmo quando a pessoa escolheu sem ouvir antes.
- **Um trecho por vez.** `tocar` durante outro trecho interrompe e recomeça do `inicio`. Repetir não tem limite.

Uso na tela (frente C1):

- **Ouvir.** Toque em "Ouvir N s" chama `tocar(segundosDaEtapa(etapa))`.
- **Jogar.** Toque em opção ou em "Pular" chama `desbloquear()` antes do `fetch`. Depois de `errou` ou `pulou`, toca sozinho o trecho da etapa nova.
- **URL vencida.** No primeiro `erro` de mídia, ou se a URL vence em menos de 60 s antes do primeiro toque, a tela pede `GET desafio` de novo e chama `carregar` com a URL nova. No segundo erro, mostra o aviso com "Tentar de novo".
- **Bloqueado.** A tela mostra "O navegador bloqueou o som. Toque para ouvir."
- **Sem prévia.** Com `audio: null`, a tela mostra "O trecho de hoje não carregou" com "Tentar de novo". **Nunca** mostra o link do Deezer antes do fim.
- **Ajuda.** O "Como jogar" avisa: "No iPhone, se não ouvir nada, confira o volume." O `<audio>` toca mesmo com a chave de silêncio.

### 4.7 Aparelho (frente C3)

| Chave | Conteúdo |
|---|---|
| `hdl-jogos:pa:historico` | `{ versao: 1, dias: { "AAAA-MM-DD": { numero, resultado, historico: "ep…" } }, melhor: number }` |
| `hdl-jogos:pa:semente` | Inteiro de 32 bits (`novaSemente`) para embaralhar as opções no aparelho |
| `hdl-jogos:pa:volume` | 0 a 100 |
| `hdl-jogos:pa:como-jogar-visto` | `true` depois da primeira visita |

`sequencia.js`:

- `lerHistorico(armazenamento?)`: histórico válido ou vazio.
- `registrarResultado(historico, dia, registro)`: devolve um histórico novo. Dia que já existe não muda (PA-D16). Atualiza `melhor` e guarda só os 400 dias mais recentes.
- `gravarHistorico(historico, armazenamento?)`.
- `calcularSequencia(historico, hoje)` devolve `{ atual, melhor, jogados, acertos, distribuicao }`:
  - `atual`: conta para trás os dias seguidos com resultado ≠ `x`. Começa em hoje, se hoje já foi jogado; senão, em ontem. Hoje com `x` dá 0.
  - `melhor`: o maior entre o `melhor` guardado e a maior sequência do mapa.

`compartilhar.js` (marcas em escapes Unicode no código: `a` = U+1F7E9 quadrado verde, `e` = U+1F7E5 quadrado vermelho, `p` = U+2B1B quadrado preto, etapa não jogada = U+2B1C quadrado branco):

- `quadradinhos(historico)` devolve sempre 4 símbolos.
- `textoCompartilhar({ numero, resultado, historico })` monta duas linhas: `Primeiro Acorde #${numero} · ${resultado === 'x' ? 'não acertei' : `acertei em ${resultado}s`}` e, embaixo, `quadradinhos(historico)`. Sem link nem marca (PA-D14).
- `compartilharTexto(texto, nav = navigator)`: usa `nav.share({ text })` se existir; senão, `nav.clipboard.writeText`. Devolve `'compartilhado' | 'copiado' | 'cancelado' | 'falhou'`.

`embaralhar-opcoes.js`:

- `ordenarParaAparelho(opcoes, semente, numero)` usa `embaralhar` de `src/jogos/disco-de-ouro/embaralhar.js` com o número do desafio no lugar do ano.
- `lerSementePA(armazenamento?)` usa a chave própria.

## 5. Telas (frente C1)

Rota única `/jogos/primeiro-acorde/`, com estados internos. Visual com os tokens do site e as classes de `jogos.css`; classes novas `pa-*` em `primeiro-acorde.css`, com cores próprias para acertou, errou e pulou nos temas claro e escuro. A cor nunca é o único sinal: cada estado também tem ícone e texto. Celular primeiro: a 360 px, nada de rolagem horizontal (`overflow-wrap: anywhere` nos nomes). Botões com no mínimo 44 px de altura. Com `prefers-reduced-motion`, nada se anima.

| Estado | Mostra | Ações | Acessibilidade |
|---|---|---|---|
| Carregando | `Carregando tela` | — | `role="status"` |
| Sem desafio | `antes_do_inicio`: "O Primeiro Acorde começa em DD/MM." (ou "Em breve.", sem data); `fila_encerrada`: "Sem desafio hoje. Volte amanhã."; `indisponivel`: "O desafio de hoje não está disponível. Tente mais tarde." Sequência, se houver | Tentar de novo (`indisponivel`), Ver outros jogos | `h1` recebe o foco |
| Jogando | Eyebrow "Desafio do dia", `h1` "Primeiro Acorde #N", data. Trilha das 4 etapas (1 s, 2 s, 4 s, 8 s: atual, errou, pulou, futura). Barra do trecho em escala de 8 s, com a parte liberada e o progresso tocando. Botão grande "Ouvir 1 s" / "Parar". "Qual é a música?" com as 4 opções em lista (título em destaque, artista embaixo; descartada riscada e desativada). "Pular (+1 s)", "Pular (+2 s)", "Pular (+4 s)"; na última etapa, "Desistir e ver a resposta". Volume. "Como jogar" (`<details>`, aberto na primeira visita) | Ouvir/Parar, escolher opção, Pular/Desistir | Ao mudar de etapa, o foco vai para "Ouvir". Status em `aria-live="polite"`, por exemplo "Não é essa. Agora o trecho tem 2 segundos." Opção descartada: `disabled` com texto oculto "descartada". Nomes com `translate="no"`. Botões com `aria-busy` enquanto a jogada vai ao servidor |
| Verificação | `Verificacao` do Disco de Ouro, com título "Só uma confirmação" e texto "Antes da primeira jogada, confirme que você não é um robô." | Fechar, Tentar de novo | Diálogo do Disco de Ouro |
| Fim | `h2` com o resultado ("Você acertou em 2 s!" ou "Não foi dessa vez.") numa região `aria-live="polite"`. Quadradinhos (com texto oculto: "1 s: pulou; 2 s: acertou…"). Revelação: capa 500 px, título, artista, ano e "Ouvir no Deezer". Botão "Ouvir de novo", que toca do `inicio` até o fim da prévia. Gráfico da comunidade em lista: 1 s, 2 s, 4 s, 8 s e "Não acertou", com % e pessoas, e "você" na sua linha; "N pessoas jogaram hoje". Sequência: atual, melhor, dias jogados. "Compartilhar resultado" e "Copiar". "Próximo desafio em HH:MM:SS" | Ouvir de novo, Ouvir no Deezer, Compartilhar, Copiar, Ver outros jogos | O `h2` recebe o foco. O gráfico é texto, não só barras. A contagem regressiva tem `aria-live="off"` e um texto fixo para o leitor de tela ("Próximo desafio à meia-noite, horário de Brasília") |

**Erros na tela:**

| Situação | Comportamento |
|---|---|
| `GET desafio` falhou | `ErroComTentativa` |
| 429 | "Muitas tentativas seguidas. Espere um pouco e tente de novo." |
| 409 `dia_encerrado` | "O desafio mudou. Carregando o de hoje…" e recarrega |
| 409 `etapa_desatualizada` ou `partida_encerrada` | Aplica o `estado` recebido e avisa "Atualizamos a partida (ela mudou em outra aba)." |
| 403 `verificacao_necessaria` | Abre a verificação e reenvia a jogada guardada |
| Sem rede | "Sem conexão. Tente de novo." A jogada não é feita no aparelho: o servidor é a fonte |

**Relógio:** `deslocamento = Date.parse(agora) − Date.now()`. A contagem usa `Date.parse(proximoEm) − (Date.now() + deslocamento)`. Quando chega a zero, a tela recarrega o desafio.

**Histórico:** ao ver `status: "fim"`, em `GET` ou em `POST`, a tela chama `registrarResultado` com `{ numero, resultado, historico: partida.historico.join('') }`.

**Ordem das opções:** a tela mostra `ordenarParaAparelho(opcoes, semente, numero)`, mas envia o `id` do servidor.

**Rodapé:** "Prévias e capas:" + `LogoDeezer` (D22) e o aviso de privacidade do jogo em `<details>`, num componente `CreditosPrimeiroAcorde` em `src/jogos/primeiro-acorde/ui.tsx`. O `Layout` de `Jogos.tsx` passa a receber o nó dos créditos: `CreditosJogo` no Disco de Ouro e `CreditosPrimeiroAcorde` aqui.

**Textos-chave** (os outros, a frente C1 escreve em `src/jogos/primeiro-acorde/textos.js`; não reaproveitar textos de jogos de terceiros, D13):

- `jogo.nome`: "Primeiro Acorde".
- `jogo.resumo` (hub): "A música do dia em 1 segundo. Errou? O trecho aumenta."
- `jogo.regra`: "Ouça o começo da música do dia e escolha entre 4 opções. Errou ou pulou? O trecho aumenta: 1, 2, 4 e 8 segundos."
- `creditos.textoPrivacidade` (exato; revisão de LGPD na etapa E3):
  1. "Não pedimos nome, e-mail nem login. Na primeira jogada, um cookie (hdl_jogos) passa a guardar um código aleatório da sua sessão; é o mesmo cookie dos outros jogos do site."
  2. "No nosso servidor, o andamento da partida do dia (etapa, opções descartadas e resultado) fica ligado a esse código por até 2 dias. O gráfico da comunidade só soma quantas pessoas acertaram em cada etapa, sem guardar esse código."
  3. "Para conter abusos, guardamos só um hash (versão embaralhada) do seu IP, por no máximo um dia. Na primeira jogada, o Cloudflare Turnstile confere que você não é um robô; para isso, o Cloudflare recebe seu IP e dados técnicos do navegador."
  4. "O trecho e a capa vêm do Deezer. Nosso servidor pede ao Deezer o endereço da prévia do dia, sem enviar nenhum dado seu; depois, o seu navegador carrega o áudio e a capa direto dos servidores do Deezer, que recebem seu IP."
  5. "Neste aparelho ficam seus resultados (para a sequência), o volume e a ordem sorteada das opções. Limpar os dados do navegador apaga tudo isso."

  Fecha com a linha do controlador do Disco de Ouro (`TEXTOS.creditos.controlador` + link "seção Contato do site").

**Hub e páginas:**

- `registro.js` ganha `{ slug: 'primeiro-acorde', titulo, resumo, rota: ROTAS.jogo, status: 'disponivel' }`, depois do Disco de Ouro.
- `Hub.tsx` escolhe o ícone pelo slug: `Disc3` para o Disco de Ouro e `AudioLines` (lucide-react) para o Primeiro Acorde.
- `Jogos.tsx` ganha a rota, o título "Primeiro Acorde | Jogos" e os créditos.
- `scripts/jogos/paginas.mjs` ganha `{ rota: '/jogos/primeiro-acorde/', titulo: 'Primeiro Acorde | Jogos' }`, e o teste passa a esperar as 4 rotas.

```mermaid
stateDiagram-v2
  [*] --> E0: etapa 1 s
  E0 --> R1: acertou
  E0 --> E1: errou (descarta) ou pulou
  E1 --> R2: acertou
  E1 --> E2: errou (descarta) ou pulou
  E2 --> R4: acertou
  E2 --> E3: pulou, ou errou com 2+ opções restantes
  E2 --> X: errou e sobrou 1 opção
  E3 --> R8: acertou
  E3 --> X: errou, ou pulou (desistiu)
```

## 6. Tarefas

### 6.1 Donos dos arquivos

Uma frente por arquivo. Ninguém edita arquivo de outra frente; se precisar, pede ao arquiteto.

| Frente | Cria | Edita |
|---|---|---|
| T0 | `src/jogos/primeiro-acorde/contrato.js`, `src/jogos/primeiro-acorde/contrato.test.mjs`, `api/_lib/jogos/primeiro-acorde/cifra.js`, `api/_lib/jogos/primeiro-acorde/validar-fila.js`, `api/_lib/jogos/primeiro-acorde/fila.gerada.js` (só `export default null;`), `api/_lib/jogos/primeiro-acorde/fila.exemplo.js`, `api/_testes/primeiro-acorde-fila.test.mjs` | `.gitignore` |
| A | `api/_lib/jogos/primeiro-acorde/rotas.js`, `partida.js`, `previa.js`, `fila.js`; `api/_testes/primeiro-acorde.test.mjs`, `api/_testes/primeiro-acorde-partida.test.mjs` | `api/_lib/jogos/rotas.js` |
| B | `scripts/jogos/primeiro-acorde/fila.mjs`, `csv-fila.mjs`, `ordem.mjs`, `fila.test.mjs`, `scripts/jogos/primeiro-acorde/dados/fila.exemplo.csv` | `package.json` (só a linha do script) |
| C1 | `src/jogos/primeiro-acorde/PrimeiroAcorde.tsx`, `telas/*.tsx`, `ui.tsx`, `hooks.ts`, `api.js`, `textos.js`, `primeiro-acorde.css` | `src/jogos/Jogos.tsx`, `src/jogos/registro.js`, `src/jogos/Hub.tsx`, `src/jogos/disco-de-ouro/telas/Verificacao.tsx`, `scripts/jogos/paginas.mjs`, `scripts/jogos/paginas.test.mjs` |
| C2 | `src/jogos/primeiro-acorde/audio/trecho.js`, `audio/trecho.test.mjs` | — |
| C3 | `src/jogos/primeiro-acorde/sequencia.js`, `compartilhar.js`, `embaralhar-opcoes.js` e um `.test.mjs` para cada | — |
| D1 | `docs/jogos/primeiro-acorde/api.yaml`, `docs/jogos/primeiro-acorde/curadoria.md`, `docs/jogos/adr-002-primeiro-acorde.md` | `docs/jogos/README.md` |
| D2 | `docs/jogos/primeiro-acorde/telas.md` | Seção "Estado da construção" deste plano |
| E1 | Casos novos em `api/_testes/primeiro-acorde-fluxos.test.mjs` | — |

O `fila.gerada.js` real só é escrito pelo script, rodado pelo dev com o CSV real. Os testes de B gravam em pasta temporária (`--saida=`).

### 6.2 Ordem

```mermaid
flowchart LR
  T0["T0 · contratos e base<br/>(meio dia)"] --> A["A · servidor"]
  T0 --> B["B · script da fila"]
  T0 --> C1["C1 · telas e integração"]
  T0 --> C2["C2 · tocador de trechos"]
  T0 --> C3["C3 · sequência, compartilhar, ordem"]
  D1["D1 · docs (começa já)"]
  C2 --> C1F["C1 conclui<br/>(build com C2 e C3)"]
  C3 --> C1F
  C1 --> C1F
  A --> E1["E1 · testes integrados"]
  B --> E1
  C1F --> E1
  C1F --> D2["D2 · telas.md"]
  E1 --> E2["E2/E3 · roteiro manual,<br/>revisão e segurança"]
  A -.->|"dev publica a branch numa prévia"| S1["S1 · Deezer pela Vercel (R2)"]
  E2 --> DEV["Dev · fila real, chave, release 1.15.0"]
```

**Em paralelo depois de T0:** A, B, C1, C2, C3 (e D1, que começa junto com T0). C1 programa contra as interfaces das seções 4.6 e 4.7 e só fecha (`npm run build` e `tsc`) depois de C2 e C3. A curadoria do CSV (sessão principal) corre desde já.

### 6.3 Tarefas

**T0 — Contratos e base** · `hdl:implementador` · antes de tudo

1. Criar `contrato.js` exatamente como na seção 4.1.
2. `contrato.test.mjs`:
   - `diaDeBrasilia(Date.parse('2026-12-15T02:59:59.999Z')) === '2026-12-14'` e `03:00:00.000Z` já é `'2026-12-15'`;
   - `proximaVirada(Date.parse('2026-12-15T12:00:00Z'))` = `2026-12-16T03:00:00Z`;
   - `diasEntre('2026-12-31', '2027-01-01') === 1` e `diasEntre('2028-02-28', '2028-03-01') === 2`;
   - `diaValido` recusa `'2026-02-30'`, `'2026-1-01'` e `20261215`;
   - `INICIO_MAXIMO === 22`; `numeroDoDesafio('2026-12-15', '2026-12-15') === 1`; `segundosDaEtapa(3) === 8`.
3. `cifra.js` (seção 4.4.4). Testes:
   - ida e volta;
   - chave errada lança, dados adulterados lançam e AAD diferente lança;
   - duas cifras do mesmo texto têm IV diferente;
   - `chaveValida`.
4. `validar-fila.js` (seção 4.4.3). Testes:
   - o exemplo passa em `parcial` e falha em `final`;
   - pelo menos 10 casos inválidos, um por regra.
5. `fila.gerada.js` com `export default null;` e um comentário que aponta para este plano.
6. `fila.exemplo.js` (seção 4.4.6).
7. `.gitignore`: acrescentar
   ```
   # Primeiro Acorde: a fila em texto puro nunca vai para o git (repositório público)
   scripts/jogos/primeiro-acorde/dados/*.csv
   !scripts/jogos/primeiro-acorde/dados/fila.exemplo.csv
   scripts/jogos/primeiro-acorde/dados/relatorio.md
   ```

**Pronto quando:** `npm test` e `npm run lint` passam; `git check-ignore scripts/jogos/primeiro-acorde/dados/fila.csv` confirma o arquivo ignorado; nenhum outro arquivo mudou.

**A — Servidor** · `hdl:implementador` com `/hdl-engenharia:desenvolvimento-api-rest` · depende de T0

1. `partida.js` (puro):
   - `lerPartida(hash | null)` → `{ hist, elim, res }`;
   - `etapaAtual(p)`;
   - `aplicarAcao(p, { acao, opcao }, correta: IdOpcao)` → `{ ok: true, partida, ultimaAcao } | { ok: false, codigo: 'partida_encerrada' | 'opcao_invalida' }`, com as regras de PA-D3;
   - `partidaPublica(p)`;
   - `montarRevelacao(desafio)`;
   - `montarComunidade([c1, c2, c4, c8, cx])`;
   - `montarEstado({ dia, numero, partida, desafio, contagens })` → `EstadoPartida`, sem `revelacao` nem `comunidade` antes do fim.
2. `fila.js`:
   - `prepararFila(modulo, env, agora)` → `{ inicio, fila, exemplo } | null`. Regras:
     - módulo `null`: fora de produção usa o exemplo; em produção, `null` e log;
     - cifrado sem chave: só na máquina do dev usa o exemplo; fora dela, `null` e log;
     - `validarModuloFila`, depois `decifrar` (falhou: "chave errada?"), depois `validarFila` em modo parcial;
     - `rascunho` em produção: `null`;
     - no exemplo, `inicio` vira `diaDeBrasilia(agora)`.
   - `carregarFila(env, agora)` guarda o resultado em memória; falha fica guardada por 60 s, como `carregarCatalogoServidor`.
   - `desafioDoDia(dados, dia)` → `{ tipo: 'sem_desafio', motivo, comecaEm } | { tipo: 'ativo', numero, desafio }`. Com `inicio` `null`, o motivo é `antes_do_inicio` e `comecaEm` é `null`.
3. `previa.js` (seção 4.5).
4. `rotas.js` do jogo: `SCRIPT_JOGADA` (seção 4.3, exato), `lerDesafio(ctx)`, `jogar(ctx)` (seção 4.2) e `ROTAS_PRIMEIRO_ACORDE`. A fila vem de `ctx.deps.filaPrimeiroAcorde` (via `prepararFila`) ou de `carregarFila`. `GET` lê partida e prévia em paralelo e só lê a contagem (`HMGET`) se a partida já acabou.
5. `api/_lib/jogos/rotas.js` (seção 4.2): mapa `JOGOS`, catálogo só para o Disco de Ouro, `ctx.deps` e limites `jogos-palpite`.
6. Testes: `primeiro-acorde-partida.test.mjs` (seção 7, item 2) e `primeiro-acorde.test.mjs` (itens 3 a 6), com o Redis falso reproduzindo `SCRIPT_JOGADA` e um `fetchFn` falso que separa Deezer e Turnstile pela URL.

**Pronto quando:**

- os testes da seção 7 (itens 2 a 6) passam;
- `api/_testes/jogos.test.mjs` passa sem mudança;
- `npm run lint` passa;
- nenhum arquivo novo na raiz de `api/` (continua com 11 funções);
- nenhuma resposta antes do fim contém `deezerId`, `capa`, `ano`, `linkDeezer` ou `opcaoCorreta` (teste automático).

**B — Script da fila** · `hdl:implementador` · depende de T0

1. `csv-fila.mjs` (puro): `ESTILOS`, `IDIOMAS`, `ORIGENS`; `lerLinhasFila(textoCsv)` → linhas tipadas com o número da linha; `validarLinhas(linhas, { modo, anoAtual })` → `{ erros, avisos }` (seção 4.4.1, regras sem rede).
2. `ordem.mjs`: `ordenarOpcoes` (seção 4.4.5).
3. `fila.mjs` (CLI), reaproveitando:
   - `lerCsv` de `scripts/jogos/disco-de-ouro/csv.mjs`;
   - `criarClienteDeezer`, `pontuar`, `faixaExplicita`, `temPrevia` e `capaDoAlbum` de `scripts/jogos/disco-de-ouro/deezer.mjs`;
   - `cifrar`/`decifrar`/`chaveValida`/`gerarChave` (T0) e `validarFila` (T0).

   Sem argumento, roda o modo final. Opções:

   | Opção | O que faz |
   |---|---|
   | `--rascunho` | Aceita `revisado=nao`, `deezer_id` vazio e menos de 30 dias; marca `rascunho: true` |
   | `--inicio=AAAA-MM-DD` | Sem ela, mantém o `inicio` do módulo atual, lido por `import()` com `?t=` |
   | `--csv=` | Padrão `scripts/jogos/primeiro-acorde/dados/fila.csv` |
   | `--saida=` | Padrão `api/_lib/jogos/primeiro-acorde/fila.gerada.js` |
   | `--relatorio=` | Padrão `scripts/jogos/primeiro-acorde/dados/relatorio.md` |
   | `--sem-distratores` | Não busca os distratores no Deezer |
   | `--forcar` | Libera a mudança de dia já publicado ou do `inicio` já passado (PA-D21). Não tem relação com a chave |
   | `--verificar` | Decifra a fila publicada e confere, no Deezer, prévia, `readable`, letra e países de cada dia de hoje em diante. Mostra a data do último dia. Sai com código 1 se houver problema ou se a fila acabar em 7 dias ou menos (ou já tiver acabado) |
   | `--ouvir=N` | Imprime uma URL nova da prévia do dia N com `#t=inicio,inicio+8` e a `anotacao` |
   | `--gerar-chave` | Gera uma chave nova e grava `PRIMEIRO_ACORDE_CHAVE=<chave>` no `.env.local` **sem mostrar o valor** no terminal (nem em log). Se a variável já existir no `.env.local`, recusa (não usa `--forcar`; para gerar outra, apague a linha). Imprime só: "Chave gravada em .env.local. Copie o valor para a Vercel (Production e Preview)." |

   Sem `PRIMEIRO_ACORDE_CHAVE` válida, o script recusa gravar. O relatório traz, por dia:
   - a data;
   - origem, idioma e estilo;
   - a resposta com o link do Deezer, o `deezer_id` e o `rank`;
   - a prévia ("vale cerca de 15 min, gerada às HH:MM") com `#t=inicio,inicio+8` e a anotação;
   - os distratores e os avisos.

   No fim, o relatório resume a contagem br/int, os anos e os estilos. **Nunca baixa áudio:** só lê metadados e imprime URLs.
4. `fila.exemplo.csv`: o cabeçalho da seção 4.4.1 e as 3 linhas do exemplo (seção 4.4.6), com `revisado=nao`.
5. `package.json`: `"jogos:primeiro-acorde": "node --env-file-if-exists=.env.local scripts/jogos/primeiro-acorde/fila.mjs"`.
6. `fila.test.mjs`, com Deezer falso como em `scripts/jogos/disco-de-ouro/catalogo.test.mjs`, cobre:
   - cada erro e cada aviso da seção 4.4.1;
   - geração cifrada que o T0 decifra e que passa em `validarFila`;
   - recusa sem chave;
   - `inicio` mantido;
   - dia publicado que mudou, recusado sem `--forcar`;
   - `ordenarOpcoes` determinística, diferente com outra chave e com a posição da certa uniforme (4.000 dias sintéticos, cada posição entre 22% e 28%).

**Pronto quando:** `npm test` passa e `npm run jogos:primeiro-acorde -- --csv=scripts/jogos/primeiro-acorde/dados/fila.exemplo.csv --rascunho --saida=<pasta temporária>/fila.js --relatorio=<pasta temporária>/rel.md` roda com rede e gera o relatório. O `fila.gerada.js` do repositório continua `null`.

**C1 — Telas e integração** · `hdl:implementador` · depende de T0; fecha depois de C2 e C3

1. `api.js`: `criarClienteApi(fetchFn)` → `{ desafio(), jogar(corpo) }` com `jogo=primeiro-acorde`. Erro vira `ErroApiPA(status, codigo, mensagem, corpo)`, para ler `estado` e `dia` dos 409. Rede fora: status 0.
2. `hooks.ts`: `useTrecho(url, inicio, volume)` sobre `criarTocadorTrecho`, com estado, progresso por `requestAnimationFrame` e limpeza.
3. `PrimeiroAcorde.tsx` e `telas/` (`TelaJogo.tsx`, `TelaFim.tsx`, `SemDesafio.tsx`), `ui.tsx` (`CreditosPrimeiroAcorde`, `Quadradinhos`, `GraficoComunidade`, `PainelSequencia`), `textos.js` e `primeiro-acorde.css` (seção 5).
4. Fluxo da primeira jogada sem sessão: guarda a jogada pendente, abre `Verificacao` e reenvia com o token. Cancelar descarta a pendente.
5. `Verificacao.tsx`: props opcionais `titulo` e `texto`, com os textos atuais do Disco de Ouro como padrão. O Disco de Ouro não muda.
6. `Jogos.tsx`, `registro.js`, `Hub.tsx`, `paginas.mjs` e o teste dele (seção 5, "Hub e páginas").

**Pronto quando:**

- `npm run lint`, `npx tsc -p tsconfig.app.json --noEmit`, `npm test` e `npm run build` passam;
- `dist/jogos/primeiro-acorde/index.html` existe depois do build;
- em `vercel dev` com o exemplo, uma partida completa funciona nos 4 caminhos: acertar em 1 s, pular até acertar em 8 s, errar 3 vezes e desistir;
- a 360 px de largura, sem rolagem horizontal.

**C2 — Tocador de trechos** · `hdl:implementador` · depende de T0

`audio/trecho.js` conforme a seção 4.6, com `audio/trecho.test.mjs` usando um `<audio>` falso (`currentTime`, `readyState`, `play` que resolve ou rejeita, eventos) e quadro e temporizador falsos. Casos:

- `tocar(1)` para quando `currentTime` passa de `inicio + 1 − 0,02`;
- engasgo (o `currentTime` parado) não encurta o trecho;
- o temporizador de segurança para com o quadro parado (aba em segundo plano);
- `NotAllowedError` vira `bloqueado`;
- falha de mídia vira `erro`/`midia`;
- sem `playing` em 10 s, vira `erro`/`rede`;
- um segundo `tocar` interrompe o primeiro e recomeça do `inicio`;
- `parar` volta ao `inicio`;
- `desbloquear` não troca o `src`.

**Pronto quando:** os testes passam; o tocador não usa `fetch` nem Web Audio.

**C3 — Sequência, compartilhar e ordem** · `hdl:implementador` · depende de T0

`sequencia.js`, `compartilhar.js` e `embaralhar-opcoes.js` conforme a seção 4.7, com testes. Casos:

- sequência que atravessa meses;
- hoje ainda não jogado mantém a sequência de ontem;
- `x` zera;
- dia pulado zera;
- registrar o mesmo dia duas vezes não muda nada;
- histórico corrompido vira vazio;
- poda em 400 dias mantém `melhor`;
- `quadradinhos` dos casos `['a']`, `['p', 'a']`, `['e', 'e', 'e']` e `['p', 'p', 'p', 'p']`;
- texto com `x` e com `2`;
- `compartilharTexto` com `share`, sem `share` (só a área de transferência) e com cancelamento;
- a mesma semente dá a mesma ordem; semente diferente muda a ordem.

**Pronto quando:** os testes passam; nenhum arquivo importa React.

**D1 — Documentação** · `hdl:redator` · pode começar junto com T0

- `api.yaml`: OpenAPI 3.1 das duas rotas, no estilo de `docs/jogos/api-disco-de-ouro.yaml`, a partir da seção 4.2.
- `curadoria.md`: critério (seção 4.4.1 e PA-D20); fontes aceitas para "as mais famosas" (rankings anuais de streaming e rádio, Pro-Música, listas anuais do Spotify, Billboard Year-End); como ouvir e ajustar o `inicio` com `--rascunho` e `--ouvir=N`; regra de não mudar dia publicado.
- `adr-002-primeiro-acorde.md`: decisões PA-D1, D4, D5, D9, D11; status "proposta" até a dúvida 1 ser respondida.
- `docs/jogos/README.md`: seção "Primeiro Acorde" com a variável `PRIMEIRO_ACORDE_CHAVE`, os comandos, a verificação semanal e o aviso de estender a fila antes do fim.

**Pronto quando:** o arquiteto revisa sem achado.

**D2 — Telas como construídas** · `hdl:redator` · depois de C1 · `telas.md` no formato de `docs/jogos/telas.md`; atualizar "Estado da construção" deste plano.

**E1 — Testes integrados** · `hdl:testador` · depois de A, B e C1

`api/_testes/primeiro-acorde-fluxos.test.mjs` passa pelo handler com o Redis falso:

- caminhos completos da seção 7, item 3;
- duas sessões no mesmo IP;
- duas jogadas simultâneas da mesma sessão (uma recebe 409);
- virada da meia-noite;
- antes do início e depois do fim;
- prévia indisponível;
- prévia com cache (uma chamada ao Deezer para várias requisições);
- limites `jogos-palpite` (429 com `Retry-After`; outra sessão no mesmo IP continua);
- cada resposta antes do fim varrida contra a lista proibida.

Depois, rodar `npm run lint`, `npm test`, `npx tsc -p tsconfig.app.json --noEmit` e `npm run build`.

**Pronto quando:** tudo passa e o relatório traz o resultado real.

**E2 — Roteiro manual** · sessão principal ou dev · `vercel dev` com o exemplo, Chrome no Android, Safari no iOS (com a chave de silêncio ligada) e desktop:

- 360 px;
- só teclado;
- leitor de tela (anúncio da etapa e do resultado);
- som bloqueado;
- rede caindo no meio;
- duas abas;
- recarregar no meio da partida;
- compartilhar no celular e copiar no desktop.

**E3 — Revisão** · `hdl:revisor` (diff contra este plano) e `hdl:seguranca` com `/hdl-operacao:lgpd-compliance`: cifra e chave, vazamento da resposta, cookie, Turnstile, chamada ao Deezer pelo servidor, aviso de privacidade.

**Dev** (nenhum agente faz push, PR, merge, deploy nem mexe em variável):

| Id | Tarefa | Quando |
|---|---|---|
| DEV1 | Responder a dúvida 1 | Antes de commitar qualquer fila real |
| DEV2 | Copiar o valor de `PRIMEIRO_ACORDE_CHAVE` do `.env.local` (gerado por `--gerar-chave`, sem aparecer no terminal) para a Vercel, em **Production e Preview** (Preview para testar na `staging`; pode ser retirada depois; Development não precisa, porque o local usa `.env.local`). Nunca colar a chave em documento, chat ou commit | Antes do deploy em produção. **Pendente** |
| DEV3 | (S1) Publicar a branch depois de A e abrir `/api/jogos/desafio?jogo=primeiro-acorde` na prévia da Vercel. Com o exemplo, `audio.url` precisa vir preenchido e tocar no navegador. Se vier `null`, aplicar o R2 antes de seguir | Logo depois de A. **Pendente** (depende de DEV2 para a fila real; com o exemplo já vale na Preview) |
| DEV4 | Fila real: **a fila de 30 dias já foi gerada cifrada** (estreia em 2026-12-04, curada e aprovada pelo dev). O dev copia a chave do `.env.local` para a Vercel (DEV2), ouve cada música com `--ouvir=N`, ajusta o `inicio` no CSV local e regenera a fila | Antes da release em produção. Em andamento |
| DEV5 | Release `chore(release): versão 1.15.0`; PR feature → `staging` → `main` | Depois de E |
| DEV6 | `--verificar` toda semana e na véspera do fim da fila; estender a fila antes do último dia | Depois do lançamento |

## 7. Testes que provam a entrega

1. **Dia de Brasília** (T0): virada às 03:00 UTC, mudança de mês, de ano e ano bissexto, `proximaVirada`, `numeroDoDesafio`.
2. **Máquina de estados** (A, puro):
   - todas as sequências possíveis de ações (acertar, errar com cada opção errada ainda disponível, pular), enumeradas por completo, terminam em até 4 ações;
   - o resultado é `ETAPAS[k]` quando acerta na etapa k e `x` sem acerto;
   - `elim` nunca contém a certa, e uma opção descartada é recusada;
   - depois do fim, tudo é recusado;
   - sobrar 1 opção dá `x`; pular na etapa de 8 s dá `desistiu` e `x`.
3. **Rotas** (A e E1):
   - acertar em 1 s;
   - `p`, `p`, `a` dá 4 s;
   - `e`, `p`, `e`, `a` dá 8 s;
   - `e`, `e`, `e` dá `x`;
   - `p`, `p`, `p`, `p` dá `x`;
   - cookie só nasce na primeira jogada, que exige Turnstile; as jogadas seguintes não pedem;
   - 409 para `etapa` antiga e para `dia` de ontem; 404 sem desafio.
4. **Sem vazamento** (A e E1): `JSON.stringify` de cada resposta antes do fim (GET, POST, erros 400 e 409) não contém o `deezerId`, a URL da capa, o ano, `deezer.com/track`, `opcaoCorreta` nem a palavra `correta`. As opções só têm `id`, `titulo` e `artista`. A ordem é a mesma para duas sessões.
5. **Prévia** (A): uma chamada ao Deezer para várias requisições; TTL do Redis = `min(600, exp − agora − 300)`; prévia indisponível dá `audio: null` sem derrubar a rota; falha guardada por 60 s.
6. **Limites e ambiente** (A e E1):
   - 429 com `Retry-After` por sessão e por IP sem sessão; outra sessão no mesmo IP continua;
   - produção sem chave ou com rascunho dá `sem_desafio`/`indisponivel`;
   - prévia com fila vazia usa o exemplo; produção com fila vazia não usa;
   - o Primeiro Acorde funciona com o catálogo do Disco de Ouro quebrado.
7. **Fila e CSV** (T0 e B): `validarModuloFila`, `validarFila`, cada regra do CSV, cifra de ida e volta, ordem estável e uniforme.
8. **Cliente** (C2 e C3): tocador, sequência, compartilhar, ordem no aparelho; `paginas.test.mjs` com 4 rotas.
9. **Manual** (E2): roteiro da seção 6.3.

## 8. Critérios de aceite

- [ ] O hub `/jogos/` mostra o Primeiro Acorde, e `/jogos/primeiro-acorde/` abre direto, com barra no fim (`dist/jogos/primeiro-acorde/index.html`).
- [ ] Todo mundo vê o mesmo desafio no mesmo dia, e o desafio troca à meia-noite de Brasília.
- [ ] Os trechos tocam 1, 2, 4 e 8 s a partir do `inicio` da música, podem ser repetidos e param no tempo (erro ≤ 30 ms), também no iPhone com a chave de silêncio ligada.
- [ ] Antes do fim, nenhuma resposta da API identifica a música.
- [ ] Uma partida por sessão por dia; duplo clique não pula duas etapas; duas abas ficam coerentes.
- [ ] A primeira jogada sem sessão passa pelo Turnstile; quem já tem o cookie dos jogos não passa de novo.
- [ ] No fim: revelação com "Ouvir no Deezer", gráfico da comunidade, sequência e compartilhar sem spoiler.
- [ ] Antes do início ou depois do último dia: "sem desafio", sem erro.
- [ ] A fila não aparece em texto puro no repositório, no `public/` nem no bundle (procurar no `dist/` um título da fila real não acha nada).
- [ ] 360 px sem rolagem horizontal; teclado e leitor de tela funcionam; foco e `aria-live` conforme a seção 5.
- [ ] O aviso de privacidade do jogo descreve o que é guardado e por quanto tempo.
- [ ] `npm run lint`, `npm test`, `npx tsc -p tsconfig.app.json --noEmit` e `npm run build` passam; o site continua com 11 funções.

## 9. Riscos

| # | Risco | Impacto | Como reduzir |
|---|---|---|---|
| R1 | Repositório público expõe a fila | Respostas dos 30 dias públicas no GitHub (inclusive no histórico, para sempre) | Fila cifrada (PA-D9); CSV e relatório no `.gitignore` desde T0; **dúvida 1** |
| R2 | A API do Deezer recusar a função da Vercel (IPs de datacenter, região `iad1`) ou responder sem prévia por causa do país | Jogo sem som | Teste S1 (DEV3) logo depois de A. O script exige faixa disponível em `BR` e `US`. Reservas: região `gru1` na Vercel, ou um Worker gratuito do Cloudflare para buscar a URL (serviço novo: precisa do "sim" do dev) |
| R3 | Termos do Deezer (mesmo R1 do Disco de Ouro): player próprio e jogo num site de empresa; agora com chamada do servidor | Pedido de retirada | Decisão já tomada pelo dev no Disco de Ouro; nada de áudio guardado; crédito e link no fim; sem marca no compartilhamento (PA-D14) |
| R4 | Trapaça técnica: abrir a URL da prévia e ouvir os 30 s, usar ferramentas externas (apps de reconhecimento de música e consultas à API pública do Deezer) ou limpar o cookie e jogar de novo | Resultado próprio inflado; gráfico do dia um pouco distorcido | **Aceito pelo dev (2026-12-04)**: jogo casual, e quem trapaceia só estraga a própria partida. A URL da prévia não traz título nem artista, mas isso não impede a identificação por ferramentas externas. Cada sessão nova passa pelo Turnstile; limites por IP |
| R5 | A faixa do dia perde a prévia ou sai do Deezer | Desafio do dia sem som | `--verificar` semanal e na véspera; trocar só dias futuros (PA-D21) |
| R6 | A fila acaba | "Sem desafio" todo dia | Aviso no relatório e no `--verificar` com 7 dias de antecedência; DEV6 |
| R7 | Custo do Upstash: ~55 a 65 comandos por pessoa e dia (corrigido em 2026-12-04; o plano estimou 30 sem contar os `redis.call` dentro do `EVAL`), na mesma instância do CMS e do Caderno | Com 1.000 pessoas por dia, ~1,7 a 2 milhões de comandos por mês, bem acima do plano grátis | Memória antes do Redis no cache da prévia; GET sem sessão não lê partida; plano do Upstash ainda pendente (T0.1 do Disco de Ouro) |
| R8 | Chave perdida ou trocada | O servidor não decifra a fila e mostra "indisponível" | A chave fica na Vercel e no `.env.local`; regerar a partir do CSV com a chave nova. O servidor registra "chave errada?" no log. **Chave vazada:** além de trocar a chave, trocar as músicas dos dias futuros (as cópias cifradas antigas ficam no histórico do repositório) |
| R9 | Mudar `inicio` ou um dia que já foi ao ar | Numeração e partidas quebradas | O script recusa sem `--forcar` (PA-D21) |
| R10 | Spoiler entre amigos ("é a terceira") | Graça do jogo | Ordem embaralhada por aparelho (PA-D6) |

## 10. Dúvidas

**Precisam do dev (mudam o que será construído ou publicado):**

1. **Repositório público.** Como guardar a fila? **Respondida em 2026-12-04: (a), fila cifrada.**
   - **(a) Recomendada, e o plano já segue:** fila cifrada no repositório, chave na Vercel, CSV fora do git.
   - **(b)** Tornar o repositório privado: a fila iria em texto puro e o CSV poderia ser versionado. Descartada.
   - **(c)** Aceitar a fila pública.

   A construção não esperou a resposta: o servidor lê os dois formatos. Com a opção (a) confirmada, o script não tem `--aberto` (PA-D23). O CSV só existe na máquina do dev (a pasta está no OneDrive, que guarda uma cópia) e a pasta `dados/` é ignorada pelo git, menos `fila.exemplo.csv`.
2. **Deezer pela Vercel (R2).** Não é pergunta, é verificação do dev (DEV3). Se falhar, a escolha entre região `gru1` e Worker do Cloudflare volta ao dev.

**Decididas aqui (o dev pode mudar):**

- Texto compartilhado sem link do site (PA-D14, coerente com D23). Se o dev quiser o link, muda uma linha em `compartilhar.js`.
- Sem imagem de compartilhamento nesta versão (PA-D13).
- Primeira jogada inclui "Pular": também pede Turnstile, porque também grava estado (PA-D7).
- O Primeiro Acorde aparece depois do Disco de Ouro no hub.
- Partida guardada por 2 dias; contagens sem validade (PA-D15).
- Cookie válido vale como sessão verificada; o Disco de Ouro não muda (PA-D7).
- O widget do Turnstile continua o mesmo ("Disco de Ouro", mesmos hosts). Renomear para "Jogos" no Cloudflare é opcional e só do dev.

## 11. Versão

**Minor: 1.15.0.** Jogo novo, rotas novas na função existente, nenhum contrato quebrado. O commit `chore(release): versão 1.15.0` é do dev, no fluxo feature → `staging` → `main`.
