# Plano — Base dos jogos diários

Planejamento de 2026-12-04, revisto no mesmo dia com as respostas do dev · branch `feature/base-jogos-diarios` (a partir da `main` 1.15.0) · produto `site-hdl` · **sem bump de versão neste PR** (D-33) · ADR: [../adr-003-motor-desafio-diario.md](../adr-003-motor-desafio-diario.md) · planos anteriores: [Disco de Ouro](../PLANO.md) (D1–D32) e [Primeiro Acorde](../primeiro-acorde/PLANO.md) (PA-D1 a PA-D23), que continuam valendo.

As decisões deste plano têm o formato **D-01** (hífen e dois dígitos), para não confundir com as D1–D32 do Disco de Ouro.

**Sigilo:** este documento não traz, e nenhum documento dos jogos diários pode trazer, resposta, palavra secreta, grupo, preço, município, artigo ou item de fila real (D-28).

## Estado da construção

| Fase | Situação |
|---|---|
| Plano e ADR-003 | Feito em 2026-12-04; revisto com as 7 respostas do dev no mesmo dia (seção 11) |
| T1 a T7 — contratos, servidor, resultado, cliente, casca, scripts, motor, registro e handler | Feitas, com as correções das revisões de código e de segurança |
| T8 — testes de integração, consistência e orçamento | Feita |
| T9 — documentação | Feita (README, `api.yaml`, 8 vagas, PA-D25), atualizada com as correções das revisões |
| T10 e T11 — verificação final e revisão | Feitas; as correções estão no código e nesta documentação (D-09, D-15, D-17, D-19 e seção 4.6) |
| DEV2 a DEV6 | Pendentes (do dev); DEV6 troca as estimativas da seção 9 por números reais |

## 1. Entendimento

O site vai ganhar 8 jogos diários, todos na função única `api/jogos/[rota].js`. Este PR não traz nenhum jogo. Ele cria a base para que cada um dos 8 PRs seguintes só crie e edite arquivos da própria pasta, sem conflito entre eles.

**Desenho decidido pelo dev:** o desafio de hoje vai inteiro para o aparelho, e o jogo roda no cliente. O servidor faz só três coisas:

- entrega o conteúdo do dia, sem Redis e com cache da CDN até a virada;
- recebe o resultado final, um envio por partida, que ele refaz com as mesmas regras do cliente e conta uma vez por sessão e dia;
- serve a distribuição da comunidade, com cache da CDN.

Os dias futuros continuam cifrados e nunca saem do servidor antes do dia. O Upstash é o plano grátis, no mesmo banco do CMS e do Caderno, e por isso a meta é de **no máximo 4 comandos por partida**.

A base também traz:

- a chave única `JOGOS_CHAVE_FILAS`, com rótulo por jogo, e a semente secreta dos jogos gerados;
- a estreia conjunta, com modo de ensaio na staging;
- o registro com vagas pré-declaradas;
- o hub em 4 grupos.

O Primeiro Acorde e o Disco de Ouro não mudam.

## 2. Decisões

| # | Decisão | Origem | Por quê |
|---|---|---|---|
| D-01 | O motor fica em pastas novas: `api/_lib/jogos/diario/` (servidor) e `src/jogos/diario/` (contrato comum, dia de Brasília, regras de apoio e peças do cliente). O Disco de Ouro não muda | Este plano | O motor não depende de nenhum jogo |
| D-02 | O PA **não muda de comportamento**. Ele passa a usar só peças-folha do motor, por reexportação: funções do dia (`contrato.js` reexporta de `src/jogos/diario/dia.js`), cifra (`primeiro-acorde/cifra.js` vira invólucro com o AAD do PA como padrão), `validarModuloFila` (`validar-fila.js` reexporta) e `compartilharTexto`. Rotas, partida, `SCRIPT_JOGADA`, fila, chaves do Redis, limites e telas do PA ficam como estão. Os testes do PA, do Disco de Ouro e de `paginas.test.mjs` não mudam nenhuma asserção | Dev ("o PA não muda") + este plano | O PA estreou hoje; reexportar não muda nada que ele faça |
| D-03 | **Vagas pré-declaradas.** Os 8 slugs, siglas, grupos e ícones entram neste PR (seção 4.2), com esqueletos na pasta de cada jogo: `src/jogos/<slug>/meta.js` (`pronto: false`), `src/jogos/<slug>/Jogo.tsx` (componente vazio), `src/jogos/<slug>/regras.js` (`export const REGRAS = null`), `api/_lib/jogos/<slug>/jogo.js` (`export default null`) e `docs/jogos/<slug>/README.md`. Os registros importam as vagas de forma estática. O PR de um jogo só cria e edita arquivos das próprias pastas, mais os testes com o nome do jogo | Pedido; alternativa escolhida aqui | Sem arquivo compartilhado não há conflito. Import estático é rastreado pelo @vercel/nft e funciona no Vite, nos scripts Node e nos testes. Descoberta automática e registro gerado foram descartados ([ADR-003](../adr-003-motor-desafio-diario.md)) |
| D-04 | No servidor, só `import` estático ou `import()` com **texto literal**, nunca caminho montado. Dado do servidor (fila cifrada, dicionário da Colmeia) é módulo JS gerado na pasta do jogo; o que pesa é carregado com `import()` literal dentro do próprio jogo. Sem leitura de arquivo em tempo de execução. Dado **público** grande que o aparelho precisa (municípios do Rumo Certo, vocabulário do Termômetro) entra no pedaço JS do jogo, por `import()` de um JSON gerado, e é cacheado pela regra de `/assets/` (D-31). Nenhum jogo edita o `vercel.json` | Este plano | É o padrão que já funciona com o `fila.gerada.js` do PA. Um teste-guarda (T8) recusa `import()` não literal e `readFileSync` nas pastas dos jogos diários |
| D-05 | Siglas por jogo, usadas nas chaves do Redis (`{prefixo}:<sigla>:…`), no aparelho (`hdl-jogos:<sigla>:…`) e como prefixo do CSS: `pn` Panelinhas, `em` Emojionário, `qc` Quanto Custava?, `rc` Rumo Certo, `cr` Coroas, `tp` Tarja Preta, `cm` Colmeia, `tm` Termômetro | Este plano | Mesmo padrão de `ddo` e `pa` |
| D-06 | **Chave única** `JOGOS_CHAVE_FILAS` cifra as 6 filas novas (AES-256-GCM, AAD `<slug>:fila:v1`). O módulo de fila v1 dos jogos novos traz o campo `jogo`. Sem a chave: produção e prévia, `indisponivel`; máquina do dev, fila de exemplo. O PA continua com `PRIMEIRO_ACORDE_CHAVE` | Dev | O AAD amarra cada fila ao seu jogo |
| D-07 | **Semente secreta** dos jogos gerados (Coroas, Colmeia): `HMAC-SHA256(HKDF-SHA256(JOGOS_CHAVE_FILAS, info = "hdl-jogos:semente:<slug>:<real\|ensaio>:v1"), "<dia>")`, 32 bytes. O ensaio e a máquina do dev sem chave usam uma chave de ensaio pública e fixa; a produção nunca. O gerador é versionado: cada versão tem `desde` (AAAA-MM-DD), e uma mudança só vale de um dia futuro em diante | **Dev (resposta 3)** | Sem a chave ninguém calcula tabuleiros futuros. A HKDF separa os usos e os jogos. A versão impede que uma correção troque o tabuleiro de hoje |
| D-08 | **Estreia conjunta.** `ESTREIA_DIARIOS` em `src/jogos/diario/estreia.js` (AAAA-MM-DD ou `null`); só o PR de release 1.17.0 define a data. Número do desafio = dias desde a estreia + 1. **Revisão de 2026-12-06 (dev):** cada jogo estreia no dia em que chega à `main`; os 6 primeiros estrearam juntos em `ESTREIA_DIARIOS = '2026-12-06'`, e os demais trazem data própria, gravada pelo PR de release do jogo: fila, `inicio` do módulo; gerado, `conteudo.inicio` na definição; hub, `inicio` do `meta.js` da vaga. Data própria vence a conjunta; sem ela, vale `ESTREIA_DIARIOS` | Dev | Uma linha, revisável no PR, lida pelo servidor e pelo hub. A virada para o dia 1 acontece sozinha à meia-noite de Brasília |
| D-09 | **Modo ensaio.** Na prévia da Vercel e na máquina do dev, antes da estreia (ou sem data), o servidor entrega o conteúdo de ensaio: a fila de exemplo pública do jogo (o número gira pelos dias do exemplo) ou o tabuleiro da semente de ensaio. A resposta traz `ensaio: { conteudo, filaReal, dias }`, com a situação da fila real (`ok`, `sem_chave`, `invalida`, `ausente`, `nao_se_aplica`) e quantos dias ela tem, sem conteúdo. A tela mostra o selo "Ensaio". Produção nunca entra em ensaio: só `development` vale máquina do dev e só `preview` vale prévia; `VERCEL_ENV` ausente, vazio ou desconhecido vale produção (falha fechada) | **Dev (resposta 4)** | O dev testa a mecânica sem ver resposta real e sabe se a fila real e a chave funcionam na staging |
| D-10 | **Hub antes da estreia:** em produção, os 8 jogos ficam fora do hub até o início de cada um (`inicio` do `meta.js`, senão `ESTREIA_DIARIOS`; pelo relógio do aparelho; quem garante é o servidor, D-08). Na prévia e na máquina do dev aparecem com o selo "Ensaio". O cliente detecta o ambiente por `import.meta.env.DEV` e `VITE_VERCEL_ENV`; sem `VITE_VERCEL_ENV` num build de produção, trata como produção | **Dev (resposta 4)** | Se a staging for promovida à `main` no meio das ondas, nada aparece antes da hora |
| D-11 | **Partida no aparelho.** O conteúdo de hoje vai inteiro para o aparelho. As regras de cada jogo são **funções puras** em `src/jogos/<slug>/regras.js`, no formato `RegrasJogoDiario` (seção 4.2), usadas pelo cliente para jogar e pelo servidor para refazer a partida. O estado fica no `localStorage` (`hdl-jogos:<sigla>:partida`, só o dia corrente), sem partida no Redis. Não há `palpite` por jogada, compare-and-set nem limite por jogada nos jogos novos. Partidas em aparelhos diferentes não se sincronizam | **Dev (resposta 1)** | Corta quase todo o Redis e as invocações. Risco aceito pelo dev: trapaça com o desafio de hoje. Dias futuros continuam só no servidor |
| D-12 | **Três rotas por jogo diário:** `GET desafio` (conteúdo do dia, público, sem Redis, sem sessão, CDN até a virada), `POST resultado` (um por partida, D-14 e D-15) e `GET comunidade` (distribuição, CDN, D-16). Contrato na seção 4.6 | **Dev (respostas 1 e 2)** | Todo o resto acontece no aparelho |
| D-13 | **Cache sem erro de dia.** O `dia` vai sempre na URL (`?jogo=<slug>&dia=AAAA-MM-DD`). O servidor só entrega o dia de hoje pelo relógio dele; outro dia, inclusive o de amanhã, recebe 409 `dia_diferente` com o dia certo e `no-store`. A resposta boa leva `s-maxage` igual aos segundos inteiros que faltam para a virada **menos 1**; com menos de 1 segundo, `no-store`. Sem `stale-while-revalidate`. O aparelho calcula o dia pelo próprio relógio e corrige pelo 409 (uma requisição a mais só para quem está com o relógio errado perto da meia-noite) | **Dev (resposta 2)** | A CDN só guarda o conteúdo de um dia na URL desse dia, e a entrada vence antes da meia-noite. O servidor nunca produz o dia de amanhã antes da hora. Assim o cache não serve amanhã antes da meia-noite nem ontem depois dela |
| D-14 | **Resultado verificável.** O aparelho manda o **registro das jogadas** da partida, e o servidor o refaz com as mesmas regras puras (`refazerPartida`, seção 4.4) e calcula o código do resultado; ele não aceita um resultado declarado. Onde não há o que refazer, valem limites de plausibilidade nas próprias regras: no Coroas, tempo mínimo por tamanho do tabuleiro e máximo de 24 h; em geral, contagens não negativas e no máximo `maxJogadas`. `dia` aceito: hoje ou ontem (para quem passou da meia-noite jogando). Corpo de até 16 KB nesta rota. Registro inválido: 400 `resultado_invalido`, sem tocar no Redis | Dev (plausibilidade, decisão técnica do arquiteto) | A distribuição da comunidade reflete partidas possíveis. O único atalho que sobra é a trapaça com o desafio de hoje, risco aceito pelo dev. As jogadas não são guardadas no servidor |
| D-15 | **`SCRIPT_RESULTADO_DIARIO`** (seção 4.5): `SET NX EX` da marca "esta sessão já mandou o resultado deste dia" e `HINCRBY` na distribuição. São 3 comandos no Upstash (2 se o resultado já tinha sido mandado e a repetição caiu em outra instância da função; 0 se caiu na mesma instância, onde uma memória curta dos pares sessão, jogo e dia responde `registrado: false` sem chamar o Redis). A marca vale 2 dias, guarda só `'1'` (nem o resultado nem as jogadas) e não identifica ninguém | **Dev (resposta 2: "1 EVAL enxuto")** | Um resultado por sessão e dia, atômico |
| D-16 | **Comunidade.** `GET comunidade` lê a distribuição (`HGETALL`, 1 comando) só quando a CDN não tem a resposta. Cache de **300 s** na CDN; o dev sugeriu 60 s como exemplo, mas com 300 s o teto de leituras cai de 345 mil para 69 mil comandos por mês com os 8 jogos (seção 9). A resposta traz `atualizadoEm`; se ela for anterior ao envio do resultado, o aparelho soma o próprio resultado à contagem que mostra. O aparelho também calcula o próprio percentil (faixas). Dois tipos: `categorias` e `faixas` (histograma) | Dev (resposta 2) + decisão técnica | A pessoa vê o próprio resultado na hora, sem comando a mais no envio. O tempo de cache pode voltar a 60 s num valor só (`CACHE_COMUNIDADE_S`) |
| D-17 | **Limite sem Redis.** O `POST resultado` usa um limitador em memória por instância da função, por sessão e por IP, como melhor esforço; o `GET comunidade` tem limite em memória por IP (120 por 60 s; estourou, 429 `limite` sem comando). Um limitador só serve os 8 jogos (as regras são compartilhadas). `GET desafio` não tem limite: a CDN responde. **URL canônica exata** nos dois GET: caminho `/api/jogos/<rota>` e query crua `jogo=<slug>&dia=AAAA-MM-DD`, nessa ordem, sem `%`, sem chave repetida e sem barra no fim; só o `rota=<rota>` que a Vercel acrescenta pela rota dinâmica é tolerado. Qualquer outra forma recebe 400 `parametro_invalido`, porque teria outra chave de cache na CDN com o mesmo conteúdo. Turnstile e sessão não usam Redis | **Dev (resposta 2: limite incluído na meta)** | Cada `INCR` de limite custaria tanto quanto o próprio resultado |
| D-18 | **Meta de comandos: no máximo 4 por partida.** São 3 do envio do resultado e até 1 da comunidade quando o cache não responde. Turnstile, sessão, limite e desafio custam 0. Um teste (T8) conta os comandos do Redis falso e falha se passar da meta | **Dev (resposta 2)** | Requisito do plano grátis |
| D-19 | **Sessão e Turnstile:** mesma sessão dos jogos (cookie `hdl_jogos`). O aparelho manda o resultado **primeiro sem token**; quem já tem o cookie (deste jogo ou de outro) nunca vê o Turnstile. Só o 403 `verificacao_necessaria` (campo `codigo`; não gasta comando) abre o Turnstile **no fim da partida**, e o envio é refeito com o token (que só vale 5 minutos). A marca local `hdl-jogos:verificado` é só um indício e some quando o servidor pede a verificação. Envio que falhou por rede ou por erro do servidor fica pendente no aparelho e é tentado de novo na próxima abertura; 409 `dia_diferente`, 400 (`corpo_invalido`, `resultado_invalido`) e 413 descartam o envio pendente | PA-D7 + este plano | Quem já jogou qualquer jogo não vê o Turnstile de novo |
| D-20 | **Pausa por jogo:** variável `JOGOS_PAUSADOS` (slugs separados por vírgula, sem segredo). O jogo pausado responde `sem_desafio` com motivo `pausado` e 503 `indisponivel` no resultado. Vale a partir do próximo deploy | Este plano | Freio se um jogo ameaçar a cota do Upstash ou tiver defeito de conteúdo |
| D-21 | **Cliente comum** em `src/jogos/diario/`: casca `CascaDiaria.tsx` (carga com correção de dia, partida local, fim, envio único, Turnstile, comunidade, sequência, compartilhar, contagem até a virada), hooks, cliente da API, `refazerPartida`, sequência, compartilhar, comunidade, textos comuns e `diario.css` (prefixo `jd-`). Cada jogo tem CSS próprio com a sigla como prefixo | Este plano | Cada jogo só desenha o tabuleiro e a revelação e escreve as regras puras |
| D-22 | **Hub em 4 grupos**, nesta ordem: **Música** (Disco de Ouro, Primeiro Acorde), **Palavras** (Panelinhas, Colmeia, Termômetro, Tarja Preta), **Brasil e cultura** (Quanto Custava?, Rumo Certo, Emojionário) e **Lógica** (Coroas), com os ícones da seção 4.2. O selo "Jogado hoje" vem do histórico do aparelho, sem chamar a API. Grupo sem jogo visível não aparece | **Dev (resposta 5)** | — |
| D-23 | **Páginas estáticas.** `PAGINAS_JOGOS` (as 4 rotas atuais) não muda. `PAGINAS_DIARIAS` sai do registro, só para as vagas prontas | Este plano | Mantém a asserção de `paginas.test.mjs` |
| D-24 | Créditos e aviso de privacidade dos jogos diários ficam **dentro da casca** (prop `creditos`), não no rodapé do `Layout` | Este plano | O rodapé é escolhido em `Jogos.tsx`, que é compartilhado |
| D-25 | **Scripts:** um despachante, `npm run jogos:fila -- <slug> [opções]` (`scripts/jogos/fila.mjs`), carrega `scripts/jogos/<slug>/fila.mjs`, que exporta `executar(argv, deps)`. Também atende `primeiro-acorde`. `--gerar-chave` grava `JOGOS_CHAVE_FILAS` no `.env.local` sem mostrar o valor. `--verificar-todas` mostra quantos dias restam em cada fila. A base comum (`scripts/jogos/fila-base.mjs`) faz CSV, cifra, módulo, proteção de dia publicado e relatório. **A saída do terminal nunca mostra conteúdo** | Pedido + este plano | Uma entrada no `package.json` para sempre; o dev roda os comandos sem ver respostas |
| D-26 | **`.gitignore` genérico:** `scripts/jogos/*/dados/*` e `scripts/jogos/*/fontes/` fora do git, com exceção para `*.exemplo.*` e para `scripts/jogos/disco-de-ouro/dados/*` (público e já versionado). Substitui as duas linhas do PA | Pedido | Jogo novo não edita o `.gitignore` |
| D-27 | **Documentação sem conflito:** o README dos jogos ganha a seção "Jogos diários", com o índice dos 8 já preenchido e links para `docs/jogos/<slug>/`. Cada jogo documenta tudo na própria pasta. ADRs reservadas: 004 Panelinhas, 005 Emojionário, 006 Quanto Custava?, 007 Rumo Certo, 008 Coroas, 009 Tarja Preta, 010 Colmeia, 011 Termômetro | Pedido | Nenhum PR de jogo edita o README nem disputa número de ADR |
| D-28 | **Sigilo do conteúdo:** dias futuros só cifrados e só no servidor. O conteúdo de hoje vai ao aparelho (D-11). Nada de resposta em texto puro no git, no PR, em commit, em documento, na saída de script ou em relatório de agente para o dev. A fila de exemplo é pública e nunca repete item da real. O código do navegador nunca importa `api/` nem a fila (teste-guarda). A curadoria é feita por agentes, e **dois agentes revisam**; ninguém relata conteúdo ao dev | Dev | O dev quer jogar sem saber as respostas e o repositório é público |
| D-29 | **Mudança no motor durante as ondas** vai num PR próprio de correção para a `staging`, nunca dentro do PR de um jogo. Os PRs dos jogos partem da `staging` depois do merge desta base | Este plano | Mantém os 8 PRs independentes |
| D-30 | **Compartilhar com link:** o texto de cada jogo diário termina com `https://www.hdlsolucoes.dev.br/jogos/<slug>/` (`linkDoJogo`), sem spoiler. Domínio conferido em 2026-12-04: `hdlsolucoes.dev.br` responde 308 para `https://www.hdlsolucoes.dev.br/`, e `urlDoSite` do CMS usa o mesmo endereço. O `SITE_PADRAO` antigo de scripts do Caderno (`hdl-solucoes-mu.vercel.app`) fica fora deste PR | **Dev (resposta 6)** | — |
| D-31 | **Cache longo dos arquivos com hash:** regra nova no `vercel.json`, `/assets/(.*)` com `Cache-Control: public, max-age=31536000, immutable`. O Vite põe o hash no nome. É a única mudança no `vercel.json`, feita neste PR | Este plano (cota da Vercel, seção 9) | Sem ela, cada abertura de página revalida JS e CSS no servidor, e cada revalidação conta como requisição de CDN no plano Hobby |
| D-32 | **Tamanho do desafio:** a resposta do `GET desafio` fica em até 100 KB comprimidos; acima disso, o plano do jogo justifica | Este plano | Banda do Hobby e celular |
| D-33 | **Versão:** sem bump neste PR nem nos 8 PRs dos jogos. O PR de release faz `chore(release): versão 1.17.0` (minor) e define `ESTREIA_DIARIOS` | Dev | Funcionalidade nova, sem quebra de contrato |

## 3. Arquitetura e impacto

```mermaid
flowchart LR
  subgraph NAV["Navegador"]
    HUB["/jogos/ · hub em 4 grupos"] --> CASCA["/jogos/&lt;slug&gt;/<br/>CascaDiaria + Jogo.tsx"]
    CASCA --> REG["src/jogos/&lt;slug&gt;/regras.js<br/>(puras: jogo roda aqui)"]
    CASCA --> LS[("localStorage<br/>partida, histórico, verificado")]
  end
  CASCA -->|"GET desafio?dia (s-maxage até a virada)"| CDN["CDN da Vercel (gru1)"]
  CASCA -->|"GET comunidade?dia (s-maxage 300)"| CDN
  CDN --> FN
  CASCA -->|"POST resultado (registro das jogadas)"| FN
  subgraph FN["Função única api/jogos/[rota].js"]
    MOT["diario/motor.js"] --> CONT["diario/conteudo.js<br/>fila cifrada · semente · ensaio · estreia"]
    MOT --> REF["refazerPartida + regras.js do jogo"]
    MOT --> RES["diario/resultado.js<br/>SCRIPT_RESULTADO_DIARIO"]
  end
  RES --> REDIS[("Upstash (grátis, mesmo banco do CMS e do Caderno)<br/>&lt;sigla&gt;:r · &lt;sigla&gt;:c")]
  MOT -->|"1º resultado sem sessão"| TS["Cloudflare Turnstile"]
```

| Área | O que muda |
|---|---|
| Dados | Nada no Redis até um jogo ficar pronto. Por jogo: `{prefixo}:<sigla>:r:{dia}:{sid}` (marca, 2 dias) e `{prefixo}:<sigla>:c:{dia}` (distribuição sem `sid`, sem validade). Nenhuma partida no Redis. No aparelho: `hdl-jogos:<sigla>:partida`, `:historico`, `:semente` e a marca comum `hdl-jogos:verificado` |
| Contratos | Novos: `src/jogos/diario/contrato.js`, `dia.js` (o PA reexporta) e `estreia.js`. `api/_lib/jogos/rotas.js`: os diários prontos entram no mapa `JOGOS`, e cada rota pode declarar `usaRedis: false`, `precisaSegredo: false`, `limiteMemoria`, `limiteCorpo` e cabeçalhos de cache. API comum: `desafio`, `resultado` e `comunidade`. Módulo de fila v1 com `jogo`. Disco de Ouro e PA sem mudança de contrato |
| Segurança e LGPD | Variável nova `JOGOS_CHAVE_FILAS` (segredo, Production e Preview); sementes por HKDF; ensaio nunca em produção. O conteúdo de hoje é público por decisão do dev; o servidor recusa outro dia. O registro de jogadas é usado para refazer a partida e descartado, sem gravação. Aviso de privacidade comum |
| Outros produtos | Mesmo Upstash do CMS e do Caderno, no plano grátis (seção 9). Mesmas cotas do Hobby para o site inteiro (seção 9). A regra de cache de `/assets/` (D-31) vale para o site todo e só ajuda |
| Publicação | Continua com 11 funções; `vercel.json` ganha só a regra de `/assets/`; `package.json` ganha só `jogos:fila`. Variáveis novas: `JOGOS_CHAVE_FILAS` e, opcional, `JOGOS_PAUSADOS` |

## 4. Contratos

Só o arquiteto muda os contratos; cada mudança vira linha nova na tabela de decisões.

### 4.1 Dia de Brasília — `src/jogos/diario/dia.js`

Conteúdo movido **sem mudança** de `src/jogos/primeiro-acorde/contrato.js`: `FUSO_BRASILIA_MIN`, `RE_DIA`, `diaValido`, `diaDeBrasilia`, `somarDias`, `diasEntre`, `proximaVirada` e `numeroDoDesafio`, com as constantes internas `MINUTO_MS` e `DIA_MS`. O `contrato.js` do PA passa a ter:

```js
export {
  FUSO_BRASILIA_MIN, RE_DIA, diaValido, diaDeBrasilia, somarDias, diasEntre, proximaVirada, numeroDoDesafio,
} from '../diario/dia.js';
```

Ele continua com `segundosDaEtapa` e todas as outras constantes e tipos. O `contrato.test.mjs` do PA passa sem mudança.

### 4.2 Contrato comum — `src/jogos/diario/contrato.js` (T1 cria com este conteúdo)

```js
// @ts-check
// Contrato comum dos jogos diários (docs/jogos/diario/PLANO.md, seção 4.2).
// Usado pelas telas e regras (src/jogos/<slug>/), pela API (api/_lib/jogos/) e pelos scripts das filas.
// Vai para o navegador: nunca importe aqui nada de api/, fila, semente ou chave.
// Mudança aqui é mudança de contrato: só o arquiteto altera, e registra no PLANO.

/** Vagas dos jogos diários (D-03, D-05): slug → sigla, na ordem das ondas. */
export const JOGOS_DIARIOS = Object.freeze({
  panelinhas: 'pn',
  emojionario: 'em',
  'quanto-custava': 'qc',
  'rumo-certo': 'rc',
  coroas: 'cr',
  'tarja-preta': 'tp',
  colmeia: 'cm',
  termometro: 'tm',
});
export const SLUGS_DIARIOS = Object.freeze(Object.keys(JOGOS_DIARIOS));

/** Grupos do hub, na ordem em que aparecem (D-22). */
export const GRUPOS = Object.freeze([
  Object.freeze({ id: 'musica', titulo: 'Música' }),
  Object.freeze({ id: 'palavras', titulo: 'Palavras' }),
  Object.freeze({ id: 'brasil', titulo: 'Brasil e cultura' }),
  Object.freeze({ id: 'logica', titulo: 'Lógica' }),
]);

/** Endereço de produção (D-30; conferido em 2026-12-04: o domínio sem www redireciona para este). */
export const URL_SITE = 'https://www.hdlsolucoes.dev.br';
export const URL_API = '/api/jogos';
export const ROTAS_API = Object.freeze({ desafio: 'desafio', resultado: 'resultado', comunidade: 'comunidade' });
/** Validade da marca "esta sessão já mandou o resultado deste dia", em segundos (D-15). */
export const VALIDADE_MARCA_S = 2 * 24 * 60 * 60;
/** Cache da comunidade na CDN, em segundos (D-16). */
export const CACHE_COMUNIDADE_S = 300;
/** Corpo máximo do POST resultado, em bytes (D-14). */
export const MAX_CORPO_RESULTADO = 16 * 1024;
/** Meta de comandos do Redis por partida (D-18). */
export const META_COMANDOS_POR_PARTIDA = 4;

export const MOTIVOS_SEM_DESAFIO = Object.freeze(['antes_do_inicio', 'fila_encerrada', 'indisponivel', 'pausado']);
/** Códigos de erro da API comum (seção 4.6). */
export const CODIGOS_ERRO = Object.freeze([
  'jogo_invalido', 'parametro_invalido', 'corpo_invalido', 'sem_desafio', 'dia_diferente', 'resultado_invalido',
  'verificacao_necessaria', 'verificacao_falhou', 'limite', 'indisponivel',
]);

/** @param {string} slug */
export const rotaDoJogo = (slug) => `/jogos/${slug}/`;
/** Link do jogo para compartilhar (D-30). @param {string} slug */
export const linkDoJogo = (slug) => `${URL_SITE}${rotaDoJogo(slug)}`;
/** Chave do aparelho (localStorage). @param {string} sigla @param {string} nome */
export const chaveLocal = (sigla, nome) => `hdl-jogos:${sigla}:${nome}`;
/** Marca comum: este aparelho já passou pelo Turnstile (D-19). */
export const CHAVE_VERIFICADO = 'hdl-jogos:verificado';

/**
 * @typedef {'musica'|'palavras'|'brasil'|'logica'} Grupo
 * @typedef {{ slug: string, titulo: string, resumo: string, grupo: Grupo, icone: string, pronto: boolean }} MetaJogoDiario
 *
 * Regras puras de um jogo (D-11, D-14): as mesmas no aparelho e no servidor.
 * @typedef {{ codigo: string, valor?: number }} FimDePartida
 * @typedef {{ ok: true, estado: object, fim: FimDePartida | null, ultimaAcao: string }
 *   | { ok: false, codigo: string }} ResultadoAplicar
 * @typedef {{
 *   versao: number,
 *   maxJogadas: number,
 *   estadoInicial: (conteudo: any) => object,
 *   lerJogada: (bruta: unknown, conteudo: any) => object | null,
 *   aplicar: (estado: object, jogada: object, conteudo: any) => ResultadoAplicar,
 * }} RegrasJogoDiario
 *
 * @typedef {'exemplo'|'gerado'} ConteudoEnsaio
 * @typedef {'ok'|'sem_chave'|'invalida'|'ausente'|'nao_se_aplica'} SituacaoFilaReal
 * @typedef {{ conteudo: ConteudoEnsaio, filaReal: SituacaoFilaReal, dias: number | null }} Ensaio
 *
 * @typedef {{ tipo: 'categorias', total: number, codigos: string[], pessoas: number[] }} ComunidadeCategorias
 * @typedef {{ tipo: 'faixas', total: number, limites: number[], melhorMenor: boolean, pessoas: number[] }} ComunidadeFaixas
 *   pessoas[i] = faixa i; a faixa i vai até limites[i] (a última é aberta), então pessoas.length = limites.length + 1
 * @typedef {ComunidadeCategorias | ComunidadeFaixas} Comunidade
 *
 * @typedef {{ status: 'ativo', jogo: string, dia: string, numero: number, proximoEm: string,
 *   ensaio: Ensaio | null, conteudo: Record<string, unknown> }} DesafioDoDia
 * @typedef {{ status: 'sem_desafio', jogo: string, motivo: 'antes_do_inicio' | 'fila_encerrada' | 'indisponivel' | 'pausado',
 *   dia: string, proximoEm: string, comecaEm: string | null, ensaio: Ensaio | null }} SemDesafioDiario
 * @typedef {DesafioDoDia | SemDesafioDiario} RespostaDesafioDiario
 * @typedef {{ dia: string, jogadas: unknown[], turnstile?: string }} CorpoResultado
 * @typedef {{ registrado: boolean, codigo: string, valor: number | null, agora: string }} RespostaResultado
 * @typedef {{ jogo: string, dia: string, atualizadoEm: string, comunidade: Comunidade }} RespostaComunidade
 * @typedef {{ erro: string, codigo?: string, dia?: string, agora?: string }} RespostaErroDiario
 */
```

O `GET desafio` não traz `agora`: a resposta fica guardada na CDN, e um `agora` guardado estaria errado. Só as respostas `no-store` (409 e `POST resultado`) trazem `agora`.

Vagas (D-03, D-05, D-22). O PR de cada jogo só muda `resumo` e `pronto` no seu `meta.js`:

| Slug | Sigla | Título | Grupo | Ícone (`lucide-react`) | Onda | ADR |
|---|---|---|---|---|---|---|
| `panelinhas` | `pn` | Panelinhas | palavras | `LayoutGrid` | 1 | 004 |
| `emojionario` | `em` | Emojionário | brasil | `Smile` | 1 | 005 |
| `quanto-custava` | `qc` | Quanto Custava? | brasil | `Coins` | 1 | 006 |
| `rumo-certo` | `rc` | Rumo Certo | brasil | `Compass` | 2 | 007 |
| `coroas` | `cr` | Coroas | logica | `Crown` | 2 | 008 |
| `tarja-preta` | `tp` | Tarja Preta | palavras | `EyeOff` | 2 | 009 |
| `colmeia` | `cm` | Colmeia | palavras | `Hexagon` | 3 | 010 |
| `termometro` | `tm` | Termômetro | palavras | `Thermometer` | 3 | 011 |

Todos os ícones existem no `lucide-react` 0.344 instalado (conferido).

### 4.3 Estreia e ensaio — `src/jogos/diario/estreia.js` e `api/_lib/jogos/diario/estreia.js`

```js
// @ts-check
// Estreia conjunta dos jogos diários (docs/jogos/diario/PLANO.md, D-08): vale para os jogos sem data própria.
// Jogo com `inicio` no meta.js (cliente) e no módulo da fila ou em `conteudo.inicio` (servidor) estreia nessa data.
/** @type {string | null} AAAA-MM-DD, dia de Brasília. null = ainda sem data. */
export const ESTREIA_DIARIOS = '2026-12-06';
```

O servidor decide o modo de cada pedido em `modoDoDia({ env, dia, estreia, inicioDoModulo, slug })`. Abaixo, "estreia" é o início do jogo: `inicioDoModulo(def)` (`inicio` do módulo da fila ou `conteudo.inicio` do gerado) se houver, senão `ESTREIA_DIARIOS`:

| Ambiente (`VERCEL_ENV`) | Situação | Modo | O que o `GET desafio` entrega |
|---|---|---|---|
| qualquer | slug em `JOGOS_PAUSADOS` | `pausado` | `sem_desafio` (`pausado`); o resultado recebe 503 `indisponivel` |
| `production` (ou `VERCEL_ENV` ausente, vazio ou desconhecido) | estreia `null` ou hoje < estreia | `antes` | `sem_desafio` (`antes_do_inicio`, `comecaEm` = início próprio do jogo ou estreia, ou `null`) |
| `production` | hoje ≥ estreia | `real` | Fila real ou semente real; sem chave ou fila inválida, `indisponivel` |
| `preview` | estreia `null` ou hoje < estreia | `ensaio` | Conteúdo de ensaio + `ensaio: {…}` |
| `preview` | hoje ≥ estreia | `real` | Como produção, no prefixo `jogos-preview` |
| `development` | antes da estreia | `ensaio` | Conteúdo de ensaio + `ensaio: {…}` |
| `development` | depois da estreia, sem chave | `ensaio` | Fila de exemplo (como o PA na máquina do dev) |
| `development` | depois da estreia, com chave | `real` | Fila real |

- O número no ensaio de uma fila de exemplo com `N` dias é `(diasEntre('2026-01-01', hoje) mod N) + 1`. No modo `real`, é `diasEntre(estreia, hoje) + 1`.
- Testes e simulação de carga trocam a estreia por `deps.diario.estreia`.

### 4.4 Definição de um jogo no servidor e `refazerPartida`

**`src/jogos/diario/refazer.js`** (puro; usado no servidor e nos testes do cliente):

```js
/**
 * Refaz a partida a partir do registro de jogadas, com as regras puras do jogo (D-14).
 * Devolve o fim, ou null se o registro é inválido: jogada ilegível ou recusada, partida sem fim,
 * jogada depois do fim ou mais jogadas que regras.maxJogadas.
 * @param {import('./contrato.js').RegrasJogoDiario} regras
 * @param {any} conteudo   conteúdo do dia (o mesmo que o aparelho recebeu)
 * @param {unknown} jogadas
 * @returns {import('./contrato.js').FimDePartida | null}
 */
export function refazerPartida(regras, conteudo, jogadas) { /* … */ }
```

**`api/_lib/jogos/diario/definicao.js`** traz os tipos e `validarDefinicao(def)`. O PR do jogo troca o `export default null` de `api/_lib/jogos/<slug>/jogo.js` por:

```js
/**
 * @typedef {Object} DefinicaoJogoDiario
 * @property {string} slug                     chave de JOGOS_DIARIOS
 * @property {import('../../../../src/jogos/diario/contrato.js').RegrasJogoDiario} regras   de src/jogos/<slug>/regras.js
 * @property {ConteudoFila | ConteudoGerado} conteudo
 * @property {(desafio: any, info: { dia: string, numero: number }) => Record<string, unknown>} paraOAparelho
 *   o que vai no GET desafio (o dia inteiro, D-11); até 100 KB comprimidos (D-32)
 * @property {ComunidadeDef} comunidade
 * @property {number} [limiteCorpo]           bytes do POST resultado; padrão MAX_CORPO_RESULTADO
 *
 * @typedef {{ tipo: 'fila', gerada: unknown, exemplo: unknown,
 *   validarFila: (fila: unknown, o: { modo: 'final' | 'parcial' }) => { ok: boolean, erros: string[] } }} ConteudoFila
 * @typedef {{ tipo: 'gerado',
 *   versoes: { desde: string | null, gerar: (semente: Buffer, info: { dia: string, numero: number }) => any }[] }} ConteudoGerado
 * @typedef {{ tipo: 'categorias', codigos: string[] } | { tipo: 'faixas', limites: number[], melhorMenor: boolean }} ComunidadeDef
 */
```

- O código de fim que `aplicar` devolve precisa estar em `comunidade.codigos` (categorias) ou ser `codigoDaFaixa(limites, valor)` (faixas). `validarDefinicao` e o teste do jogo conferem.
- Definição inválida: o jogo fica fora, com log `[jogos-diarios] <slug>: definição inválida`, sem derrubar os outros; o teste de consistência (T8) falha.
- O motor guarda o conteúdo do dia em memória por `slug:modo:dia`, para o `POST resultado` refazer a partida sem gerar ou decifrar de novo.

### 4.5 Redis

`{prefixo}` vem de `ctx.chaves.prefixo` (`jogos` em produção; `jogos-preview`, `jogos-development` ou `jogos-local` fora dela).

| Chave | Tipo | Conteúdo | Validade |
|---|---|---|---|
| `{prefixo}:<sigla>:r:{dia}:{sid}` | texto | código do resultado da sessão no dia (marca) | 2 dias |
| `{prefixo}:<sigla>:c:{dia}` | hash | código → pessoas | sem validade (agregado, sem `sid`) |

Não há chave de limite nem de partida para os jogos novos.

`SCRIPT_RESULTADO_DIARIO`, exportado por `api/_lib/jogos/diario/resultado.js` (conteúdo exato):

```lua
-- Resultado de um jogo diário (docs/jogos/diario/PLANO.md, seção 4.5): conta uma vez por sessão e dia.
-- KEYS[1] marca da sessão no dia (texto); KEYS[2] distribuição do dia (hash)
-- ARGV[1] código do resultado (vai só para a distribuição; a marca guarda '1'); ARGV[2] validade da marca (s)
-- Devolve 1 (contado) ou 0 (esta sessão já tinha mandado o resultado deste dia: nada muda)
if not redis.call('SET', KEYS[1], '1', 'NX', 'EX', ARGV[2]) then return 0 end
redis.call('HINCRBY', KEYS[2], ARGV[1], 1)
return 1
```

- O Upstash cobra o `EVAL` como 1 comando mais 1 por `redis.call` ([cobrança](https://upstash.com/docs/redis/overall/billing)): são 3 comandos quando o resultado é contado e 2 quando ele se repete.
- Dois comandos soltos (`SET NX EX` e `HINCRBY`) custariam 2, mas não seriam atômicos. Fica o `EVAL` que o dev pediu.
- O cliente do Upstash converte sozinho os textos numéricos: `normalizarComunidade` passa tudo por `Number`.
- O Redis falso dos testes reproduz o script em JS e **conta comandos** como o Upstash cobra (T8).

### 4.6 API comum

Tudo na função única, em `/api/jogos/{rota}?jogo=<slug>`.

**`GET desafio?jogo=<slug>&dia=AAAA-MM-DD`** usa `usaRedis: false` e `precisaSegredo: false`: não abre o Redis, não aplica limite e não lê sessão. Ordem:

1. URL canônica exata (D-17) e `dia` válido. Senão, 400 `parametro_invalido` (`no-store`).
2. `dia` diferente de hoje (relógio do servidor, Brasília): 409 `dia_diferente`, com `{ dia: <hoje>, agora }` e `no-store`.
3. Modo do dia (seção 4.3):
   - `pausado`, `antes` ou fila encerrada: 200 `SemDesafioDiario`, com cache até a virada;
   - `indisponivel`: 200 `SemDesafioDiario` com `s-maxage=60`.
4. Conteúdo do dia (fila decifrada ou gerado pela semente; cache em memória): 200 `DesafioDoDia` com `conteudo = def.paraOAparelho(desafio, { dia, numero })`.
5. Cabeçalho das respostas 200 com cache: `Cache-Control: public, max-age=0, s-maxage=<n>`, com `n` igual aos segundos inteiros até a virada menos 1. Com `n` menor que 1, `no-store`. Nunca `Set-Cookie` nem `stale-while-revalidate`.

**`POST resultado?jogo=<slug>`**, com corpo `{ "dia", "jogadas": [...], "turnstile"? }`, limite de corpo `def.limiteCorpo` (16 KB) e limitador em memória (D-17). Ordem (o token do Turnstile é de uso único e é conferido por último):

1. Corpo: objeto, `dia` válido e `jogadas` em lista. Senão, 400 `corpo_invalido`; JSON que não é objeto também.
2. `dia` diferente de hoje e de ontem: 409 `dia_diferente`, com `{ dia: <hoje>, agora }`.
3. Pausado: 503 `indisponivel`. Antes da estreia ou sem conteúdo naquele dia: 404 `sem_desafio`.
4. `refazerPartida(def.regras, conteudoDoDia, jogadas)`: se der `null`, 400 `resultado_invalido`. **Nenhum comando no Redis até aqui.**
5. Sem sessão, primeiro o limite em memória por IP (estourou, 429 `limite` com `Retry-After`, antes de qualquer chamada externa). Depois o Turnstile: sem `turnstile`, 403 `verificacao_necessaria`; token recusado, 403 `verificacao_falhou`; sem chave do Turnstile fora da máquina do dev, 503 `indisponivel`. Aprovado: `novaSessao`.
6. Com sessão, limitador em memória por sessão e por IP: estourou, 429 `limite` com `Retry-After`.
7. Se esta instância já registrou o par sessão, jogo e dia, responde `registrado: false` sem comando (0). Senão, `SCRIPT_RESULTADO_DIARIO`: 3 comandos, ou 2 quando repetido em outra instância.
8. 200 `RespostaResultado` (`registrado` é `false` quando o resultado já tinha sido mandado: não é erro), com `Set-Cookie` que cria ou renova a sessão e `no-store`.

**`GET comunidade?jogo=<slug>&dia=AAAA-MM-DD`**:

1. URL canônica exata (D-17); `dia` é hoje ou ontem. Senão, 400 `parametro_invalido` ou 409 `dia_diferente` (`no-store`).
2. Limite em memória por IP (120 por 60 s): estourou, 429 `limite` sem comando. Depois, `HGETALL` da distribuição (1 comando).
3. 200 `RespostaComunidade` com `Cache-Control: public, max-age=0, s-maxage=300` (`CACHE_COMUNIDADE_S`). Sem sessão e sem `Set-Cookie`. Não consulta pausa nem estreia.

Erros gerais: 415 (sem JSON), 403 de origem e 405. O contrato OpenAPI vai em `docs/jogos/diario/api.yaml` (T9), e cada jogo descreve `conteudo` e `jogadas` no próprio `api.yaml`.

### 4.7 Limitador em memória — `api/_lib/jogos/diario/limite-memoria.js`

```js
/** Melhor esforço, por instância da função (D-17). Nada no Redis. */
export const LIMITE_RESULTADO = Object.freeze({
  porSessao: { janela: 600, max: 20 },   // 8 jogos + reenvios
  porIp: { janela: 600, max: 600 },       // CGNAT: 30 vezes o de uma pessoa
});
export function criarLimitadorEmMemoria(regras, agora = Date.now) { /* Map com poda; devolve { ok } ou { ok: false, retryAfter } */ }
```

### 4.8 Conteúdo: fila, semente e carregamento

**Módulo de fila v1 dos jogos novos** (`api/_lib/jogos/<slug>/fila.gerada.js`, escrito só pelo script):

```js
// Gerado por npm run jogos:fila -- <slug>. Não edite à mão.
// A fila vai cifrada (AES-256-GCM, chave JOGOS_CHAVE_FILAS, AAD "<slug>:fila:v1") porque o repositório é público.
export default {
  versao: 1,
  formato: 'cifrado',
  jogo: '<slug>',
  inicio: '2099-01-01',    // D-08: data provisória de jogo novo; o PR de release grava a data real do jogo
  geradoEm: '<ISO>',
  totalDias: 30,
  cifra: { iv: '<base64 12 bytes>', tag: '<base64 16 bytes>', dados: '<base64>' },
};
```

- **Fila decifrada:** `{ versao: 1, jogo, geradoEm, rascunho, dias: [{ dia: 1, … }, …] }`, com dias de 1 a N sem lacuna. `validarEnvelopeFila(fila, { jogo, modo })` confere o envelope, e o `validarFila` do jogo confere os campos.
- **Fila de exemplo** (`fila.exemplo.js`): `formato: 'aberto'`, pública, de 3 a 5 dias, usada só no ensaio e na máquina do dev.
- **`validarModuloFila(modulo, { jogo }?)`** (`api/_lib/jogos/diario/modulo-fila.js`): as mesmas regras e mensagens do PA, mais `jogo` quando a opção é dada. O `validar-fila.js` do PA reexporta e chama sem a opção.
- **Carregamento** (`api/_lib/jogos/diario/conteudo.js`): a fila é decifrada e validada uma vez por instância. Uma falha fica guardada por 1 minuto. Em produção, fila em rascunho não vale. Os logs (`[jogos-diarios] <slug>: fila indisponível: <motivo>`) não trazem conteúdo.
- **Cifra** (`api/_lib/jogos/diario/cifra.js`): `cifrar(texto, chave, aad)` e `decifrar(cifra, chave, aad)` com **AAD obrigatório**, mais `gerarChave` e `chaveValida`. O `cifra.js` do PA vira invólucro com `AAD_FILA` como padrão.
- **Chaves** (`api/_lib/jogos/diario/chaves.js`): `VARIAVEL_CHAVE_FILAS`, `aadDaFila(slug)`, `chaveDasFilas(env)`, `sementeDoDia({ chave, slug, dia, ensaio })` (D-07, com `hkdfSync` e `createHmac` de `node:crypto`) e `CHAVE_ENSAIO` (pública; só ensaio e máquina do dev).
- **Aleatório determinístico** (`api/_lib/jogos/diario/aleatorio.js`): `criarAleatorio(semente)`, `inteiro(n)` e `embaralhar(lista)` sem viés. A mesma semente dá a mesma sequência em qualquer máquina.

### 4.9 Registro (vagas)

**Cliente.** `src/jogos/registro.js` fica sem React, porque o Node o lê nos testes e no build das páginas.

- `JOGOS`: lista na ordem da D-22, com `{ slug, titulo, resumo, rota, grupo, icone, diario, estreiaConjunta, inicio, pronto, chaveHistorico, status }`.
  - Disco de Ouro e PA entram como hoje: `estreiaConjunta` é `false` nos dois, e o `chaveHistorico` do PA é `hdl-jogos:pa:historico`.
  - Os 8 vêm de `src/jogos/<slug>/meta.js`.
- `JOGOS_PRONTOS`: os que têm `pronto: true`.
- `src/jogos/componentes.ts` tem o mapa `slug → lazy(() => import('./<slug>/Jogo'))`, com 8 imports literais. `Jogos.tsx` monta rotas e títulos a partir de `JOGOS_PRONTOS`; as rotas atuais não mudam.
- `src/jogos/diario/visibilidade.js` (puro) e `src/jogos/diario/ambiente.ts` (só navegador) aplicam a D-10.

Esqueleto de `meta.js` (T4 cria os 8 com a tabela da seção 4.2):

```js
// @ts-check
// Vaga do jogo diário Panelinhas (docs/jogos/diario/PLANO.md, D-03). O PR do jogo preenche `resumo` e `pronto`.
/** @type {import('../diario/contrato.js').MetaJogoDiario} */
export const META = Object.freeze({
  slug: 'panelinhas', titulo: 'Panelinhas', resumo: '', grupo: 'palavras', icone: 'LayoutGrid', pronto: false,
});
```

**Servidor.** `api/_lib/jogos/diario/registro.js` importa de forma estática os 8 `api/_lib/jogos/<slug>/jogo.js` e exporta `DEFINICOES_DIARIAS` (não nulas e válidas) e `ROTAS_DIARIAS` (`slug → criarRotasDiarias(def)`). `api/_lib/jogos/rotas.js` passa a ter `const JOGOS = { [JOGO]: ROTAS_DISCO_DE_OURO, [JOGO_PA]: ROTAS_PRIMEIRO_ACORDE, ...ROTAS_DIARIAS }`. Testes e simulação acrescentam jogos por `deps.diario.jogos`.

Regra de consistência (T8): para cada vaga, `meta.pronto`, `REGRAS !== null` e definição não nula andam juntos.

### 4.10 Scripts das filas

- **`scripts/jogos/fila.mjs` (despachante):**
  - `<slug>` precisa ser uma vaga de `JOGOS_DIARIOS` ou `primeiro-acorde`. O despachante chama `executar(argv, deps)` de `scripts/jogos/<slug>/fila.mjs`. Esse `import()` com caminho montado só roda no Node da máquina, nunca na função.
  - `--gerar-chave` grava `JOGOS_CHAVE_FILAS` no `.env.local` sem mostrar o valor e recusa se a variável já existir.
  - `--verificar-todas` mostra, por jogo, só a sigla, os dias totais, os que restam e a situação. Sai com 1 se alguma fila acaba em 7 dias ou menos.
  - No `package.json`: `"jogos:fila": "node --env-file-if-exists=.env.local scripts/jogos/fila.mjs"`. O `jogos:primeiro-acorde` continua.
- **`scripts/jogos/fila-base.mjs`:** `executarFilaDiaria(argv, jogo, deps)`.
  - Opções: `--rascunho`, `--csv=`, `--saida=`, `--relatorio=`, `--forcar` e `--verificar`. Não há `--inicio` nos jogos novos: o `inicio` fica `null` até a estreia.
  - O gancho de cada jogo é `scripts/jogos/<slug>/fila.mjs`, que exporta `executar(argv, deps)`; o contrato dele está no JSDoc `JogoDiarioFila` de `fila-base.mjs`.
  - Faz a cifra com `aadDaFila(slug)`, o módulo como texto e o relatório em `scripts/jogos/<slug>/dados/relatorio.md`.
  - Protege os dias já publicados: com a estreia definida, os dias até hoje não mudam sem `--forcar`.
  - Recusa item igual ao do exemplo público.
  - A saída do terminal não traz conteúdo.
- **`scripts/jogos/ordem.mjs`:** `ordenarComChave(chave, slug, rotulo, itens)`. Embaralhamento sem viés (sorteio de 4 bytes com rejeição, como `api/_lib/jogos/diario/aleatorio.js`, para listas de qualquer tamanho), com uma subchave HKDF (`hdl-jogos:ordem:<slug>:v1`).

### 4.11 `.gitignore`

Trocar as duas linhas do PA por:

```gitignore
# Jogos: dados de curadoria, relatórios e downloads nunca vão para o git (repositório público), menos os exemplos.
# O catálogo do Disco de Ouro é público e já está versionado.
scripts/jogos/*/dados/*
!scripts/jogos/*/dados/*.exemplo.*
!scripts/jogos/disco-de-ouro/dados/*
scripts/jogos/*/fontes/
```

### 4.12 `vercel.json` (D-31)

Acrescentar, em `headers`:

```json
{ "source": "/assets/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] }
```

Nada mais muda: rewrites, funções, `includeFiles` e agendamentos ficam iguais.

## 5. Cliente: casca, peças e hub

Tudo em `src/jogos/diario/`, com `diario.css` (prefixo `jd-`) e o visual dos jogos atuais (tokens do site, temas claro e escuro, D13 do Disco de Ouro).

| Peça | O que faz |
|---|---|
| `api.js` | `criarClienteDiario(slug, fetchFn?)` com `desafio(dia)`, `enviarResultado(corpo)` e `comunidade(dia)`; `ErroApiJogo`. `desafio` e `comunidade` usam `credentials: 'omit'` (respostas públicas); `resultado` usa `same-origin` |
| `refazer.js` | `refazerPartida` (seção 4.4) |
| `partida-local.js` | Estado da partida do dia no aparelho (`hdl-jogos:<sigla>:partida`), com o dia, a versão das regras, o estado, as jogadas e o envio pendente. Partida de outro dia é descartada. Falha de armazenamento nunca quebra o jogo |
| `sequencia.js` | Histórico no aparelho (`hdl-jogos:<sigla>:historico`, 400 dias). O primeiro resultado do dia vale (PA-D16); a sequência conta dias seguidos com vitória |
| `compartilhar.js` | `compartilharTexto` (movida do PA; o PA reexporta) e `montarTextoCompartilhar({ titulo, numero, linhas, slug })`, que fecha com `linkDoJogo(slug)` (D-30). O jogo monta as linhas sem spoiler |
| `comunidade.js` | `codigoDaFaixa`, `percentilNasFaixas` (interpolação; `null` com menos de 2 pessoas) `percentilParaMostrar` (só para quem venceu), `intervaloVisivel` (esconde faixas vazias nas pontas, menos a da pessoa) e `somarProprioResultado(resposta, meuCodigo, enviadoEm)` (D-16); formata porcentagens |
| `embaralhar.js` | `lerSementeDoJogo(sigla)`; reexporta `embaralhar` do Disco de Ouro |
| `hooks.ts` | `useDesafioDiario(cliente)`: dia pelo relógio do aparelho, correção pelo 409, recarga na virada com atraso aleatório de 0 a 30 s, erro e 429. `usePartidaLocal(regras, conteudo)`: aplica a jogada com as regras puras, grava no aparelho e anuncia o status. `useEnvioResultado(...)`: envio único, Turnstile no fim quando o aparelho não tem a marca de verificado, 403 → Turnstile e reenvio, pendência guardada se a rede falhar. Também `useFocoAoMudar` e `usePrimeiraVisita(chave)` |
| `CascaDiaria.tsx` | Moldura de todo jogo diário: título "<Jogo> #N", data, "Como jogar" aberto na primeira visita, selo "Ensaio", telas de carregando, erro e sem desafio ("Estreia em DD/MM", "Em breve", "Volte amanhã", "Indisponível"), diálogo de verificação (o `Verificacao` do Disco de Ouro), bloco de erro com `role="alert"` e status em `aria-live`. No fim: gráfico da comunidade com "(você)" e percentil, sequência, compartilhar ou copiar, contagem até a virada e "Ver outros jogos", mais créditos e privacidade (D-24). O jogo passa `regras`, `children(ctx)` (tabuleiro) e `fim(ctx)` (revelação) |
| `ui.tsx` | `GraficoComunidade`, `PainelSequencia`, `ContagemProximo`, `ComoJogar`, `SeloEnsaio` e `AvisoPrivacidadeDiario` |
| `textos.js` | Textos comuns: erros, verificação, sem desafio, fim, ensaio e aviso de privacidade. O aviso diz que a partida fica no aparelho, que o servidor recebe só o resultado final (as jogadas servem para conferir e não são guardadas), que a marca da sessão vale 2 dias e que as contagens não identificam ninguém |
| `ambiente.ts`, `visibilidade.js` | D-10 |

Acessibilidade, como no PA ([telas.md](../primeiro-acorde/telas.md#regras-comuns)):

- o foco só se move depois da primeira jogada da página;
- status em `aria-live="polite"`;
- cor nunca é o único sinal;
- botões com pelo menos 44 px;
- 360 px sem rolagem horizontal;
- `prefers-reduced-motion` respeitado.

**Hub (D-22).** Uma seção por grupo, com título `h2`, na ordem de `GRUPOS`. Cada cartão traz:

- o ícone da vaga, o título e o resumo;
- o selo "Todo dia" nos diários;
- o selo "Jogado hoje", quando `lerJson(chaveHistorico)?.dias?.[hoje]` existe;
- o selo "Ensaio" fora da produção antes da estreia.

O mapa de ícones fica no `Hub.tsx`, e o CSS do hub em `jogos.css`, editado só neste PR.

## 6. Tarefas

Todas na branch `feature/base-jogos-diarios`, sem commit, push, PR ou merge (isso é do dev). Tarefas da mesma fase rodam em paralelo e mexem em arquivos separados. Cada implementador escreve os testes unitários dos próprios módulos; o testador escreve os de integração, de consistência e de orçamento.

### Fase 1 — contratos (sequencial, curta)

| Id | Agente | O quê | Arquivos | Pronto quando | Depende |
|---|---|---|---|---|---|
| T1 | `hdl:implementador` | Contratos comuns | Novos: `src/jogos/diario/dia.js` (4.1), `src/jogos/diario/contrato.js` (4.2, conteúdo exato), `src/jogos/diario/estreia.js` (4.3). Editar: `src/jogos/primeiro-acorde/contrato.js` (reexporta o dia) | `npm test` passa sem mudar teste nenhum; `npx tsc -p tsconfig.app.json --noEmit` passa; `src/jogos/diario/dia.test.mjs` cobre a virada às 03:00 UTC, `diaValido` e `proximaVirada` | — |

### Fase 2 — peças (paralelo: T2, T3, T4, T5 e T6)

| Id | Agente | O quê | Arquivos | Pronto quando | Depende |
|---|---|---|---|---|---|
| T2 | `hdl:implementador` (servidor) | Cifra, chaves, semente, aleatório, módulo de fila, carregamento do conteúdo e modo do dia | Novos em `api/_lib/jogos/diario/`: `cifra.js`, `chaves.js`, `aleatorio.js`, `modulo-fila.js`, `conteudo.js` e `estreia.js` (seções 4.3 e 4.8). Editar: `api/_lib/jogos/primeiro-acorde/cifra.js` (invólucro) e `validar-fila.js` (reexporta). Teste: `api/_testes/diario-conteudo.test.mjs` | A fila de um jogo não decifra com o AAD de outro. As mensagens do `validarModuloFila` são idênticas às do PA. Cada linha da tabela 4.3 tem teste, inclusive "`VERCEL_ENV` desconhecido nunca entra em ensaio" e "o ensaio informa `filaReal` sem conteúdo". `sementeDoDia` é determinística e muda por dia, jogo e ensaio. Sem chave em produção, o resultado é `indisponivel`. Testes do PA intactos | T1 |
| T3 | `hdl:implementador` (servidor) | Resultado, comunidade, limitador e cache | Novos: `api/_lib/jogos/diario/resultado.js` (`SCRIPT_RESULTADO_DIARIO` exato, chaves, `registrarResultado`), `api/_lib/jogos/diario/comunidade.js` (ler e normalizar a distribuição), `api/_lib/jogos/diario/limite-memoria.js` (4.7), `api/_lib/jogos/diario/cache.js` (`cacheAteAVirada(agora)` com `s-maxage` = segundos até a virada − 1 ou `no-store`; `cacheComunidade()`). Teste: `api/_testes/diario-resultado.test.mjs`, com Redis falso que reproduz o script e conta comandos | Resultado novo: 3 comandos e +1 na distribuição. Repetido: 2 comandos, sem somar. O `s-maxage` vence antes da meia-noite de Brasília em todos os instantes testados (incluindo 23:59:59.4 e 00:00:00.1), e com menos de 1 s vira `no-store`. O limitador poda as entradas e devolve `retryAfter` | T1 |
| T4 | `hdl:implementador` (cliente) | Registro, vagas, rotas, hub, páginas e cache de `/assets/` | Novos: 8 × `src/jogos/<slug>/meta.js`, `Jogo.tsx` e `regras.js` (esqueletos), `src/jogos/componentes.ts`, `src/jogos/diario/visibilidade.js` (+ teste), `src/jogos/diario/ambiente.ts`, `scripts/jogos/paginas-diarias.test.mjs`. Editar: `src/jogos/registro.js`, `src/jogos/Jogos.tsx`, `src/jogos/Hub.tsx`, `src/jogos/jogos.css`, `scripts/jogos/paginas.mjs` (D-23), `vercel.json` (só a regra 4.12) | O hub mostra só "Música" com os 2 jogos atuais (as vagas estão com `pronto: false`). Rotas, títulos e rodapés atuais iguais. `paginas.test.mjs` passa sem mudança. Visibilidade testada nos 3 ambientes, antes e depois da estreia e sem estreia. 360 px sem rolagem horizontal. O `vercel.json` só ganha a regra de `/assets/` | T1 |
| T5 | `hdl:implementador` (cliente) | Casca e peças comuns | Novos em `src/jogos/diario/`: `api.js`, `refazer.js`, `partida-local.js`, `sequencia.js`, `compartilhar.js`, `comunidade.js`, `embaralhar.js`, `hooks.ts`, `ui.tsx`, `CascaDiaria.tsx`, `textos.js` e `diario.css`, com testes `*.test.mjs` das partes puras. Editar: `src/jogos/primeiro-acorde/compartilhar.js` (reexporta `compartilharTexto`) | Testes do PA intactos. `refazerPartida` recusa jogada depois do fim, partida sem fim, excesso e jogada ilegível. A correção do dia pelo 409 está testada com relógio adiantado e atrasado. `somarProprioResultado` só soma quando `atualizadoEm` é anterior ao envio. O texto de compartilhar termina com `https://www.hdlsolucoes.dev.br/jogos/<slug>/`. Uma página de teste local, não registrada, em `/src/jogos/diario/demo/index.html` (no `npm run dev`), com um jogo falso mostra carregando, sem desafio, ensaio, jogando, fim, verificação, envio pendente e comunidade. A casca compila no `tsc` estrito | T1 |
| T6 | `hdl:implementador` (scripts) | Despachante, base das filas, ordem e `.gitignore` | Novos: `scripts/jogos/fila.mjs`, `scripts/jogos/fila-base.mjs`, `scripts/jogos/ordem.mjs`, testes `scripts/jogos/fila.test.mjs` e `scripts/jogos/fila-base.test.mjs` (jogo falso e CSV temporário). Editar: `package.json` (uma linha), `.gitignore` (4.11) | `npm run jogos:fila -- primeiro-acorde --verificar` se comporta como `npm run jogos:primeiro-acorde -- --verificar`. `--gerar-chave` não imprime o valor. Nenhuma saída de terminal dos testes contém texto de célula do CSV. Dia publicado não muda sem `--forcar`. `git check-ignore` ignora o `fila.csv` do PA e de uma vaga nova, mas não o `fila.exemplo.csv` do PA nem o catálogo do Disco de Ouro | T1; usa a cifra e o módulo de T2 (integra quando T2 terminar) |

### Fase 3 — motor e integração

| Id | Agente | O quê | Arquivos | Pronto quando | Depende |
|---|---|---|---|---|---|
| T7 | `hdl:implementador` (servidor) | Motor, definição, registro do servidor e handler | Novos: `api/_lib/jogos/diario/motor.js` (`criarRotasDiarias(def)`: `desafio`, `resultado` e `comunidade`, seção 4.6), `api/_lib/jogos/diario/definicao.js` (tipos e `validarDefinicao`), `api/_lib/jogos/diario/registro.js`, 8 × `api/_lib/jogos/<slug>/jogo.js` (`export default null`). Editar `api/_lib/jogos/rotas.js`: `JOGOS` com os diários; por rota, `usaRedis: false` (pula Redis e limites), `precisaSegredo`, `limiteMemoria`, `limiteCorpo` e os cabeçalhos de cache vindos da rota; `corpo_invalido` também nos diários; `deps.diario` (`jogos`, `conteudo`, `estreia`); `JOGOS_PAUSADOS`; comentário de `criarHandlerJogos` atualizado | Todos os testes existentes passam sem mudança (Disco de Ouro, PA, páginas). O site continua com 11 funções. As 8 vagas respondem 400 `jogo_invalido` enquanto forem `null`. `GET desafio` funciona sem Redis configurado | T2, T3 |
| T8 | `hdl:testador` | Testes de integração, consistência e orçamento | Novos: `api/_testes/diario-motor.test.mjs`, `api/_testes/diario-registro.test.mjs` e `api/_testes/diario-importacoes.test.mjs` | Ver a seção 7, itens 2 a 9. Em especial: **0 comandos** no `GET desafio`, **no máximo 4 por partida** somando resultado e comunidade, nenhuma resposta de outro dia na URL de hoje, consistência das vagas e guarda de imports | Escrita em paralelo a T7 (a partir dos contratos); roda depois de T4, T5 e T7 |
| T9 | `hdl:redator` | Documentação | Editar `docs/jogos/README.md`: seção "Jogos diários" com o índice dos 8 (tabela 4.2, links e ADRs reservadas), `JOGOS_CHAVE_FILAS` e `JOGOS_PAUSADOS`, `npm run jogos:fila`, estreia e ensaio, sigilo (D-28), orçamento (seção 9), "Novo jogo diário" (seção 13); a seção "Novo minigame" aponta para ela. Novos: `docs/jogos/diario/api.yaml` (OpenAPI das 3 rotas) e 8 × `docs/jogos/<slug>/README.md` ("vaga reservada; plano a fazer"). Editar `docs/jogos/primeiro-acorde/PLANO.md`: linha PA-D25 (reexportações da D-02, sem mudança de comportamento) e correção do custo do R7 (seção 9). Atualizar o "Estado da construção" deste plano | Sem conteúdo de fila; links conferidos | Rascunho em paralelo; final depois de T4, T6 e T7 |
| T10 | `hdl:testador` | Verificação final | — | `npm run lint`, `npx tsc -p tsconfig.app.json --noEmit`, `npm test` e `npm run build` passam. `dist/jogos/` só tem as 4 páginas atuais. `dist/` não contém `JOGOS_CHAVE_FILAS`, `fila.gerada` nem o rótulo `:fila:v1`. Continuam 11 funções | T4 a T9 |
| T11 | `hdl:revisor` e `hdl:seguranca` | Revisão do diff | — | Revisor: arquivos fora do escopo, duplicação, padrão de escrita. Segurança: HKDF e rótulos, AAD, ensaio nunca em produção, recusa de dia futuro em toda rota, `s-maxage` só em 200 e sem `Set-Cookie`, refazer antes de Turnstile e Redis, limitador, nada de segredo nem de jogadas em log | T10 |

### Do dev (fora das tarefas dos agentes)

| Id | O quê | Quando |
|---|---|---|
| DEV2 | Ligar (e conferir) na Vercel "Automatically expose System Environment Variables". O `VITE_VERCEL_ENV` e o `VERCEL_ENV` dependem disso: sem ele, o servidor trata **todo** ambiente como produção (falha fechada), e a prévia não serve ensaio nem mostra os jogos no hub | Antes de testar a onda 1 na staging |
| DEV3 | `npm run jogos:fila -- --gerar-chave` e copiar `JOGOS_CHAVE_FILAS` do `.env.local` para a Vercel (Production e Preview), sem colar em chat, PR ou documento. Na Preview, **limitar a variável à branch `staging`**: as branches dos jogos testam em ensaio (`filaReal: sem_chave`). Confirmar também a "Git Fork Protection" do projeto, para PR de fork não receber segredo | Antes da primeira fila real (onda 1) |
| DEV4 | Na staging, depois do merge desta base: Disco de Ouro e PA funcionando, hub agrupado, nenhum jogo novo visível, `/assets/*` respondendo com `immutable` | Depois do merge na `staging` |
| DEV5 | No PR de release: definir `ESTREIA_DIARIOS` e fazer `chore(release): versão 1.17.0` | Depois do último PR de jogo e da simulação de carga |
| DEV6 | Ler o consumo real dos últimos 30 dias: comandos no console do Upstash; invocações, requisições de CDN e CPU no painel Usage da Vercel. Repetir toda semana no primeiro mês depois da estreia | Agora e depois da estreia. Os números entram na seção 9 no lugar das estimativas |

## 7. Testes que provam a entrega

1. **Nada muda para o Disco de Ouro e o PA:** `api/_testes/jogos.test.mjs`, os 4 `primeiro-acorde*.test.mjs`, `scripts/jogos/primeiro-acorde/fila.test.mjs`, os testes de `src/jogos/primeiro-acorde/` e `scripts/jogos/paginas.test.mjs` passam **sem mudança em nenhum arquivo de teste**.
2. **Dia, virada e cache** (T1, T3, T8):
   - a virada é às 03:00 UTC;
   - `GET desafio` de amanhã (e de ontem) recebe 409 `no-store` em qualquer ambiente;
   - o `s-maxage` vence antes da meia-noite de Brasília e, a menos de 1 s, vira `no-store`;
   - não há `stale-while-revalidate`;
   - a resposta de hoje não sai na URL de outro dia;
   - a casca corrige o dia pelo 409.
3. **Estreia e ensaio** (T2, T8): tabela 4.3 inteira; produção com `VERCEL_ENV` desconhecido nunca em ensaio; o ensaio informa `filaReal` (`ok`, `sem_chave`, `invalida`, `ausente`) sem conteúdo; o número conta da estreia.
4. **Segredo** (T2): AAD por jogo; chave errada, dados adulterados ou AAD trocado lançam erro; semente por HKDF determinística e diferente por jogo, por dia e entre real e ensaio; `CHAVE_ENSAIO` nunca em produção.
5. **Resultado** (T3, T5, T8):
   - `refazerPartida` é refeita no servidor;
   - registro inválido dá 400 com **0 comandos**;
   - Turnstile só sem sessão;
   - resultado repetido dá `registrado: false` sem somar;
   - `dia` de ontem é aceito e anteontem recusado;
   - limite de corpo e limitador em memória funcionam;
   - nenhuma jogada vai para log nem para o Redis.
6. **Orçamento** (T8): o Redis falso conta como o Upstash cobra (o `EVAL` conta 1 mais 1 por chamada). Valem 0 no `GET desafio`, 3 no resultado novo, 2 no repetido e 1 na comunidade, e uma partida completa fica em **4 ou menos**. `GET desafio` responde 200 sem Redis configurado.
7. **Comunidade** (T3, T5): categorias e faixas; `codigoDaFaixa`; percentil interpolado (`null` com menos de 2 pessoas); soma do próprio resultado só quando a resposta é anterior ao envio.
8. **Registro e empacotamento** (T8): consistência das vagas (`meta.pronto`, `REGRAS`, definição, páginas e pasta de documentação); guarda de imports (`import()` só com texto literal, sem `readFileSync` nas pastas dos jogos diários, `src/` sem `api/`).
9. **Pausa** (T8): `sem_desafio` `pausado` e 503 no resultado.
10. **Scripts** (T6): despachante; `--gerar-chave` sem mostrar valor; saída sem conteúdo; dia publicado protegido; recusa de item do exemplo; `--verificar-todas`.
11. **Cliente** (T4, T5): visibilidade do hub; sequência; partida local (troca de dia descarta a de ontem); compartilhar com link; build com as 4 páginas atuais.
12. **Manual na staging** (DEV4 e, na onda 1, o checklist da seção 13):
    - o cabeçalho `x-vercel-cache` dá `HIT` na segunda leitura do desafio e da comunidade, mesmo com o cookie `hdl_jogos`;
    - nada vence depois da meia-noite;
    - o `/assets/*` responde com `immutable`.

## 8. Critérios de aceite

- [ ] O Disco de Ouro e o Primeiro Acorde funcionam igual, com os testes atuais sem mudança.
- [ ] O hub mostra os jogos em 4 grupos, e em produção nenhum jogo diário aparece antes da estreia.
- [ ] Um jogo diário pronto (o falso dos testes) passa pelas 3 rotas da seção 4.6. `GET desafio` não usa Redis e só entrega o dia de hoje. O resultado é refeito no servidor e contado uma vez por sessão e dia.
- [ ] Uma partida completa gasta no máximo 4 comandos do Redis (teste T8).
- [ ] Antes da estreia, a produção responde "sem desafio", e a prévia e a máquina do dev servem o ensaio com selo e situação da fila real.
- [ ] Os 8 PRs podem ser feitos editando só arquivos das próprias pastas e os testes com o nome do jogo; o teste de consistência denuncia o contrário.
- [ ] `npm run jogos:fila -- <slug>` existe, e nenhuma saída mostra conteúdo.
- [ ] `npm run lint`, `npx tsc -p tsconfig.app.json --noEmit`, `npm test` e `npm run build` passam; continuam 11 funções; o `vercel.json` só ganha a regra de `/assets/`.

## 9. Orçamento: Upstash e Vercel

### Fatos

- **Upstash grátis:** 500 mil comandos por mês, no **mesmo banco do CMS, do Caderno, do Disco de Ouro e do PA** (resposta 2 do dev). O `EVAL` conta 1 mais 1 por `redis.call` ([preços](https://upstash.com/docs/redis/overall/pricing), [cobrança](https://upstash.com/docs/redis/overall/billing)). A documentação não diz o que acontece quando a cota grátis acaba; o risco é o banco ficar limitado e levar junto o CMS e o Caderno (R3).
- **Vercel Hobby** ([plano Hobby](https://vercel.com/docs/plans/hobby)): por mês, 1 milhão de invocações, 1 milhão de requisições de CDN (toda requisição ao site conta, inclusive arquivos estáticos e respostas do cache), 4 h de CPU ativa e 100 GB de banda. Passou da cota, o recurso fica parado por até 30 dias, e isso vale para o site inteiro. A borda que atende o Brasil é `gru1` (cabeçalho `x-vercel-id` de produção, conferido em 2026-12-04).

### Meta por partida nos jogos novos (D-18): no máximo 4 comandos

| Passo | Comandos |
|---|---|
| `GET desafio` (CDN; mesmo quando a CDN não tem) | 0 |
| Turnstile, sessão e limite | 0 |
| `POST resultado` (`EVAL` + `SET NX EX` + `HINCRBY`) | 3 (repetido: 2; inválido: 0) |
| `GET comunidade` (só quando a CDN não tem; cache de 300 s) | até 1 |
| **Total por partida** | **até 4** (cerca de 3,3 a 4 na prática) |

Uma pessoa que joga os 8 jogos gasta no máximo 32 comandos por dia, ou 960 por mês.

### Consumo atual estimado pelo código (sem os jogos novos)

O código mostra quanto cada evento custa; quantos eventos acontecem não dá para saber sem o painel (DEV6).

| Origem | Comandos por evento | Suposição | Por mês |
|---|---|---|---|
| CMS público (`/api/cms/publico`, só na home; a CDN revalida a cada 30 s ou mais) | ~2–3 (limite + leitura) | 100 a 300 visitas à home por dia | 7 a 25 mil (teto de ~260 mil se houver visita a cada 30 s o dia inteiro) |
| Caderno: notícia aberta (`interacoes`, sem cache) | ~7 | 50 a 150 por dia | 10 a 30 mil |
| Caderno: listas (`resumo`, até 30 notícias, 2 comandos cada) | até ~61 | 30 a 100 por dia | 25 a 180 mil |
| Agendador, newsletter, painel, voz | — | — | 3 a 10 mil |
| Primeiro Acorde (não muda) | **~55 a 65 por pessoa e dia** (o plano do PA estimou 30, sem contar os comandos dentro do `EVAL`) | 20 a 100 pessoas por dia | 35 a 195 mil |
| Disco de Ouro | ~300 por partida completa (estimativa do plano dele) | 5 a 20 por dia | 45 a 180 mil |
| **Base estimada** | | | **~125 a 620 mil** |

A faixa larga já mostra o problema: dependendo do tráfego atual, **o grátis pode estar perto do fim antes dos jogos novos**. Por pessoa, o PA custa tanto quanto 2 pessoas jogando os 8 jogos novos (cerca de 60 contra 32 comandos por dia), e uma partida do Disco de Ouro custa tanto quanto 9 pessoas jogando os 8 (cerca de 300 contra 32).

### Quanto cabe nos 500 mil

Partidas novas por dia = (500.000 − base) ÷ 30 ÷ 4.

| Base (CMS, Caderno, PA, Disco de Ouro) | Partidas novas por dia | Pessoas por dia jogando os 8 |
|---|---|---|
| 100 mil | ~3.300 | ~415 |
| 200 mil | ~2.500 | ~310 |
| 300 mil | ~1.650 | ~205 |
| 400 mil | ~830 | ~100 |
| 450 mil ou mais | ~400 ou menos | ~50 ou menos |

### Vercel com o novo desenho

Por partida:

| Recurso | Uso por partida | Com os 8 jogos, por pessoa e dia | Onde está o teto |
|---|---|---|---|
| Invocações | ~1: o resultado, mais a comunidade quando a CDN não tem (o desafio sai do cache, salvo depois de cada deploy, que limpa o cache) | ~8 a 16 | Acima de ~2.000 pessoas por dia; não é o limite |
| Requisições de CDN | ~4 a 5 em visita repetida (HTML, desafio, resultado e 1 ou 2 da comunidade), com a regra de `/assets/` (D-31); de 6 a 10 a mais na primeira visita | ~35 a 40 | **~850 a 950 pessoas por dia**, antes do tráfego atual do site. Sem a D-31, ~80 a 100 por pessoa (~350 pessoas) |
| CPU e banda | Pouca CPU (sem Redis; geração do Coroas e da Colmeia uma vez por região, dia e deploy). O desafio tem até 100 KB comprimidos (D-32) | ~0,3 a 0,8 MB por pessoa jogando os 8 | Folgado nos 100 GB |

**Resumo:** com o desenho decidido, o primeiro teto é o **Upstash grátis**, que depende da base atual (DEV6). Depois vêm as requisições de CDN do Hobby, perto de 900 pessoas por dia jogando os 8. O PA e o Disco de Ouro são, por pessoa, os jogos mais caros em comandos.

## 10. Riscos

| # | Risco | Impacto | Como reduzir |
|---|---|---|---|
| R1 | Regressão no PA ou no Disco de Ouro pelas reexportações e pela mudança em `rotas.js` | Jogo no ar quebrado | D-02; testes atuais intactos (T10); DEV4 na staging |
| R2 | O @vercel/nft deixar de fora um módulo de jogo | O jogo quebra só no deploy | D-04; teste-guarda (T8); `GET desafio` de cada jogo pronto na staging (seção 13) |
| R3 | **Cota grátis do Upstash** dividida com CMS e Caderno, com base desconhecida e sem saber o que acontece ao estourar | O CMS e o Caderno podem parar junto | Meta de 4 comandos por partida (teste); DEV6 semanal; `JOGOS_PAUSADOS`; se a base passar de ~350 mil, levar ao dev a escolha entre plano pago, banco separado ou deixar o PA e o Disco de Ouro mais baratos (R14) |
| R4 | Cota de requisições de CDN do Hobby (~900 pessoas por dia jogando os 8) | O site para por até 30 dias | D-31 (cache longo de `/assets/`); nenhuma chamada da API no hub; DEV6 |
| R5 | **Trapaça com o desafio de hoje** | Trapaça e spoiler do dia | **Aceito pelo dev** (resposta 1). Dias futuros nunca saem do servidor; o resultado é refeito, então a distribuição só tem partidas possíveis |
| R6 | Cache servir o dia errado | Desafio de amanhã antes da hora, ou o de ontem depois da meia-noite | D-13: dia na URL, recusa de outro dia, `s-maxage` que vence antes da virada, sem `stale-while-revalidate`; testes de borda (T3, T8) |
| R7 | Vazamento de conteúdo pelo processo (PR, commit, documento, saída de script, relatório de agente) | O dev ou o público vê respostas de dias futuros | D-28; scripts sem conteúdo na saída; revisão T11; os dois agentes revisores não relatam conteúdo |
| R8 | Jogo em produção antes da estreia por ambiente mal detectado | Estreia queimada | Falha fechada no servidor (D-09) e no cliente (D-10); testes da tabela 4.3 |
| R9 | Chave única: um vazamento expõe as 6 filas e as sementes; uma troca muda tabuleiros futuros e obriga a cifrar as 6 filas de novo | Spoiler geral ou retrabalho | Chave só na Vercel e no `.env.local`; `--gerar-chave` sem mostrar valor; CSVs com cópia fora do repositório; rotação documentada (T9) |
| R10 | As 6 filas acabam juntas, 30 dias depois da estreia | 6 jogos em "sem desafio" no mesmo dia | `--verificar-todas` semanal; preparar a extensão até o dia 20 |
| R11 | Conteúdo sem revisão do dev | Erro factual, item ofensivo ou ambíguo | Validadores automáticos por jogo; **dois agentes revisam** (decisão do dev); lista de bloqueio de palavras |
| R12 | Tempo de geração (Coroas, Colmeia) na primeira chamada | Primeira leitura do dia lenta | Meta por jogo (ex.: < 300 ms no 10×10) testada em 365 sementes; cache do dia em memória; a CDN guarda o resultado |
| R13 | Abuso do `POST resultado` por quem já tem sessão | 2 comandos por envio repetido; o limitador em memória é só melhor esforço | Limitador por sessão e IP; `JOGOS_PAUSADOS`; Vercel Firewall (até 3 regras no Hobby) se aparecer abuso |
| R14 | **O PA e o Disco de Ouro são os maiores consumidores por pessoa** (seção 9) | Eles esgotam o grátis antes dos 8 | Fora deste PR (o PA não muda, por decisão do dev). Depois da estreia, se o DEV6 mostrar pressão, propor ao dev um PR para baratear os dois |
| R15 | Registro de jogadas grande (Tarja Preta, Termômetro) | Envio recusado | Corpo de até 16 KB nesta rota; `maxJogadas` por jogo; o plano do jogo confere o pior caso |
| R16 | Partida só no aparelho | Trocar de aparelho ou limpar o navegador perde o progresso; limpar o cookie permite contar de novo | Consequência aceita do desenho (resposta 1); o resultado repetido na mesma sessão não soma |

## 11. Dúvidas

**Respondidas pelo dev em 2026-12-04:**

| # | Pergunta | Resposta | Onde entrou |
|---|---|---|---|
| 1 | Cotas do Hobby × jogos de muitos palpites | A partida roda no aparelho nos 8 jogos novos. O servidor só entrega o dia, recebe o resultado (1 envio) e serve a comunidade com cache. Trapaça com o desafio de hoje é risco aceito. Sem palpite por jogada, sem compare-and-set e sem limite por jogada; o PA não muda | D-11 a D-17, R5, R16 |
| 2 | Upstash | Mesmo banco do CMS e do Caderno, plano grátis. O orçamento é requisito: desafio sem Redis e com cache até a virada (sem servir o dia errado), resultado com 1 `EVAL` enxuto, comunidade com cache, meta por partida e conta de capacidade | D-13, D-15 a D-18, seção 9 |
| 3 | Semente | Derivada de `JOGOS_CHAVE_FILAS` por jogo (HKDF) | D-07 |
| 4 | Pré-estreia | Produção esconde os 8 no hub até a data. A staging mostra só ensaio, com selo, e a API diz se a fila real e a chave funcionam | D-09, D-10 |
| 5 | Hub | 4 grupos, com os ícones propostos | D-22 |
| 6 | Compartilhar | Com link do jogo, no domínio de produção conferido no código | D-30 |
| — | Plausibilidade do resultado | Decisão técnica do arquiteto | D-14 |

**Decisões técnicas tomadas aqui** (registradas; o dev pode pedir mudança):

- Comunidade com 300 s de cache na CDN, e não os 60 s do exemplo do dev (D-16), para o teto de leituras caber no grátis.
- Regra de cache longo para `/assets/` no `vercel.json` (D-31).
- Resultado de ontem aceito (D-14).
- Turnstile no fim da partida (D-19).
- Limitador em memória (D-17).
- `JOGOS_PAUSADOS` (D-20).
- Vagas pré-declaradas (D-03).
- Imports literais (D-04).

**Em aberto, sem bloquear esta base:**

- Os números reais de consumo (DEV6) trocam as estimativas da seção 9.
- Se a base passar de ~350 mil comandos por mês, plano pago, banco separado ou um PR para deixar o PA e o Disco de Ouro mais baratos voltam ao dev (R3, R14).

## 12. Esboço por jogo

Orientação para o plano de cada jogo, que fixa os detalhes, o número de tentativas e os textos. Em todos:

- o dia vai inteiro ao aparelho;
- as regras puras ficam em `src/jogos/<slug>/regras.js` (`RegrasJogoDiario`);
- o aparelho manda o registro de jogadas no fim, e o servidor o refaz;
- os tamanhos são estimativas.

**Panelinhas (onda 1, `pn`).**

- **Conteúdo do dia:** 16 palavras na ordem sorteada pelo script com a chave (`ordenarComChave`) e embaralhada de novo no aparelho, mais os 4 grupos (tema, nível de 1 a 4, palavras). Cerca de 1 KB.
- **Jogada:** `tentar` com 4 palavras distintas. Tentativa repetida não conta erro. 4 erros encerram com `x`; os 4 grupos achados encerram com o número de erros. `maxJogadas` 7 (4 grupos + 3 erros; o 4º erro encerra). Comunidade em categorias (`0`, `1`, `2`, `3`, `x`). Detalhe em `docs/jogos/panelinhas/PLANO.md`.
- **Fila** (30 dias, cifrada): mistura brasileira (cultura pop, comida, futebol, gírias, novelas) e exatamente 1 grupo de tecnologia, conferido pelo validador.
- **Compartilhar:** a grade de cores das tentativas, com símbolo além da cor, mais o link.
- **Riscos:**
  - palavra que cabe em dois grupos (a "pegadinha" fica planejada para o nível 4);
  - grupo de tecnologia difícil para leigos;
  - avisar "quase" (3 de 4) é uma decisão do plano do jogo.

**Emojionário (onda 1, `em`).**

- **Conteúdo do dia:** emojis, categoria (filme, novela, série, ditado ou expressão), 4 opções na ordem sorteada pela chave, a certa, as pistas em ordem e a revelação. Menos de 1 KB.
- **Jogada:** `palpite`. Errar descarta a opção e libera a próxima pista. Com 1 opção sobrando, a partida acaba em `x` (não se ganha por eliminação). `maxJogadas` 3. Comunidade em categorias (`1`, `2`, `3`, `x`).
- **Riscos:**
  - emoji que não aparece em aparelho antigo (o validador limita a versão do Unicode e as sequências combinadas; teste visual em Android antigo e no Windows 10);
  - opção ambígua;
  - só texto, sem cartaz nem logo.

**Quanto Custava? (onda 1, `qc`).**

- **Conteúdo do dia:** item sem marca, unidade, ano (de 1994 em diante), preço nominal em centavos, fonte pública (nome e URL) e o recorte (média nacional anual, capital ou mês). Menos de 1 KB.
- **Jogada:** `chute` (centavos, dentro da faixa do item). O jogo responde "mais caro" ou "mais barato" e acerta a até 5% do preço. São 6 chutes (`maxJogadas` 6). Comunidade em categorias (`1` a `6`, `x`).
- **Riscos:**
  - fonte por item (ANP, DIEESE, IBGE, tarifas oficiais, lei do salário mínimo), com licença e citação;
  - preço que varia por cidade e mês: o recorte vai no texto;
  - inflação que confunde quem joga;
  - pesquisar na internet é trapaça aceita.

**Rumo Certo (onda 2, `rc`).**

- **Conteúdo do dia:** só o código IBGE da resposta, sorteado entre ~400 (capitais, 100 mil habitantes ou mais, turísticas).
- **Dados no aparelho:** a tabela pública dos 5.570 municípios (código, nome, UF, região, latitude e longitude da sede, população do Censo 2022, litoral). Ela vai no pedaço JS do jogo por `import()` de um JSON gerado (D-04), com cerca de 80 a 100 KB comprimidos e cache longo; serve ao autocompletar e ao cálculo das pistas (distância, direção, estado, região, população maior ou menor, litoral).
- **Servidor:** confere só o registro: códigos de 7 dígitos, sem repetição, até o número de tentativas, e acerto quando o código é o da resposta. Não precisa da tabela.
- **Tentativas e comunidade:** o número de tentativas sai no plano do jogo (sugestão: 6). Comunidade em categorias.
- **Riscos:**
  - desempenho do autocompletar no celular (busca sem acento; homônimos com UF);
  - fonte e licença das coordenadas e da lista de municípios defrontantes com o mar (IBGE, com citação);
  - critério de "turística";
  - distância e direção juntas tornam a resposta fácil de cercar.

**Coroas (onda 2, `cr`).**

- **Conteúdo do dia:** sem fila. O tabuleiro sai da semente secreta do dia (D-07):
  - posição válida das peças (uma por linha, coluna e região, sem encostar nem na diagonal);
  - regiões de cor crescidas em volta;
  - um resolvedor confere a solução única e ajusta até ser.
  - O tamanho vai de 7×7 na segunda a 10×10 no domingo; o gerador é versionado. O aparelho recebe só o tabuleiro.
- **Jogada:** `resolver` com as posições e o tempo em ms medido no aparelho. As regras conferem a solução e a plausibilidade (tempo mínimo por tamanho, por exemplo 5 s no 7×7, e no máximo 24 h). Comunidade em faixas de tempo (de 5 em 5 s até 10 min, de 30 em 30 s até 1 h, e "mais de 1 h"), com percentil e sem ranking nem apelido.
- **Riscos:**
  - tempo do gerador no início a frio;
  - o tempo é medido no aparelho, então quem resolve fora e marca depois engana o relógio (trapaça aceita, como o R5);
  - regiões identificáveis sem cor (letra ou padrão).

**Tarja Preta (onda 2, `tp`).**

- **Conteúdo do dia:** título e trecho inicial do artigo da Wikipédia em português (algumas centenas de palavras), já dividido no script, com as formas aceitas de cada palavra (plural, flexão, acento), mais o link permanente da revisão e a licença CC BY-SA 4.0. De 3 a 6 KB. Cada palpite é resolvido no aparelho, sem requisição.
- **Resultado:** o registro (lista de palpites, `maxJogadas` 300 a 500, até 16 KB) é refeito no servidor, que confere se o título foi descoberto e conta os palpites. Comunidade em faixas do número de palpites.
- **Riscos:**
  - normalização (verbos, plurais, hífen);
  - título que se deduz cedo;
  - temas polêmicos (pessoas vivas, política);
  - **crédito CC BY-SA no fim**, com link da revisão, autores pelo histórico e licença; o trecho exibido é adaptação sob a mesma licença.

**Colmeia (onda 3, `cm`).**

- **Conteúdo do dia:** sem fila. As 7 letras (a central obrigatória) saem da semente do dia, numa busca por um dia bom (faixa de palavras válidas, ao menos 1 palavra com as 7 letras, nada ofensivo). Vai ao aparelho a lista do dia (dezenas de palavras) com os pontos.
- **Lista de palavras:** com licença livre, processada no script:
  - só forma de dicionário (singular, infinitivo);
  - sem nomes próprios;
  - 4 letras ou mais;
  - comparação sem acento;
  - filtro de raras por frequência e lista de bloqueio.
  - Ela fica no servidor (0,5 a 2 MB como módulo carregado por `import()` literal) só para gerar o dia.
- **Resultado:** o aparelho manda as palavras achadas, e o servidor confere cada uma contra a lista do dia e recalcula os pontos (contagem máxima = tamanho da lista do dia). O resultado é a pontuação ou o nível no momento em que a pessoa encerra ou à meia-noite; como contar a comunidade sai no plano do jogo.
- **Riscos:**
  - **licença da lista:** VERO/LibreOffice pt-BR (LGPLv3/MPL), Wikcionário (CC BY-SA) ou frequências do wordfreq (CC BY-SA 4.0), com atribuição na tela;
  - feminino e plural na lista;
  - versão do gerador;
  - peso do módulo no início a frio;
  - "quando a partida acaba" num jogo sem fim natural.

**Termômetro (onda 3, `tm`).**

- **Conteúdo do dia:** a palavra secreta comum e a proximidade pré-calculada offline com um modelo aberto de vetores em português, sem IA por partida.
- **Vocabulário:** público (30 a 50 mil formas), no pedaço JS do jogo com cache longo (D-04).
- **Ranking do dia:** a posição de cada palavra.
  - Completo, são cerca de 100 KB comprimidos por dia: no limite da D-32.
  - Recomendação para o plano do jogo: só as N mais próximas (por exemplo, 1.000 a 5.000; de 5 a 20 KB) e "frio" para o resto.
  - A fila cifrada também cresce o histórico do git: de 0,3 a 4 MB por geração, contra cerca de 6 MB do repositório hoje.
- **Resultado:** o registro de palpites (até 16 KB) é refeito no servidor, que confere se o último é a secreta e conta os palpites. Comunidade em faixas do número de palpites.
- **Riscos:**
  - **licença do modelo:** os vetores fastText em português são CC BY-SA 3.0; os do NILC precisam ser conferidos. Atribuição na tela;
  - download de vários GB na máquina de quem gera (pasta `fontes/`);
  - qualidade com flexões e palavras raras;
  - tamanho do registro com muitos palpites.

## 13. Checklist do PR de um jogo

1. Branch a partir da `staging` (já com esta base), PR para a `staging`, **sem bump de versão**.
2. Arquivos só destas pastas:
   - `src/jogos/<slug>/`: `meta.js` com `resumo` e `pronto: true`; `regras.js` com as regras puras; `Jogo.tsx` sobre a `CascaDiaria`; textos, CSS com o prefixo da sigla, dados públicos gerados e testes;
   - `api/_lib/jogos/<slug>/`: `jogo.js` com a definição; `fila.exemplo.js` e `fila.gerada.js` se houver fila; dados gerados do servidor;
   - `scripts/jogos/<slug>/`: `fila.mjs`, que exporta `executar`, e `dados/` (fora do git, menos `*.exemplo.*`);
   - `docs/jogos/<slug>/`: `PLANO.md`, `api.yaml`, `curadoria.md`, `telas.md` e `README.md`, mais `docs/jogos/adr-0NN-<slug>.md` com o número reservado;
   - testes em `api/_testes/<slug>*.test.mjs`.
   - Nada além disso. Mudança no motor vai em PR próprio (D-29).
3. Nenhuma dependência npm nova sem o "sim" do dev.
4. Testes das regras puras. `refazerPartida` precisa aceitar toda partida legal e recusar a impossível. `paraOAparelho` não pode levar nada de outro dia, e o desafio precisa ficar em até 100 KB comprimidos (D-32).
5. Cada jogo estreia no dia em que chega à `main`, e o PR de release do jogo é quem grava essa data (D-08): jogo de fila, o `inicio` do módulo; jogo gerado, `conteudo.inicio` na definição (`api/_lib/jogos/<slug>/jogo.js`); e, nos dois, o campo `inicio` do `src/jogos/<slug>/meta.js` (o hub lê dele). As duas datas (o início do servidor, que é o `inicio` do módulo ou o `conteudo.inicio`, e o do `meta.js`) são a mesma (um teste confere). No PR do jogo, antes do release, as duas ficam em `2099-01-01` (provisória: a staging segue em ensaio e a produção não mostra o jogo). Fila real gerada por `npm run jogos:fila -- <slug>`: cifrada, sem item do exemplo, revisada pelos dois agentes. PR, commits e descrição não citam conteúdo.
6. `npm run lint`, `npx tsc -p tsconfig.app.json --noEmit`, `npm test` e `npm run build` passam. Os testes de consistência, imports e orçamento (T8) passam sem mudança.
7. Na staging, em ensaio:
   - `/jogos/<slug>/` abre direto;
   - `GET desafio` responde 200 com `x-vercel-cache: HIT` na segunda leitura, o que prova que o empacotamento levou os módulos;
   - uma partida completa envia o resultado e mostra a comunidade;
   - funciona no celular de 360 px.

## 14. Versão

**Minor, acumulada para a 1.17.0, sem bump neste PR** (D-33). É capacidade nova (motor, registro, hub agrupado e cache de `/assets/`), sem quebra de contrato do Disco de Ouro nem do PA. O que muda em produção: o hub agrupado, com os 2 jogos atuais em "Música", e o cache longo dos arquivos com hash. O commit `chore(release): versão 1.17.0` e a data da estreia ficam no PR de release, que é do dev.
