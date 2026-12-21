# Jogos do site — README

Área `/jogos/` do site da HDL. O primeiro minigame é o **Disco de Ouro**; o segundo, o **Primeiro Acorde** ([seção abaixo](#primeiro-acorde)). Oito jogos diários estão reservados ([Jogos diários](#jogos-diários)). Plano em [PLANO.md](PLANO.md); decisões técnicas em [adr-001-disco-de-ouro.md](adr-001-disco-de-ouro.md) e [adr-002-primeiro-acorde.md](adr-002-primeiro-acorde.md).

## Onde está cada coisa

| O quê | Onde |
|---|---|
| Rotas `/jogos/`, `/jogos/disco-de-ouro/`, `/jogos/disco-de-ouro/mata-mata/` | `src/jogos/Jogos.tsx` (o `src/App.jsx` carrega sob demanda) |
| Lista de minigames do hub | `src/jogos/registro.js` |
| Contratos (catálogo, áudio, mata-mata, chaves locais) | `src/jogos/disco-de-ouro/contrato.js` |
| Textos da interface e aviso de privacidade | `src/jogos/disco-de-ouro/textos.js` |
| Telas | `src/jogos/disco-de-ouro/DiscoDeOuro.tsx`, `telas/`, `mata-mata/MataMata.tsx` |
| Player de prévias do Deezer | `src/jogos/disco-de-ouro/audio/` |
| Imagem 9:16 | `src/jogos/disco-de-ouro/compartilhar/` |
| API | `api/jogos/[rota].js` → `api/_lib/jogos/` ([contrato OpenAPI](api-disco-de-ouro.yaml)) |
| Catálogo publicado | `public/jogos/disco-de-ouro/catalogo.v1.json` (só o pipeline escreve) |
| Páginas das rotas dos jogos no build (`dist/jogos/…/index.html`, para `/jogos/` com barra não dar 404 na Vercel) | `scripts/jogos/paginas.mjs`, chamado pelo `npm run build` |
| Curadoria (CSV) e relatório | `scripts/jogos/disco-de-ouro/dados/` ([critério](curadoria.md)) |

## Variáveis de ambiente (Vercel)

| Nome | Para quê | Sem ela |
|---|---|---|
| `JOGOS_SEGREDO_SESSAO` | Assina o cookie `hdl_jogos` | Produção e prévia: a API dos jogos responde 503. Máquina do dev: segredo de desenvolvimento |
| `TURNSTILE_SECRET_KEY` | Confere o Turnstile no 1º voto | Produção e prévia: votos recusados (503). Máquina do dev: chave de teste do Cloudflare |
| `VITE_TURNSTILE_SITE_KEY` | Widget do Turnstile no navegador (vai no build) | Usa a chave de teste, que a chave secreta real recusa |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` (ou `KV_REST_API_*`) | Já existem (Caderno e CMS). Fora de produção, os jogos usam chaves `jogos-<ambiente>:…`, separadas das de produção | — |
| `CADERNO_SALT` | Já existe; também faz o hash de IP dos jogos | — |

## Catálogo

```bash
npm run jogos:catalogo -- --rascunho    # aceita linhas não revisadas; marca "rascunho": true
npm run jogos:catalogo -- --parcial     # só alguns anos, tudo revisado e com prévia
npm run jogos:catalogo                  # final: 57 anos × 10, tudo revisado e com prévia
npm run jogos:catalogo -- --verificar   # confere se as faixas publicadas ainda têm prévia
```

1. Edite `scripts/jogos/disco-de-ouro/dados/catalogo.csv`. As colunas obrigatórias estão no [PLANO, C1](PLANO.md#c1--catálogo); a coluna `nota` é livre e o pipeline a ignora.
2. Rode o pipeline e abra `scripts/jogos/disco-de-ouro/dados/relatorio.md`.
3. Para cada aviso (coletânea, remaster, ano do álbum, título diferente, letra explícita), confira a faixa no link do relatório. Se não for a gravação original, cole o id certo na coluna `deezer_id`. Faixa só com letra explícita não toca: troque pela próxima do ranking ([critério](curadoria.md), regra 7).
4. A `fonte` é o ranking em que a música aparece, e a `nota` diz a posição. Confirme o ano de lançamento (as notas com "confirmar o lançamento" vieram de um álbum reeditado no Deezer), ouça a prévia nas linhas de funk, rap e trap para conferir a letra e marque `revisado=sim`.
5. Quando os 57 anos estiverem revisados, rode o modo final.

Regras: o id de uma música publicada nunca muda (os votos apontam para ele). Nunca edite o JSON à mão. Em produção, a API recusa votos com o catálogo em rascunho.

**Verificação periódica:** rode `--verificar` uma vez por mês. As faixas que perderem a prévia aparecem no relatório.

## Primeiro Acorde

Minigame em `/jogos/primeiro-acorde/`: uma música por dia, a mesma para todo mundo, que vira à meia-noite de Brasília. A pessoa ouve trechos de 1, 2, 4 e 8 segundos da prévia do Deezer e escolhe entre 4 opções. Errar ou pular aumenta o trecho. A fila de 30 dias vem de um CSV e fica só no servidor.

**O repositório é público.** Por isso a fila vai cifrada para o git, e o CSV e o relatório ficam fora dele. Nunca escreva em documento, PR ou commit quais músicas estão na fila. A fila real de 30 dias já foi gerada cifrada, com estreia em 2026-12-04, e o `.gitignore` ignora tudo em `scripts/jogos/primeiro-acorde/dados/`, menos `fila.exemplo.csv`.

| O quê | Onde |
|---|---|
| Plano e decisões (PA-D1 a PA-D23) | [primeiro-acorde/PLANO.md](primeiro-acorde/PLANO.md), [adr-002-primeiro-acorde.md](adr-002-primeiro-acorde.md) |
| Contrato da API (`GET desafio`, `POST palpite`) | [primeiro-acorde/api.yaml](primeiro-acorde/api.yaml) |
| Critério de curadoria e formato do CSV | [primeiro-acorde/curadoria.md](primeiro-acorde/curadoria.md) |
| Telas, tocador, sequência e compartilhar | `src/jogos/primeiro-acorde/` (contrato em `contrato.js`; [telas.md](primeiro-acorde/telas.md)) |
| API (mesma função dos jogos) | `api/jogos/[rota].js` → `api/_lib/jogos/primeiro-acorde/` |
| Fila cifrada (gerada pelo script) | `api/_lib/jogos/primeiro-acorde/fila.gerada.js` |
| Fila de exemplo (3 dias, músicas públicas) | `api/_lib/jogos/primeiro-acorde/fila.exemplo.js` |
| Script da fila | `scripts/jogos/primeiro-acorde/fila.mjs` |
| CSV e relatório (fora do git) | `scripts/jogos/primeiro-acorde/dados/` |

### Variável de ambiente

| Nome | Para quê | Sem ela |
|---|---|---|
| `PRIMEIRO_ACORDE_CHAVE` | Chave que cifra e decifra a fila (AES-256-GCM) | Produção e prévia: o jogo responde "sem desafio" (`indisponivel`). Máquina do dev: usa a fila de exemplo |

Onde configurar:

1. Rode `npm run jogos:primeiro-acorde -- --gerar-chave`. O script grava a chave no `.env.local` **sem mostrar o valor** no terminal. Se a variável já existir lá, ele recusa. Para gerar outra, apague a linha da variável antes.
2. Copie o valor do `.env.local` para a Vercel, nos ambientes **Production** e **Preview**. A Preview serve para testar na `staging`; dá para retirar a chave da Preview depois. Development não precisa: no computador do dev vale o `.env.local`.
3. Nunca cole a chave em documento, chat, issue, PR ou commit. Sem a chave, a fila cifrada não se recupera: guarde também uma cópia do CSV fora do repositório.

O jogo também usa as variáveis dos outros jogos (`JOGOS_SEGREDO_SESSAO`, `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`, Redis e `CADERNO_SALT`), as mesmas da tabela acima.

### Comandos

```bash
npm run jogos:primeiro-acorde -- --rascunho            # aceita linhas não revisadas; marca "rascunho": true
npm run jogos:primeiro-acorde                          # final: 30 dias revisados, com prévia
npm run jogos:primeiro-acorde -- --ouvir=3             # URL nova da prévia do dia 3, com #t=inicio,inicio+8
npm run jogos:primeiro-acorde -- --verificar           # confere a fila publicada
npm run jogos:primeiro-acorde -- --gerar-chave         # grava PRIMEIRO_ACORDE_CHAVE no .env.local
```

| Opção | O que faz |
|---|---|
| `--rascunho` | Aceita `revisado=nao`, `deezer_id` vazio e menos de 30 dias; marca `rascunho: true`. Em produção, a API recusa fila em rascunho |
| `--inicio=AAAA-MM-DD` | Data de estreia. Sem ela, mantém o `inicio` do módulo atual |
| `--csv=` | Caminho do CSV. Padrão `scripts/jogos/primeiro-acorde/dados/fila.csv` |
| `--saida=` | Caminho do módulo gerado. Padrão `api/_lib/jogos/primeiro-acorde/fila.gerada.js` |
| `--relatorio=` | Caminho do relatório. Padrão `scripts/jogos/primeiro-acorde/dados/relatorio.md` |
| `--sem-distratores` | Não busca os distratores no Deezer |
| `--forcar` | Libera mudar dia já publicado ou mudar o `inicio` depois que ele já passou. Não tem relação com a chave |
| `--verificar` | Decifra a fila publicada e confere no Deezer, de hoje em diante, prévia, `readable`, letra e países. Mostra a data do último dia. Sai com código 1 se houver problema ou se a fila acabar em 7 dias ou menos (ou já tiver acabado) |
| `--ouvir=N` | Imprime uma URL nova da prévia do dia N e a anotação |
| `--gerar-chave` | Gera a chave nova e grava no `.env.local`, sem mostrar o valor |

Sem argumento, roda o modo final. Sem `PRIMEIRO_ACORDE_CHAVE` válida, o script recusa gravar. O script só grava fila cifrada; o servidor ainda lê o formato aberto, mas só para a fila de exemplo. O script nunca baixa áudio: só lê metadados e imprime endereços.

Passo a passo da curadoria (critério, CSV coluna a coluna, como ouvir e ajustar o `inicio`): [primeiro-acorde/curadoria.md](primeiro-acorde/curadoria.md). Dia que já foi ao ar não muda sem `--forcar`.

### Verificação semanal

Rode `--verificar` toda semana e na véspera do fim da fila. As faixas que perderem a prévia, ficarem com letra explícita ou saírem do Brasil ou dos EUA aparecem na saída. Troque só dias futuros.

### Estenda a fila antes do último dia

A fila de lançamento tem 30 dias. Depois do último dia, o jogo mostra "Sem desafio hoje". O `--verificar` (que sai com código 1 nesse caso) e o relatório avisam quando restam 7 dias ou menos. Prepare os dias novos no CSV e gere a fila de novo antes disso.

### Rodar o Primeiro Acorde localmente

- `npm run dev` abre as telas em `http://localhost:5173/jogos/primeiro-acorde/`; sem as funções da Vercel, a API não responde.
- Com a API: `vercel dev`, com as variáveis acima. Sem a chave e sem fila gerada, vale a fila de exemplo, só fora de produção.

## Jogos diários

Oito jogos diários vão entrar no site, todos com a mesma base: o desafio de hoje vai inteiro para o aparelho, o jogo roda no navegador, e o servidor só entrega o dia, recebe o resultado final e serve a distribuição da comunidade. Plano em [diario/PLANO.md](diario/PLANO.md); decisão em [adr-003-motor-desafio-diario.md](adr-003-motor-desafio-diario.md); contrato das 3 rotas em [diario/api.yaml](diario/api.yaml).

**Status:** a base está feita, e as 8 vagas estão reservadas. O status de cada jogo fica na pasta dele (`docs/jogos/<slug>/README.md`); este README não muda nos PRs dos jogos. Cada jogo sai em PR próprio e só mexe nas próprias pastas. Os números das decisões da base têm o formato D-01 (hífen e dois dígitos), para não confundir com as D1–D32 do Disco de Ouro.

### Índice dos jogos

| Jogo | Slug | Sigla | Grupo | Onda | ADR reservada | Pasta |
|---|---|---|---|---|---|---|
| Panelinhas | `panelinhas` | `pn` | Palavras | 1 | 004 | [panelinhas/](panelinhas/README.md) |
| Emojionário | `emojionario` | `em` | Brasil e cultura | 1 | 005 | [emojionario/](emojionario/README.md) |
| Quanto Custava? | `quanto-custava` | `qc` | Brasil e cultura | 1 | 006 | [quanto-custava/](quanto-custava/README.md) |
| Rumo Certo | `rumo-certo` | `rc` | Brasil e cultura | 2 | 007 | [rumo-certo/](rumo-certo/README.md) |
| Coroas | `coroas` | `cr` | Lógica | 2 | 008 | [coroas/](coroas/README.md) |
| Tarja Preta | `tarja-preta` | `tp` | Palavras | 2 | 009 | [tarja-preta/](tarja-preta/README.md) |
| Colmeia | `colmeia` | `cm` | Palavras | 3 | 010 | [colmeia/](colmeia/README.md) |
| Termômetro | `termometro` | `tm` | Palavras | 3 | 011 | [termometro/](termometro/README.md) |

O hub tem 4 grupos, nesta ordem: Música (Disco de Ouro, Primeiro Acorde), Palavras, Brasil e cultura e Lógica. Cada jogo diário leva o selo "Todo dia" e, quando o aparelho já tem o resultado de hoje, o selo "Jogado hoje". A sigla vale para as chaves do Redis, para as chaves do aparelho (`hdl-jogos:<sigla>:…`) e para o prefixo do CSS do jogo.

| O quê | Onde |
|---|---|
| Contrato comum, vagas e dia de Brasília | `src/jogos/diario/` (`contrato.js`, `dia.js`, `estreia.js`) |
| Casca e peças comuns do cliente | `src/jogos/diario/` (`CascaDiaria.tsx`, `hooks.ts`, `ui.tsx`, `api.js`, `refazer.js`, `partida-local.js`, `sequencia.js`, `compartilhar.js`, `comunidade.js`, `textos.js`, `diario.css`) |
| Vaga de cada jogo no cliente | `src/jogos/<slug>/` (`meta.js`, `Jogo.tsx`, `regras.js`) |
| Imagem 9:16 de compartilhar (stories, status, Facebook) | `src/jogos/<slug>/imagem.js` (desenho, frases e `dadosDaImagem`, sem spoiler), ligada pela prop `imagemCompartilhar` da casca; peças comuns e a cor de cada jogo em `src/jogos/compartilhar/cartaz-diario.js`; folha comum em `src/jogos/compartilhar/FolhaCompartilhar.tsx` |
| Motor e definição no servidor | `api/_lib/jogos/diario/` (`motor.js`, `definicao.js`, `registro.js`, `conteudo.js`, `resultado.js`, `comunidade.js`, `cache.js`, `limite-memoria.js`) |
| Definição de cada jogo no servidor | `api/_lib/jogos/<slug>/jogo.js` |
| Despachante dos scripts, base das filas e ordem com chave | `scripts/jogos/fila.mjs`, `scripts/jogos/fila-base.mjs` (contrato do gancho no JSDoc `JogoDiarioFila`), `scripts/jogos/ordem.mjs` |
| Gancho de cada jogo e dados de curadoria (fora do git) | `scripts/jogos/<slug>/fila.mjs`, `scripts/jogos/<slug>/dados/` |

### Variáveis de ambiente

| Nome | Para quê | Sem ela |
|---|---|---|
| `JOGOS_CHAVE_FILAS` | Segredo. Cifra as 6 filas dos jogos novos (AES-256-GCM, com o slug do jogo como AAD) e deriva a semente secreta de Coroas e Colmeia. Vai na Vercel em **Production** e em **Preview**, e a de Preview só para a branch `staging` (nas branches dos jogos o ensaio mostra `filaReal: sem_chave`). Confirme também a "Git Fork Protection" | Produção e prévia: o jogo responde "sem desafio" (`indisponivel`). Máquina do dev: fila de exemplo |
| `JOGOS_PAUSADOS` | Opcional, sem segredo. Slugs separados por vírgula (`coroas,colmeia`). O jogo pausado responde "sem desafio" (`pausado`) e recusa o resultado com 503. Vale a partir do próximo deploy | Nenhum jogo pausado |
| `VITE_VERCEL_ENV` | Diz ao navegador em que ambiente o build foi feito, para o hub esconder os jogos antes da estreia. A Vercel preenche sozinha se "Automatically expose System Environment Variables" estiver ligado | Num build de produção, vale produção (falha fechada). Na prévia, os jogos ficam fora do hub |

O Primeiro Acorde continua com `PRIMEIRO_ACORDE_CHAVE`. Os jogos novos também usam as variáveis comuns dos jogos (`JOGOS_SEGREDO_SESSAO`, `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`, Redis e `CADERNO_SALT`). `VERCEL_ENV` é da própria Vercel e o servidor a lê: nos jogos diários, só `development` vale máquina do dev e só `preview` vale prévia; ausente, vazio ou desconhecido vale **produção** (falha fechada). Por isso a exposição das variáveis de sistema precisa estar ligada, senão a staging também se comporta como produção.

### Comandos

Um único comando atende todos os jogos, inclusive o Primeiro Acorde:

```bash
npm run jogos:fila -- <slug> --rascunho      # aceita linhas não revisadas; marca "rascunho": true
npm run jogos:fila -- <slug>                 # final: gera a fila cifrada
npm run jogos:fila -- <slug> --verificar     # confere a fila publicada
npm run jogos:fila -- --verificar-todas      # quantos dias restam em cada fila
npm run jogos:fila -- --gerar-chave          # grava JOGOS_CHAVE_FILAS no .env.local, sem mostrar o valor
```

| Opção | O que faz |
|---|---|
| `--rascunho` | Aceita fila incompleta; marca `rascunho: true`. Em produção, a API recusa fila em rascunho |
| `--csv=` | Caminho do CSV. Padrão `scripts/jogos/<slug>/dados/fila.csv` |
| `--saida=` | Caminho do módulo gerado. Padrão `api/_lib/jogos/<slug>/fila.gerada.js` |
| `--relatorio=` | Caminho do relatório. Padrão `scripts/jogos/<slug>/dados/relatorio.md` |
| `--forcar` | Libera mudar dia já publicado. Não tem relação com a chave |
| `--verificar` | Decifra a fila publicada, valida e mostra quantos dias restam. Mostra só contagens |
| `--verificar-todas` | Mostra, por jogo, os dias totais, os que restam e a situação. Sai com código 1 se alguma fila acaba em 7 dias ou menos |
| `--gerar-chave` | Gera a chave nova e grava no `.env.local`, sem mostrar o valor. Recusa se a variável já existir; para gerar outra, apague a linha antes |

Os jogos novos não têm `--inicio`: o `inicio` do módulo é gravado pelo PR de release do jogo, no dia em que ele chega à `main` (D-08). Até lá o PR do jogo usa a data provisória `2099-01-01` (no módulo, ou em `conteudo.inicio` no jogo gerado, e no `meta.js`): como a estreia conjunta já passou, `null` poria o jogo no ar com conteúdo real na staging e, na `main`, com a numeração contada desde 2026-12-06. No jogo de fila, a primeira geração da fila sai com `inicio: null` (o script preserva o `inicio` existente); o `inicio` provisório e o definitivo se editam no módulo gerado (ou pelo gancho do jogo, se ele tiver opção para isso). O gancho de cada jogo é `scripts/jogos/<slug>/fila.mjs`, que exporta `executar(argv, deps)` (o jogo passa um `JogoDiarioFila` para `executarFilaDiaria`). Slug desconhecido, ou vaga que ainda não tem script, termina com código 1 e uma mensagem curta. Com o slug `primeiro-acorde`, o `--gerar-chave` é repassado ao script dele e gera a `PRIMEIRO_ACORDE_CHAVE`; sem slug, gera a `JOGOS_CHAVE_FILAS`. A saída do terminal **nunca mostra conteúdo**, só contagens. O Primeiro Acorde também continua com `npm run jogos:primeiro-acorde`.

Para configurar a chave: rode `npm run jogos:fila -- --gerar-chave`, copie o valor do `.env.local` para a Vercel (Production e Preview) e nunca o cole em documento, chat, issue, PR ou commit. Sem a chave, as filas cifradas não se recuperam: guarde uma cópia dos CSVs fora do repositório. Se a chave for trocada, as 6 filas precisam ser cifradas de novo e os tabuleiros futuros de Coroas e Colmeia mudam.

### Estreia conjunta e modo ensaio

Cada jogo estreia no dia em que chega à `main`, e o PR de release do jogo é quem grava a data (decisão de 2026-12-06). Os 6 primeiros estrearam juntos, em `ESTREIA_DIARIOS` (`src/jogos/diario/estreia.js`, `AAAA-MM-DD` ou `null`). Os demais trazem data própria, que vale no lugar da conjunta: jogo de fila, `inicio` do módulo; jogo gerado (Colmeia), `conteudo.inicio` na definição; hub, `inicio` do `meta.js` da vaga. Sem data própria vale `ESTREIA_DIARIOS` (o Coroas continua assim). O número do desafio é a quantidade de dias desde a estreia do jogo, mais 1.

| Ambiente | Antes da estreia do jogo (ou sem data) | Depois da estreia |
|---|---|---|
| Produção | Os jogos ficam fora do hub e respondem "sem desafio" (`antes_do_inicio`) | Conteúdo real |
| Prévia (staging) | **Ensaio**: conteúdo público de exemplo, com o selo "Ensaio" | Conteúdo real, em chaves separadas do Redis |
| Máquina do dev | **Ensaio** | Conteúdo real com a chave; sem a chave, fila de exemplo |

- O ensaio serve a fila de exemplo (pública) ou um tabuleiro de uma semente de ensaio. Ele nunca mostra conteúdo real.
- Em ensaio, a resposta do desafio diz a situação da fila real (`ok`, `sem_chave`, `invalida`, `ausente` ou `nao_se_aplica`) e quantos dias ela tem, sem conteúdo. Assim o dev confere, na staging, se a chave e a fila funcionam.
- Produção nunca entra em ensaio. `VERCEL_ENV` ausente, vazio ou com valor desconhecido vale produção.
- O servidor só entrega o dia de hoje; outro dia recebe 409 `dia_diferente`.
- Os dois `GET` só aceitam a URL exata `?jogo=<slug>&dia=AAAA-MM-DD`; outra forma recebe 400 `parametro_invalido`, para a CDN não guardar o mesmo conteúdo em chaves diferentes.

### Sigilo

O repositório é público, e o dev quer jogar sem saber as respostas. Por isso:

- Dias futuros ficam só cifrados e só no servidor. O conteúdo de hoje vai ao aparelho por decisão do dev.
- **Nunca** coloque resposta, palavra secreta, grupo, preço, município, artigo ou item de fila em texto puro no git, em PR, em commit, em documento, na saída de script ou em relatório de agente. Isto vale também para exemplos neste README e nos `docs/jogos/<slug>/`.
- A fila de exemplo é pública e nunca repete item da fila real.
- Os CSVs e os relatórios ficam em `scripts/jogos/<slug>/dados/`, fora do git (o `.gitignore` deixa passar só `*.exemplo.*`).
- A curadoria é feita por agentes, e dois agentes revisam. Ninguém relata conteúdo ao dev.

### Orçamento

O Upstash é o plano grátis (500 mil comandos por mês), no mesmo banco do CMS, do Caderno, do Disco de Ouro e do Primeiro Acorde. A Vercel está no plano Hobby, e as cotas valem para o site inteiro. Detalhes e contas no [PLANO, seção 9](diario/PLANO.md#9-orçamento-upstash-e-vercel).

| Passo | Comandos do Redis |
|---|---|
| `GET desafio` | 0 (sem Redis, com cache da CDN até a virada) |
| Turnstile, sessão e limite | 0 |
| `POST resultado` | 3 (2 se já foi enviado; 0 se o registro for inválido) |
| `GET comunidade` | até 1, só quando a CDN não tem (cache de 300 s) |
| **Meta por partida** | **no máximo 4** |

- Quem joga os 8 jogos gasta no máximo 32 comandos por dia. O Primeiro Acorde gasta cerca de 55 a 65 sozinho.
- Um resultado repetido na mesma instância da função custa 0 comandos (memória); em outra instância, 2. O `GET comunidade` tem limite em memória por IP (120 por 60 s), sem comando.
- O Upstash cobra o `EVAL` como 1 comando mais 1 por `redis.call` dentro dele.
- Um teste conta os comandos do Redis falso e falha se passar da meta.
- O que cabe nos 500 mil depende do consumo do CMS, do Caderno, do Primeiro Acorde e do Disco de Ouro. O dev lê o consumo real no console do Upstash e no painel Usage da Vercel (DEV6) toda semana no primeiro mês. Se algum jogo ameaçar a cota, use `JOGOS_PAUSADOS`.
- Vercel Hobby: 1 milhão de invocações e 1 milhão de requisições de CDN por mês, e passar da cota para o recurso por até 30 dias. Os arquivos com hash em `/assets/` têm cache longo (`immutable`) no `vercel.json` para poupar a cota. O site continua com 11 funções; os jogos ficam todos em `api/jogos/[rota].js`.
- Todos os números do plano são estimativas até o DEV6.

### Novo jogo diário (checklist do PR)

1. Branch a partir da `staging` (já com a base), PR para a `staging`, **sem bump de versão**.
2. Só arquivos destas pastas:
   - `src/jogos/<slug>/`: `meta.js` (preencha `resumo` e troque para `pronto: true`), `regras.js` (exporta `REGRAS` no formato `RegrasJogoDiario`, no lugar de `null`), `Jogo.tsx` sobre a `CascaDiaria` de `src/jogos/diario/`, `imagem.js` com a imagem 9:16 de compartilhar (uma cor nova em `TEMAS_DIARIOS`, estilo de cartaz, nenhum dado do desafio), textos, CSS com o prefixo da sigla, dados públicos gerados e testes;
   - `api/_lib/jogos/<slug>/`: `jogo.js`, que não executa nada no topo do módulo além de montar o objeto (um erro ali derruba a função de todos os jogos, inclusive o Primeiro Acorde e o Disco de Ouro), e que no lugar de `export default null` exporta a definição (`slug`, `regras`, `conteudo` do tipo `fila` ou `gerado`, `paraOAparelho`, `comunidade` e, se precisar, `limiteCorpo`; tipos em `api/_lib/jogos/diario/definicao.js`), `fila.exemplo.js` e `fila.gerada.js` se houver fila, dados gerados do servidor;
   - `scripts/jogos/<slug>/`: `fila.mjs` (exporta `executar`) e `dados/`;
   - `docs/jogos/<slug>/`: `PLANO.md`, `api.yaml`, `curadoria.md`, `telas.md` e `README.md`, mais a ADR com o número reservado na tabela acima;
   - testes em `api/_testes/<slug>*.test.mjs`.
   - Mudança no motor vai em PR próprio de correção para a `staging`, nunca dentro do PR de um jogo.
3. Nenhuma dependência npm nova sem o "sim" do dev.
4. Testes das regras puras. As mensagens de `validarFila` citam linha e coluna (ou o número do dia), nunca o conteúdo. `refazerPartida` aceita toda partida legal e recusa a impossível. `paraOAparelho` não leva nada de outro dia, e o desafio fica em até 100 KB comprimidos.
5. Cada jogo estreia no dia em que chega à `main`, e o PR de release do jogo é quem grava essa data (D-08): jogo de fila, o `inicio` do módulo; jogo gerado, `conteudo.inicio` na definição (`api/_lib/jogos/<slug>/jogo.js`); e, nos dois, o campo `inicio` do `src/jogos/<slug>/meta.js` (o hub lê dele). As duas datas (o início do servidor, que é o `inicio` do módulo ou o `conteudo.inicio`, e o do `meta.js`) são a mesma (um teste confere). No PR do jogo, antes do release, as duas ficam em `2099-01-01` (provisória: a staging segue em ensaio e a produção não mostra o jogo). Fila real gerada por `npm run jogos:fila -- <slug>`: cifrada, sem item do exemplo, revisada pelos dois agentes. PR, commits e descrição não citam conteúdo.
6. `npm run lint`, `npx tsc -p tsconfig.app.json --noEmit`, `npm test` e `npm run build` passam, inclusive os testes de consistência, de imports e de orçamento. Em `api/_testes/diario-registro.test.mjs`, os 8 testes que hoje saem como `skip` ("quando pronto, a definição é válida…", um por vaga) passam a rodar para o seu jogo, e o da vaga vazia (`jogo_invalido`) deixa de valer para ele. A definição precisa passar em `validarDefinicao`, e `def.regras` precisa ser o mesmo objeto de `REGRAS` do cliente.
7. Na staging, em ensaio: a página abre direto; `GET desafio` responde 200 com `x-vercel-cache: HIT` na segunda leitura; uma partida completa envia o resultado e mostra a comunidade; funciona em tela de 360 px.

No servidor, use só `import` estático ou `import()` com texto literal, nunca caminho montado, e não leia arquivo em tempo de execução. Um teste-guarda recusa os dois.

## Rodar localmente

- `npm run dev` abre as telas em `http://localhost:5173/jogos/`. Sem as funções da Vercel, a API não responde: o jogo entra no modo "só neste aparelho" (escolhas salvas localmente, sem porcentagens nem rankings).
- Com a API: `vercel dev`, com as variáveis acima e um Redis de teste.
- Testes: `npm test`. A API usa Redis falso em `api/_testes/jogos.test.mjs`; o pipeline usa um Deezer falso em `scripts/jogos/disco-de-ouro/catalogo.test.mjs`.
- Imagens de compartilhar: com `npm run dev`, abra `/src/jogos/compartilhar/demo/index.html` (galeria com dados de exemplo) ou `?jogo=<slug>&caso=<n>` para ver uma em 1080×1920. A casca com a folha aberta está em `/src/jogos/diario/demo/index.html?cenario=fim`.

## Publicar o item no menu

O menu vem do CMS. Depois do deploy em produção, abra o painel `/admin` › Menu principal, adicione **Jogos** → `/jogos/` depois de **Vagas** e publique. O `PADRAO` de `src/cms/esquema.js` já tem o item, para quando o CMS não responde.

## Novo minigame

Para um jogo diário, siga o [checklist de Jogos diários](#novo-jogo-diário-checklist-do-pr). O passo a passo abaixo vale para os outros.

1. Crie `src/jogos/<slug>/` e uma entrada em `src/jogos/registro.js`.
2. Acrescente a rota em `src/jogos/Jogos.tsx`.
3. Se precisar de servidor, crie as rotas em `api/_lib/jogos/<slug>.js` e registre em `JOGOS` de `api/_lib/jogos/rotas.js`. Use a mesma função; não crie outra, por causa do limite do plano Hobby.
