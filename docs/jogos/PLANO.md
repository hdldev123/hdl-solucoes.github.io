# Plano — aba Jogos e Disco de Ouro

Planejamento de 2026-12-03 · branch `feature/jogos-disco-de-ouro` · produto `site-hdl` · agentes e ordem em [AGENTES.md](AGENTES.md) · referência de comportamento em [engenharia-reversa.md](engenharia-reversa.md)

O site ganha o item **Jogos** no menu, depois de **Vagas**. Ele leva a `/jogos/`, uma página que lista os minigames da HDL. O primeiro é o **Disco de Ouro**: a pessoa escolhe 1 música brasileira por ano, de 1970 a 2026, entre 10 opções. Depois vê quanto a comunidade concorda e leva as escolhas a um mata-mata até sobrar a sua campeã. O jogo roda **dentro do site** (Vercel + Upstash Redis, que o site já usa). O áudio são as **prévias de 30 s do Deezer**, tocadas no player do próprio jogo, e as capas também vêm do Deezer (seção 2).

## Estado da construção (2026-12-03)

Construído nesta branch (D19): contratos, API, pipeline, telas, áudio, mata-mata, imagem 9:16, função única do Caderno, rascunho do catálogo de 1970–2026 (570 músicas, critério D27) e documentação (`docs/jogos/`). Revisão de código e de segurança feitas por subagentes; os achados foram corrigidos (decisões D21, D23, D24, D25). `npm run lint`, `npm test` (413 testes), `npx tsc -p tsconfig.app.json --noEmit` e `npm run build` passam. O site fica com 11 funções serverless.

| Fase | Situação |
|---|---|
| F0 — Preparação | Feito: T0.2 (Turnstile) e T0.5 (segredo de sessão). Pendente do dev: T0.1 (plano do Upstash) e T0.4 (jurídico, opcional) |
| F1 — Contratos | Feito: [ADR-001](adr-001-disco-de-ouro.md), [OpenAPI](api-disco-de-ouro.yaml), [schema do catálogo](catalogo.schema.json), [telas](telas.md), [curadoria](curadoria.md), T1.6 (função única do Caderno) |
| F2 — Construção | Feito. Catálogo de 570 músicas aprovado pelo dev em 2026-12-03 (`revisado=sim` marcado a pedido dele; as notas de conferência e os 358 avisos do relatório ficam como roteiro para ajustes) |
| F3 — Integração | Feito no código; falta testar com a API real (`vercel dev` ou prévia da Vercel) |
| F4 — Qualidade | Revisões de código e de segurança feitas e corrigidas; falta o roteiro manual em staging (celular e desktop, inclusive iOS) |
| F5 — Lançamento | Pendente do dev (PR, versão, deploy, item "Jogos" no painel /admin) |

## 1. Decisões

| # | Decisão | Origem | Por quê |
|---|---|---|---|
| D1 | O jogo fica neste repositório, nas rotas `/jogos/`, `/jogos/disco-de-ouro/` e `/jogos/disco-de-ouro/mata-mata/`. O código só carrega quando a pessoa abre um jogo | Dev, 2026-12-03 | Sessão, limite por IP e Redis já existem. Uma publicação só, sem conta nova de hospedagem |
| D2 | Upstash Redis no lugar do D1. O "DDL do D1" vira o mapa de chaves da seção 5 (C3) | Consequência de D1 | Contadores (`HINCRBY`) e unicidade (`SET NX`) resolvem votos e mata-mata com poucos comandos |
| D3 | Áudio: prévias de 30 s do Deezer tocadas no player do jogo, direto da fonte, atrás da camada `AudioSource`. Recortes licenciados entram depois, trocando só a implementação | Dev, 2026-12-03, depois de avaliar o YouTube | Cortes de 5 s, pré-carga e controle total. O dev aceitou os pontos dos termos (seção 2) |
| D4 | Capas: as que a API do Deezer devolve para a faixa; o catálogo guarda a URL. Sem capa, a carta usa arte própria gerada pelo id | Dev, 2026-12-03 | A capa já vem casada com a faixa, e o servidor de imagens libera CORS, então entra na imagem 9:16 |
| D5 | Catálogo: rascunho por IA com fonte por linha → revisão humana por década → CSV → pipeline → JSON | Dev, 2026-12-03 | A IA erra o ano da gravação original; a revisão humana é obrigatória |
| D6 | Catálogo em `public/jogos/disco-de-ouro/catalogo.v1.json`, fora do bundle | Prompt | Trocar o catálogo é trocar um arquivo, sem mexer no código (ainda exige deploy) |
| D7 | Sessão anônima por cookie, sem login. Um voto por sessão por ano. Limite por sessão e teto por IP (D32). Cloudflare Turnstile no primeiro voto | Prompt | Antifraude mínimo para sessão anônima |
| D8 | A % do ano volta na resposta do próprio voto, ao vivo. O ranking geral usa cache de CDN de 60 s | Prompt (30–60 s) | 60 s em vez de 30 s reduz pela metade a leitura do Redis no pico |
| D9 | Mata-mata com estado `{ id, order[], choices[] }`. O chaveamento é refeito a partir dele; desfazer remove o último item de `choices`; ímpar gera bye; a campeã é enviada uma vez só | Prompt | Estado mínimo, fácil de testar e de retomar |
| D10 | As 10 cartas são embaralhadas com uma semente guardada no aparelho, combinada com o ano | Prompt ("por sessão") | O cookie é HttpOnly e o front não o lê. A semente local mantém a mesma ordem ao recarregar |
| D11 | `translate="no"` e `lang="pt-BR"` em títulos e artistas | Prompt | O tradutor do navegador traduz nomes próprios |
| D12 | Imagem de compartilhamento 9:16 (1080×1920) gerada no navegador com `<canvas>`, com as capas do Deezer | Prompt | Sem função nova e sem custo de servidor |
| D13 | Identidade visual própria, com os tokens do site. Não reaproveitar textos, fontes, paleta nem layout do original | Este plano | A mecânica é de gênero; aparência e textos do original não são nossos |
| D14 | Lógica pura (catálogo, mata-mata, embaralhar, contratos) em `.js` com JSDoc e `// @ts-check`. Telas em `.tsx` | Este plano | `npm test` é `node --test`, que roda `.js`/`.mjs`. É o mesmo padrão de `src/cms/esquema.js`, que a API também importa |
| D15 | Uma única função serverless para todos os jogos: `api/jogos/[rota].js` com `?jogo=disco-de-ouro` | Este plano | O site já tem 12 funções (risco R3). Futuros minigames reusam a mesma função |
| D17 | Documentos e contratos do jogo em `docs/jogos/`; o `.gitignore` passa de `docs/` para `docs/*` + `!docs/jogos/` | Dev, 2026-12-03 | O resto de `docs/` continua local, como antes |
| D18 | A Vercel é Hobby (limite de 12 funções): funções pequenas do Caderno são juntadas numa só para abrir espaço à função dos jogos | Dev, 2026-12-03 | Mesmo padrão de `api/cms/[rota].js` |
| D19 | Construção nesta sessão, uma frente por vez, na mesma branch e sem commit; revisão de código e de segurança por subagentes no fim | Dev, 2026-12-03 | Sem commit não há worktrees; uma frente por vez evita conflito na mesma pasta |
| D21 | Turnstile e segredo de sessão: sem a chave real, a API recusa em produção **e em prévia**; só a máquina do dev (sem `VERCEL_ENV` ou `vercel dev`) usa as chaves de teste. Fora de produção, os dados ficam em chaves próprias no Redis (`jogos-preview:…`, `jogos-local:…`) | Dev, 2026-12-03 (revisto depois da revisão de segurança) | Prévias têm URL pública; com Redis compartilhado, robôs votariam no ranking de produção |
| D22 | Crédito ao Deezer: logo no rodapé das telas do jogo e link "Ouvir no Deezer" em cada carta e na campeã | Dev, 2026-12-03 | Diretrizes do Deezer pedem o logo visível |
| D23 | O jogo não promove a marca HDL nem tem anúncio; a imagem 9:16 não traz endereço nem marca | Dev, 2026-12-03 | Termos do Deezer III.1 e III.6 |
| D24 | Ranking de campeãs: uma campeã por sessão, a do último mata-mata; trocar de campeã move o ponto | Dev, 2026-12-03 (revisão de segurança) | Uma sessão não pode inflar o ranking com ids novos |
| D25 | Votos feitos sem servidor ficam pendentes no aparelho e são reenviados quando a API volta; até lá aparecem como "ainda não contada" | Dev, 2026-12-03 (revisão de código) | Não perder votos numa queda momentânea |
| D20 | Catálogo: primeiro o critério de curadoria e o rascunho de 1970–1979 para calibrar com o dev; depois as outras décadas | Dev, 2026-12-03 | Erro de critério não se repete em 57 anos |
| D26 | O jogo vai de 1970 a **2026** (57 anos) | Dev, 2026-12-03 | Fechar o ano corrente |
| D27 | Critério do catálogo: **as mais tocadas de cada ano**, com no mínimo 3 gêneros por ano. 1970–2015: ranking anual de execução nas rádios; 2016–2026: streaming (retrospectivas do Spotify e listas da Pro-Música), completado pelo ranking de rádio do ano quando a lista de streaming não basta. O ano continua sendo o do **lançamento** da gravação original (regra 1) | Dev, 2026-12-03 | Substitui a mistura "sucesso + clássicos" (antiga regra 7) e a regra de regiões |
| D28 | Letra explícita: entra a versão limpa do Deezer; sem versão limpa, a música é trocada pela próxima da lista | Dev, 2026-12-03 | A prévia toca no site da HDL |
| D30 | De 1980 em diante, as 10 do ano são as **2 mais tocadas de cada grupo de gênero** (Funk/eletrônico, MPB/Axé, Pagode/samba, Sertanejo/forró, Rock/blues, Rap/trap); os 2 grupos menos tocados ficam com 1; grupo sem música cede a vaga à próxima mais tocada. Pop, brega e outros entram em MPB/Axé; soul em Funk/eletrônico; reggae em Rock/blues; gospel fica fora. De 1970 a 1979, mistura das mais tocadas com as mais marcantes | Dev, 2026-12-03 | Cada ano mostra a variedade de gêneros, e não só o que dominou o rádio |
| D31 | De 1980 em diante, **todo ano tem pelo menos 1 música de cada grupo**, a de mais sucesso dele no ano; as outras vagas vão para as segundas mais tocadas. Grupo fora do ranking: a mais popular dele no Deezer entre as lançadas no ano, ou um sucesso conhecido da época quando o Deezer só tem a faixa relançada. Substitui o "2 por grupo, os menos tocados ficam com 1" do D30 | Dev, 2026-12-03 | Nenhum gênero pode sumir de um ano |
| D32 | Limites da API por sessão; sem cookie, por IP (voto no limite por pessoa; sessão e leitura com 5 vezes); teto por IP de 20 vezes, com janela diária e somando com e sem cookie, só contra abuso. Ajustado depois da revisão de segurança | Dev, 2026-12-03, depois da simulação de carga | Com o limite só por IP, 10 pessoas no mesmo IP (CGNAT do celular, escola, empresa) travaram em 75 de 115 jornadas (achado BE-001) |
| D29 | Troca de música sem travar: `carregando` na hora do clique, pré-carga das prévias do ano (ou do confronto) e um clique na faixa que carrega cancela | Dev pediu ("trava ao apertar o play com outra tocando"), 2026-12-03 | Do clique ao som caiu para ~60 ms com a pré-carga |
| D33 | Revê a D23: a imagem 9:16 traz o link do jogo (`hdlsolucoes.dev.br/jogos/...`) num cartão "chamada", sem logo nem frase comercial da HDL; a legenda compartilhada também leva o link. Visual comum aos jogos em `src/jogos/compartilhar/` no estilo de cartaz impresso: cor chapada, bordas nítidas, tipografia grande, filetes e grão de papel, sem brilho nem desfoque (pedido do dev depois da primeira versão, que ficou com "cara genérica de IA") | Dev, 2026-12-05 ("imagem chamativa de divulgação para stories") | Sem o link, quem vê o story não acha o jogo. Risco com os termos do Deezer (III.1, III.6) aceito pelo dev: o domínio é da empresa, mas não há anúncio nem logo |
| D16 | Fora do MVP: edições por gênero, indicações da comunidade com rotação, perfis e títulos, "você concorda com a maioria em X de 57 anos", outros minigames | Prompt | — |

## 2. Fonte de áudio e capas

**Deezer, por decisão do dev em 2026-12-03:** prévias de 30 s tocadas no player do jogo, direto do servidor do Deezer, e capas que a API do Deezer devolve. O dev decidiu conhecendo os pontos dos termos abaixo; o risco está em R1. Não é parecer jurídico.

Testado em 2026-12-03, sem login nem chave:

- `GET https://api.deezer.com/search?q=artist:"…" track:"…"` devolve a faixa, o álbum, a capa e o link da prévia.
- O link da prévia (`cdnt-preview.dzcdn.net`) traz um token que expira no mesmo dia. Por isso o catálogo guarda só o `deezerId`, e o jogo busca o link na hora de tocar (`GET /track/{id}`).
- A API não libera CORS para o navegador, mas responde em JSONP (`output=jsonp`). O jogo usa JSONP direto do navegador, sem passar pela nossa API.
- O servidor de capas (`cdn-images.dzcdn.net`) responde com `Access-Control-Allow-Origin: *`, então as capas podem entrar no `<canvas>` da imagem 9:16.

Pontos dos [termos do Deezer](https://developers.deezer.com/termsofuse) (atualizados em 27/10/2026) e como o jogo fica:

| Cláusula | O que diz | Como o jogo fica |
|---|---|---|
| III.3 | Áudio, inclusive trechos, só pelo Widget do Deezer | Player próprio, por decisão do dev |
| III.1 e III.6 | Uso não comercial; sem jogo que apoie um negócio | O jogo não promove a marca HDL nem tem anúncio (D23) |
| III.2 | Não combinar o conteúdo com imagens | Só as capas do próprio Deezer acompanham o áudio |
| III.4 | Não montar base própria com o conteúdo | O catálogo guarda `deezerId` e a URL da capa; título, artista, ano e gênero são da nossa curadoria |
| Diretrizes | Logo do Deezer visível; nada de áudio guardado | Logo no rodapé do jogo e link "Ouvir no Deezer" por música (D22); o áudio nunca é baixado nem guardado |

Alternativas avaliadas no mesmo dia e descartadas: o Spotify proíbe jogos ("Do not create a game"); a Apple limita as prévias à promoção da loja; o YouTube exigiria um player de vídeo visível em toda tela.

O que isso muda no jogo:

- **AudioSource `deezer`.** Ao abrir um ano, busca por JSONP o link de prévia das 10 faixas, pré-carrega e toca com `<audio>`.
- **Modos.** No modo normal, toca 5 s de cada carta a partir de `inicio`. No modo rápido, toca até `duracao` segundos da carta escolhida.
- **Link expirado.** Se o link der erro de mídia, o jogo busca de novo uma vez.
- **Sem prévia.** Faixa sem prévia (`preview` vazio ou `readable: false`) mostra "Prévia indisponível" e o link para o Deezer.
- **Autoplay.** O primeiro toque em "Começar" libera o áudio no celular.
- **Ritmo.** O pipeline espaça as chamadas à API (no máximo 8 por segundo); o navegador faz 10 chamadas por ano aberto.

## 3. Arquitetura

```mermaid
flowchart LR
  subgraph NAV["Navegador"]
    MENU["Menu do site<br/>item 'Jogos' (CMS)"] --> HUB["/jogos/ · hub"]
    HUB --> JOGO["/jogos/disco-de-ouro/<br/>telas React, chunk sob demanda"]
    JOGO --> AS["AudioSource<br/>deezer | nenhum"]
    JOGO --> MM["Mata-mata<br/>funções puras"]
    JOGO --> IMG["Imagem 9:16<br/>canvas"]
    JOGO --> LS[("localStorage<br/>progresso, mata-mata,<br/>semente, volume")]
  end
  subgraph VER["Vercel"]
    CDN["CDN estática<br/>bundle + catalogo.v1.json"]
    FN["api/jogos/[rota].js<br/>função única"]
  end
  JOGO -->|"GET catálogo"| CDN
  JOGO -->|"sessao, votos, rankings, mata-mata"| FN
  FN --> REDIS[("Upstash Redis<br/>jogos:ddo:*")]
  FN -->|"siteverify no 1º voto"| TS["Cloudflare Turnstile"]
  AS -->|"JSONP /track/{id}"| DZ["API do Deezer"]
  AS -->|"prévia MP3, capas"| DZC["CDN do Deezer"]
  subgraph PIPE["Pipeline do catálogo (máquina do dev)"]
    CSV["catalogo.csv<br/>IA + revisão humana"] --> SCR["scripts/jogos/disco-de-ouro/<br/>catalogo.mjs"]
    SCR -->|"search, track, album"| DZAPI["API do Deezer"]
    SCR --> REL["relatorio.md"]
    SCR --> JSON["catalogo.v1.json"]
  end
  JSON -.->|"PR + deploy"| CDN
```

Só a função `api/jogos/[rota].js` muda a cada jogada; o catálogo e o bundle saem da CDN. O catálogo entra na função por `import` do JSON, para validar votos sem ler a CDN. O arquiteto confirma, em T1.3, que o empacotamento da Vercel inclui o arquivo; se não incluir, usa `includeFiles`, como em `api/caderno/ig/[arquivo].js`.

## 4. Pastas e donos

Cada pasta tem um único agente que escreve nela. Arquivos compartilhados do site são só do arquiteto.

```
src/jogos/
  Jogos.tsx                     ARQ  roteador de /jogos/*
  registro.js                   ARQ  lista de minigames (C8)
  Hub.tsx, jogos.css            TEL
  disco-de-ouro/
    contrato.js                 ARQ  constantes, typedefs e validações (C1, C4–C7)
    textos.js                   RED  textos da interface (ARQ cria o arquivo no esqueleto)
    catalogo.js (+ .test.mjs)   ARQ  carregar e validar o catálogo
    embaralhar.js (+ .test.mjs) TEL
    api/cliente.js              TEL  cliente HTTP
    api/falsa.js                ARQ  API em memória para as frentes trabalharem antes da real
    telas/*.tsx, *.css          TEL
    audio/                      AUD  index.js, deezer.js, nenhum.js (+ testes)
    mata-mata/                  MMC  logica.js (+ .test.mjs), Confronto.tsx, Vencedora.tsx
    compartilhar/               MMC  imagem.js, Compartilhar.tsx
api/jogos/[rota].js             API  função única
api/_lib/jogos/                 API  rotas, sessão, votos, rankings, mata-mata, turnstile
api/_testes/jogos-*.test.mjs    API escreve; QA amplia
scripts/jogos/disco-de-ouro/
  catalogo.mjs (+ .test.mjs)    CAT  pipeline
  dados/catalogo.csv            CUR rascunha; humano revisa
  dados/relatorio.md            gerado pelo pipeline
public/jogos/disco-de-ouro/
  catalogo.v1.json              gerado só pelo pipeline, nunca à mão
  catalogo.exemplo.json         ARQ  fixture de 3 anos
docs/jogos/
  adr-001-disco-de-ouro.md      ARQ
  api-disco-de-ouro.yaml        ARQ  OpenAPI 3.1
  catalogo.schema.json          ARQ
  telas.md                      UX
  curadoria.md                  CUR (dev aprova)
  plano-de-testes.md            QA
  README.md                     RED
Compartilhados (só ARQ):        src/App.jsx, vercel.json, src/cms/esquema.js (PADRAO do menu),
                                api/_lib/limite.js, package.json
```

## 5. Contratos compartilhados

Os contratos ficam prontos e congelados no portão G1, antes das frentes paralelas. Depois disso, só o arquiteto muda um contrato: sobe a versão, avisa as frentes afetadas e registra a mudança no ADR.

### C1 — Catálogo

Entrada do pipeline (`scripts/jogos/disco-de-ouro/dados/catalogo.csv`, UTF-8, vírgula):

| Coluna | Obrigatória | Regra |
|---|---|---|
| `ano` | sim | 1970–2026: ano de lançamento da gravação original |
| `titulo` | sim | Como no lançamento, 1–120 caracteres |
| `artista` | sim | Intérprete da gravação original, 1–120 caracteres |
| `genero` | sim | Lista fechada em `GENEROS` (`contrato.js`): `mpb`, `samba`, `bossa-nova`, `rock`, `pop`, `soul`, `sertanejo`, `forro`, `axe`, `pagode`, `funk`, `rap`, `trap`, `gospel`, `brega`, `reggae`, `eletronica`, `outros` |
| `deezer_id` | não | Fixa a faixa do Deezer escolhida pelo revisor. Vazio: o pipeline busca por título e artista |
| `inicio` | não | Segundo dentro da prévia de 30 s em que o trecho começa; padrão 0 |
| `fonte` | sim | Onde a IA ou a pessoa confirmou o ano (link) |
| `revisado` | sim | `sim` ou `nao`. O pipeline recusa `nao` no modo final |

Saída (`public/jogos/disco-de-ouro/catalogo.v1.json`):

```json
{
  "versao": 1,
  "jogo": "disco-de-ouro",
  "edicao": "todos-os-generos",
  "geradoEm": "2026-12-15T12:00:00Z",
  "anos": {
    "1970": [
      {
        "id": "song-1970-titulo-de-exemplo",
        "titulo": "Título de Exemplo",
        "artista": "Artista de Exemplo",
        "genero": "mpb",
        "audio": { "fonte": "deezer", "deezerId": 543138072, "inicio": 0, "duracao": 20 },
        "capa": "https://cdn-images.dzcdn.net/images/cover/<32 hex>/250x250-000000-80-0-0.jpg"
      }
    ]
  }
}
```

- `id`: `song-<ano>-<slug do título>`, regex `^song-(19[7-9][0-9]|20[0-2][0-9])-[a-z0-9]+(-[a-z0-9]+)*$`. O ano do id é igual à chave do ano. Em colisão, acrescenta `-<slug do artista>`.
- **O id é imutável depois de publicado:** os votos apontam para ele. Música retirada sai do JSON, mas os votos dela ficam no Redis.
- `audio` é `null` quando a faixa não tem prévia no Deezer; a carta mostra a contingência. `inicio + duracao` cabe nos 30 s da prévia.
- `capa` é a URL do servidor de imagens do Deezer (`cdn-images.dzcdn.net` ou `e-cdns-images.dzcdn.net`) ou `null`.
- Modo final: exatamente 57 anos × 10 músicas, sem id nem par título+artista repetido. O modo exemplo aceita menos anos.
- O JSON Schema fica em `docs/jogos/catalogo.schema.json`. A mesma validação está em `contrato.js` e é usada pelo pipeline, pelo front e pela API.

### C2 — API HTTP

Base `/api/jogos/{rota}?jogo=disco-de-ouro`, com `rota` ∈ `sessao`, `votos`, `rankings`, `mata-mata`. O contrato completo fica em `docs/jogos/api-disco-de-ouro.yaml` (OpenAPI 3.1, T1.2).

- **Erros:** `{ "erro": "Mensagem em português.", "codigo": "ano_invalido" }`. Estende o `{ erro }` de `api/_lib/http.js`.
- **POST** exige `Content-Type: application/json` (proteção anti-CSRF que o site já usa).
- **Cookie:** `hdl_jogos`, com `HttpOnly; Secure; SameSite=Lax; Path=/api/jogos; Max-Age=15552000` (180 dias). Valor `<sid>.<hmac>`: `sid` tem 128 bits aleatórios em base64url, assinado com HMAC-SHA256 e `JOGOS_SEGREDO_SESSAO`. O cookie nasce no primeiro voto e é renovado a cada voto, junto com os dados no Redis.
- **Parâmetros:** query fora da lista de cada rota (`jogo`; `ano` no DELETE; `limite` ∈ {10, 50, 100}) recebe 400 `parametro_invalido`, para ninguém furar o cache da CDN.

| Método e rota | Uso | Entrada | Resposta de sucesso | Erros | Cache |
|---|---|---|---|---|---|
| `GET sessao` | Ler a sessão. Sem cookie, devolve vazia e não cria nada | — | 200 `{ "escolhas": {"1970": "song-1970-…"}, "anoParaContinuar": 1971, "verificado": false }` | 429, 503 | `no-store` |
| `POST votos` | Registrar ou trocar o voto do ano | `{ "ano": 1974, "musicaId": "song-1974-…", "turnstile": "<token, só no 1º voto>" }` | 200 `{ "ano": 1974, "total": 1234, "opcoes": [{ "id", "votos", "percentual" }] }` com as 10 opções, ao vivo | 400 `ano_invalido` / `opcao_invalida`; 403 `verificacao_necessaria` / `verificacao_falhou`; 415; 429 com `Retry-After`; 503 | `no-store` |
| `DELETE votos` | Retirar o voto do ano | `?ano=1974` | 204 | 400; 404 `sem_voto`; 429 | `no-store` |
| `GET rankings` | Ranking de todos os anos | — | 200 `{ "atualizadoEm", "anos": [{ "ano", "total", "top": [7 × { "id", "votos", "percentual" }], "resto": [3 × …] }] }` | 400 `parametro_invalido`; 503 | `public, s-maxage=30, stale-while-revalidate=30` (no máximo 60 s) |
| `POST mata-mata` | Registrar a campeã da sessão (uma por sessão, D24) | `{ "id": "<uuid v4>", "campeaoId": "song-…", "participantes": 57 }` | 201 `{ "registrado": true }` (nova campeã; a anterior perde o ponto) ou 200 `{ "registrado": false, "motivo": "ja_registrada" }` | 400 `id_invalido` / `opcao_invalida` / `participantes_invalido` (mais participantes que votos da sessão); 422 `campeao_sem_voto`; 429 | `no-store` |
| `GET mata-mata` | Ranking de campeãs (`total` = sessões com campeã) | `?limite=10`, `50` ou `100` (padrão 50) | 200 `{ "atualizadoEm", "total", "itens": [{ "id", "vitorias", "percentual" }] }` | 400 `parametro_invalido`; 503 | `public, s-maxage=30, stale-while-revalidate=30` |

- Títulos e artistas não vêm da API: o front junta os ids com o catálogo. Isso mantém as respostas pequenas.
- O ano em que a pessoa parou é derivado dos votos (primeiro ano sem voto). Por isso não há `POST sessao` a cada ano, o que economiza 57 escritas por partida.
- **Turnstile:** o primeiro voto de uma sessão sem `verificado` exige `turnstile`. A API confere em `siteverify` com `TURNSTILE_SECRET_KEY` e grava `verificado=1` na sessão.
- **Limites por pessoa (D32):** `jogos-votar` 120 por 10 min e 1.500 por dia; `jogos-sessao` 60/min; `jogos-leitura` 120/min; `jogos-mata-mata` 10/h. Com cookie de sessão válido, contam por sessão; sem cookie, pelo IP (`LIMITES_SEM_SESSAO_JOGOS`: voto no limite por pessoa, porque sem cookie só vem o primeiro voto de cada pessoa; sessão e leitura com 5 vezes, para várias pessoas novas na mesma rede; mata-mata 10/h). Nos dois casos, o IP tem um teto 20 vezes o limite por pessoa, com janela diária nos votos, somando requisições com e sem cookie (`TETO_POR_IP_JOGOS`).

### C3 — Dados no Redis (substitui o DDL do D1)

| Chave | Tipo | Conteúdo | Validade |
|---|---|---|---|
| `jogos:ddo:s:{sid}` | hash | `criadaEm`, `verificado` | 180 dias, renovada a cada voto |
| `jogos:ddo:s:{sid}:v` | hash | `{ano}` → `musicaId` | 180 dias, renovada a cada voto |
| `jogos:ddo:votos` | hash | `{ano}:{musicaId}` → contagem (até 560 campos) | sem validade |
| `jogos:ddo:mm:s:{sid}` | string | Campeã atual da sessão (D24), trocada num script Lua que move o ponto | 180 dias |
| `jogos:ddo:mm:vitorias` | zset | `musicaId` → vitórias | sem validade |
| `jogos:ddo:mm:total` | inteiro | mata-matas concluídos | sem validade |
| `jogos:rl:{acao}:{quem}:{janela}:{indice}` | inteiro | limite via `verificarLimite`; `{quem}` é `s-{sid}` (por sessão), `ip-{ipHash}` (teto do IP de quem tem sessão) ou `{ipHash}` (sem sessão) | a janela + 5 s |

O prefixo `jogos` vale para produção. Os outros ambientes usam `jogos-preview`, `jogos-development` ou `jogos-local` no lugar dele (D21), então nada de prévia chega ao ranking de produção.

- **Voto atômico:** um script Lua (`EVAL`) lê o voto anterior da sessão. Se for igual, não faz nada; senão, grava o novo, faz `HINCRBY -1` no antigo e `+1` no novo. Devolve o `HMGET` das 10 opções do ano. Isso garante um voto por sessão por ano sem corrida.
- **Rankings:** um `HGETALL jogos:ddo:votos` (1 comando) monta os 57 anos.
- **`api/_lib/limite.js`:** ganha um parâmetro de prefixo, com `caderno` como padrão, para o Caderno não mudar.
- **Custo estimado:** cerca de 300 comandos por partida completa (57 votos × ~5 comandos, mais sessão e mata-mata). O ranking custa no máximo 1 comando por região da CDN a cada 60 s. O plano do Upstash é pendência (T0.1).
- **LGPD:** o `sid` é pseudônimo; os votos agregados não guardam o `sid`; o IP só existe em hash, por no máximo um dia.

### C4 — AudioSource

```js
/**
 * @typedef {{ fonte: 'deezer', deezerId: number, inicio: number, duracao: number }} Faixa
 * @typedef {'pronto'|'carregando'|'tocando'|'pausado'|'terminou'|'bloqueado'|'erro'} TipoEvento
 * @typedef {{ tipo: TipoEvento, faixa?: Faixa, codigo?: 'indisponivel'|'rede'|'expirada' }} EventoAudio
 *
 * @typedef {Object} AudioSource
 * @property {'deezer'|'nenhum'} tipo
 * @property {() => void} desbloquear   chamar de forma síncrona no toque da pessoa (libera o áudio no iOS)
 * @property {(faixas: Faixa[]) => Promise<void>} preparar   busca os links de prévia (que expiram) e pré-carrega
 * @property {(faixa: Faixa, opcoes?: { segundos?: number }) => Promise<void>} tocar   trecho de inicio a inicio+segundos
 * @property {() => void} pausar
 * @property {(volume: number) => void} definirVolume   0 a 100
 * @property {(ouvinte: (e: EventoAudio) => void) => () => void} aoEvento   devolve a função de cancelar
 * @property {(faixa: Faixa | null) => boolean} disponivel
 * @property {() => void} destruir
 */
```

- `criarAudioSource(tipo)` fica em `audio/index.js`.
- O evento `bloqueado` (autoplay) faz a tela mostrar "Toque para ouvir".
- O evento `erro` faz a carta mostrar "Prévia indisponível" com o link "Ouvir no Deezer".
- Link de prévia expirado: a fonte busca de novo uma vez antes de emitir `erro` com `codigo: 'expirada'`.
- Só uma faixa toca por vez: `tocar` interrompe a anterior e emite `pausado` para ela.
- `carregando` sai no mesmo instante do `tocar`, para a tela mostrar a troca antes do som chegar. Um segundo `tocar` na faixa que ainda carrega não recomeça o carregamento.
- `preparar` pré-carrega as 10 prévias do ano num `<audio>` mudo (o Deezer serve as prévias com `Cache-Control: public`), então o play seguinte começa quase na hora. Com "economia de dados" ligada no aparelho, não pré-carrega.

### C5 — Mata-mata

```js
/** @typedef {{ key: string, id: string, ano: number }} Participante   key = `${ano}:${id}` */
/** @typedef {{ versao: 1, id: string, jogo: 'disco-de-ouro', order: Participante[], choices: string[] }} EstadoMataMata */

criarMataMata(escolhas, aleatorio = Math.random)   // escolhas { ano: id }, pelo menos 2; embaralha order
montarChave(estado)   // { rodadas, confrontoAtual: [Participante, Participante] | null, rodadaAtual, restantes, campea: Participante | null }
escolher(estado, key) // acrescenta key a choices; recusa key fora do confronto atual
desfazer(estado)      // remove o último item de choices
```

- **Bye:** numa rodada com número ímpar, o último participante da ordem daquela rodada passa direto.
- **Casos que os testes precisam cobrir:** 57 participantes dão 56 confrontos em 6 rodadas; 56 dão 55. 7 participantes dão 3 confrontos e 1 bye na primeira rodada. 2 participantes dão 1 confronto.
- **Envio:** quando sai a campeã, o front chama `POST mata-mata` uma vez e marca o `id` em `hdl-jogos:ddo:mm-enviados`. O servidor também deduplica pelo `id`.

### C6 — Chaves no localStorage

| Chave | Conteúdo |
|---|---|
| `hdl-jogos:ddo:progresso` | `{ versao: 1, escolhas: { ano: id }, somenteAparelho: boolean, pendentes: string[] }`: cópia local, modo sem API e anos ainda não enviados (D25) |
| `hdl-jogos:ddo:semente` | Inteiro de 32 bits, criado na primeira visita (D10) |
| `hdl-jogos:ddo:mata-mata` | `EstadoMataMata` |
| `hdl-jogos:ddo:mm-enviados` | Lista de `<id do mata-mata>:<campeã>` já registrados |
| `hdl-jogos:ddo:volume` | 0 a 100 |
| `hdl-jogos:ddo:modo-rapido` | `true` ou `false` |

Mudança no mata-mata feita em outra aba chega pelo evento `storage`, e a tela avisa.

### C7 — Rotas e navegação

- `src/App.jsx`: `pathname.startsWith('/jogos/')` carrega `src/jogos/Jogos.tsx` sob demanda, como o Caderno.
- `vercel.json`: rewrite de `/jogos/:path*` para `/index.html`.
- Rotas: `/jogos/` (hub), `/jogos/disco-de-ouro/` (menu, anos, resultados, escolhas e rankings como estado interno) e `/jogos/disco-de-ouro/mata-mata/`.
- **Item do menu:** o texto e o destino dos links vêm do CMS (seção `menu`, até 8 links; hoje são 5). "Jogos" → `/jogos/` entra pelo painel `/admin`, depois do deploy em produção (T5.3). O `PADRAO` de `src/cms/esquema.js` também ganha o item, para o caso de o CMS não responder.

### C8 — Registro de minigames

```js
// src/jogos/registro.js
export const JOGOS = [
  { slug: 'disco-de-ouro', titulo: 'Disco de Ouro', resumo: '<texto do redator>', rota: '/jogos/disco-de-ouro/', status: 'disponivel' },
];
```

O hub lista o registro. Um minigame novo é uma entrada aqui, uma pasta em `src/jogos/<slug>/` e, se precisar de servidor, um valor novo de `jogo` na função única.

## 6. Mapa de telas

```mermaid
flowchart TD
  M["Menu do site · Jogos"] --> H["/jogos/ · Hub"]
  H --> DM["/jogos/disco-de-ouro/ · Menu do jogo"]
  DM -->|"Novo ou Continuar"| A["Ano · normal ou rápido"]
  A -->|"Salvar"| R["Resultado do ano · % ao vivo"]
  R -->|"Toque para continuar"| A
  A -->|"Ano anterior"| A
  R -->|"depois de 2026"| E["Suas escolhas"]
  DM --> P["Pular para o ano"] --> A
  DM --> RK["Rankings"]
  DM --> E
  E --> SH["Compartilhar 9:16"]
  E -->|"2 anos ou mais"| MM["/jogos/disco-de-ouro/mata-mata/ · Confronto"]
  DM -->|"2 anos ou mais"| MM
  MM -->|"Ficar com esta"| MM
  MM -->|"último confronto"| V["Vencedora + ranking de campeãs"]
  V --> SH
```

| Tela | Onde | Mostra | Ações | Estados que a especificação cobre |
|---|---|---|---|---|
| Hub | `/jogos/` | Cartões do registro de minigames | Abrir jogo | Um jogo só; jogo "em breve" |
| Menu do jogo | `/jogos/disco-de-ouro/` | Nome, regra em uma frase, progresso (X de 57), regra de curadoria | Continuar, Novo, Pular para o ano, Suas escolhas, Rankings, Mata-mata | Primeira visita; sem API (modo só no aparelho) |
| Ano | estado interno | Ano, 10 cartas com capa, título, artista, gênero e "Ouvir no Deezer" | Modo rápido, Salvar, Ano anterior, volume, Espaço pausa | Carregando catálogo; "Toque para começar" (autoplay); prévia indisponível; Turnstile no 1º voto |
| Resultado do ano | estado interno | % de cada carta, escolhida em destaque | Toque para continuar | Sem rede: escolha salva no aparelho, sem % |
| Pular para o ano | sobreposição | Grade de 1970 a 2026, ✓ nos anos escolhidos | Abrir ano | — |
| Suas escolhas | estado interno | Ano, título e artista de cada escolha | Compartilhar, Salvar como texto, Começar mata-mata | Nenhuma escolha ainda |
| Rankings | estado interno | Líder de cada década (6), top 7 por ano com barra e "mais 3", marca "seu voto" | Fechar | Sem votos ainda; atualizado há X s |
| Confronto | `/jogos/disco-de-ouro/mata-mata/` | 2 cartas com capa, "VS", "Rodada N · X restantes" | Ficar com esta, Voltar um confronto, Limpar | Retomar ou recomeçar; mudou em outra aba |
| Vencedora | mesma rota | Campeã em destaque, "Ouvir no Deezer" e ranking de campeãs | Compartilhar, Recomeçar | Envio falhou (tenta de novo, sem duplicar) |
| Compartilhar | folha | Prévia da imagem 9:16 | Compartilhar (Web Share API com arquivo), Baixar | Sem Web Share: só baixar |

## 7. Fases e tarefas

Siglas dos agentes em [AGENTES.md](AGENTES.md). Toda tarefa cabe em até 1 dia. O caminho crítico é **G1 → pipeline → curadoria humana → catálogo real → qualidade → lançamento**; as telas, a API, o áudio e o mata-mata correm em paralelo enquanto a curadoria anda.

### F0 — Preparação (dev; não bloqueia F1)

| Id | Tarefa | Quem | Pronto quando |
|---|---|---|---|
| T0.1 | Confirmar o plano e a cota do Upstash. A Vercel é Hobby (respondido em 2026-12-03): ver T1.6 | DEV | Resposta anotada na seção 10 |
| T1.6 | Juntar funções pequenas do Caderno numa só (`api/caderno/[rota].js`) sem mudar as URLs nem o comportamento; ajustar os testes | ARQ | Testes do Caderno passam; contagem de funções ≤ 11 antes da função dos jogos |
| T0.2 | Criar o site no Cloudflare Turnstile; pôr `TURNSTILE_SECRET_KEY` e `VITE_TURNSTILE_SITE_KEY` na Vercel (staging e produção) | DEV | Variáveis criadas |
| T0.3 | ~~Chave da YouTube Data API~~: cancelada, o Deezer não exige chave para busca | — | — |
| T0.4 | Consulta jurídica recomendada: prévias do Deezer em player próprio e capas num jogo no site da HDL (termos III.1 a III.6) | DEV + advogado | Parecer recebido, ou o dev registra que segue sem parecer |
| T0.5 | Criar `JOGOS_SEGREDO_SESSAO` na Vercel; conferir a lista do exemplo (30 músicas de 1970, 1990 e 2025) que o ARQ escolheu | DEV | Segredo criado; lista conferida |

### F1 — Contratos (sequencial; termina no portão G1)

| Id | Tarefa | Quem | Depende de | Pronto quando |
|---|---|---|---|---|
| T1.1 | ADR-001; contrato do catálogo: JSON Schema, `contrato.js`, `catalogo.js`; fixture de 3 anos (1970, 1990, 2025) | ARQ | — | `node --test` valida a fixture e recusa 6 casos inválidos |
| T1.2 | OpenAPI 3.1 da C2; mapa de chaves C3; limites por IP; modelo de ameaças curto | ARQ + SEG | T1.1 | Checklist de `/hdl-engenharia:desenvolvimento-api-rest` aplicado; SEG sem bloqueio |
| T1.3 | Interfaces C4–C8 em JSDoc. Esqueleto: rotas `/jogos/*`, rewrite, páginas vazias, `api/falsa.js`, `api/jogos/[rota].js` respondendo 501. Confirmar que o catálogo entra no pacote da função | ARQ | T1.1 | `npm run lint`, `npm test` e `npm run build` passam; `/jogos/` abre em `npm run dev` |
| T1.4 | Especificação das telas com `/hdl-produto:ui-ux`: estados, acessibilidade, tokens do site, cartas com capa, créditos do Deezer, imagem 9:16 | UX | T1.1 | `docs/jogos/telas.md` cobre as 10 telas e os estados da seção 6 |
| T1.5 | Critério de curadoria: regra do ano, mistura de gêneros por década, fontes aceitas, o que não entra | CUR; DEV aprova | — | Dev aprova `docs/jogos/curadoria.md` |
| G1 | Portão: conferir C1–C8 contra este plano e congelar (registrado no ADR-001; sem commit, D19) | REV | T1.1–T1.4 | REV sem achado bloqueante |

### F2 — Construção (uma frente por vez nesta sessão, D19; as dependências entre tarefas valem igual)

| Id | Tarefa | Quem | Depende de |
|---|---|---|---|
| T2.1 | Hub a partir do registro; layout do jogo (cabeçalho, tema claro e escuro, rodapé com o logo do Deezer e o aviso de privacidade) | TEL | G1 |
| T2.2 | Menu do jogo, sessão pela API falsa, modo só no aparelho, Pular para o ano | TEL | T2.1 |
| T2.3 | Tela do ano: cartas com capa, embaralhar por semente, modo rápido, revelação carta a carta (AudioSource falsa), Salvar, Ano anterior | TEL | T2.2 |
| T2.4 | Resultado do ano com %, avanço e fim em 2026; Suas escolhas | TEL | T2.3 |
| T2.5 | Rankings: líderes por década, top 7 + "mais 3", "seu voto" | TEL | T2.2 |
| T2.6 | Acessibilidade e celular: teclado, foco, `aria-live` nas %, alvos de toque, `prefers-reduced-motion`, `translate="no"` | TEL | T2.4, T2.5 |
| T2.7 | Função única, despachante, sessão por cookie assinado (`GET sessao`), prefixo em `limite.js` | API | G1 |
| T2.8 | `POST` e `DELETE votos` com script Lua, validação contra o catálogo, % na resposta | API | T2.7 |
| T2.9 | Turnstile no 1º voto; limites por IP calibrados (meio dia) | API | T2.8, T0.2 |
| T2.10 | `GET rankings` com cache de CDN; `POST` e `GET mata-mata` (`SET NX`, `ZINCRBY`) | API | T2.8 |
| T2.11 | AudioSource `deezer`: JSONP de `/track/{id}`, link novo a cada ano, pré-carga, `<audio>` com cortes, link expirado busca de novo, sem prévia emite `erro`, autoplay bloqueado emite `bloqueado` | AUD | G1 |
| T2.12 | AudioSource `nenhum`; fila do modo normal (5 s por carta, pular, segurar para pular em silêncio, Espaço pausa); volume salvo | AUD | T2.11 |
| T2.13 | Rascunho do CSV de 1970 a 1997 (280 linhas), com fonte por linha e `revisado=nao` | CUR | T1.5 |
| T2.14 | Rascunho do CSV de 1980 a 2026 (470 linhas) | CUR | T1.5 |
| T2.15 | Pipeline: CSV → validação C1 → busca no Deezer (search, track, album) → `relatorio.md` → JSON; testes | CAT | G1 |
| T2.16 | Avisos no relatório (coletânea, ao vivo, remaster, ano do álbum diferente, título divergente, sem prévia) e `--verificar`, que confere se as faixas do catálogo publicado ainda têm prévia (meio dia) | CAT | T2.15 |
| T2.17a–f | Curadoria humana, uma década por dia (anos 70, 80, 90, 2000, 2010, 2020): conferir ano e artista, resolver os avisos do relatório (fixar `deezer_id` quando a faixa achada não é a gravação original), marcar `revisado=sim` | DEV ou pessoa indicada | T2.13, T2.14, T2.16 |
| T2.18 | Funções puras do mata-mata e testes (57, 56, 7 e 2 participantes; desfazer; key fora do confronto) | MMC | G1 |
| T2.19 | Telas do confronto e da vencedora; retomar ou limpar; aviso de outra aba; envio único da campeã | MMC | T2.18 |
| T2.20 | Imagem 9:16 das escolhas e da campeã (canvas, capas do Deezer, arte própria quando faltar capa); Web Share API com arquivo; baixar; salvar como texto | MMC | T2.18 |
| T2.21 | Plano de testes a partir da seção 8 e dos contratos | QA | G1 |
| T2.22 | Testes de contrato: catálogo e API com Redis falso, no padrão de `api/_testes` | QA | T2.21, T2.8 |
| T2.23 | Textos de todas as telas, erros e avisos; aviso de privacidade do jogo | RED | T1.4 |

### F3 — Integração (ARQ)

| Id | Tarefa | Depende de | Pronto quando |
|---|---|---|---|
| T3.1 | Trocar a API falsa pela real; Turnstile no front | F2 de TEL, API e MMC | Partida completa em `npm run dev` com Redis de teste |
| T3.2 | Ligar a AudioSource `deezer` nas telas do ano e do confronto; conferir os créditos do Deezer | T3.1, T2.12 | Roteiro do player passa no celular e no desktop |
| T3.3 | Trocar a fixture pelo catálogo real (relatório sem pendências); `Cache-Control` do JSON; "Jogos" no `PADRAO` do menu (meio dia) | T2.17a–f | `catalogo.v1.json` passa o modo final |

### F4 — Qualidade

| Id | Tarefa | Quem | Pronto quando |
|---|---|---|---|
| T4.1 | Rodar o plano de testes; roteiro manual em staging (Chrome no Android, Safari no iOS, desktop) | QA | Relatório com o resultado real |
| T4.2 | Revisar `git diff main...HEAD` contra este plano | REV | Nenhum achado "bloqueia" aberto |
| T4.3 | Revisão de segurança e LGPD: cookie, IP, Turnstile, Redis, chamadas ao Deezer, aviso de privacidade (meio dia) | SEG | Nenhum achado bloqueante |
| T4.4 | Simulação de pico de votos (`/hdl-engenharia:simulacao-usuarios-simultaneos`), **só com o "sim" do dev** | QA | Latência e comandos do Redis dentro da cota |
| T4.5 | `docs/jogos/README.md` (como rodar o pipeline e a verificação mensal) e notas da versão (meio dia) | RED | Revisado pelo ARQ |

### F5 — Lançamento (dev)

| Id | Tarefa | Depende de |
|---|---|---|
| T5.1 | PR `feature/jogos-disco-de-ouro` → `staging`; teste em staging | F4 |
| T5.2 | `chore(release): versão 1.10.0`; PR `staging` → `main`; merge e deploy | T5.1, T0.4 |
| T5.3 | Depois do deploy em produção: painel `/admin` › Menu principal › adicionar "Jogos" → `/jogos/` depois de "Vagas" › publicar (conteúdo, sem deploy) | T5.2 |
| T5.4 | (opcional) Divulgação com `/hdl-gestao:marketing` | T5.3 |

## 8. Critérios de aceite do MVP

- [ ] O menu do site mostra "Jogos" depois de "Vagas" e leva a `/jogos/`, que lista o Disco de Ouro.
- [ ] Os 57 anos (1970–2026) têm 10 cartas cada; a ordem das cartas é embaralhada e continua a mesma ao recarregar no mesmo aparelho.
- [ ] Cada sessão tem um voto por ano. Trocar o voto move a contagem, e votar de novo na mesma música não conta duas vezes.
- [ ] Depois de salvar, a % das 10 opções aparece na hora, já com o próprio voto.
- [ ] O primeiro voto da sessão passa pelo Turnstile. Estourar o limite da sessão (ou o teto do IP) devolve 429 com `Retry-After`; outra sessão no mesmo IP continua jogando.
- [ ] O ranking mostra o líder de cada década e o top 7 + 3 por ano, com no máximo 60 s de atraso.
- [ ] O mata-mata abre com 2 anos ou mais. Com 57 participantes são 56 confrontos em 6 rodadas. Desfazer volta um confronto. Número ímpar dá bye. Reenviar o mesmo mata-mata não conta de novo.
- [ ] A imagem 9:16 (1080×1920) das escolhas e da campeã usa as capas do Deezer; dá para compartilhar no celular ou baixar.
- [ ] Títulos e artistas têm `translate="no"` e `lang="pt-BR"`.
- [ ] Sem API, o jogo continua no modo só no aparelho e avisa que as % estão indisponíveis.
- [ ] Uma prévia toca por vez; o modo normal toca 5 s de cada carta; faixa sem prévia mostra o aviso e o link "Ouvir no Deezer".
- [ ] O rodapé do jogo traz o logo do Deezer e o aviso de privacidade; cada carta e a campeã têm "Ouvir no Deezer".
- [ ] `npm run lint`, `npm test` e `npm run build` passam.

## 9. Riscos

| # | Risco | Impacto | Como reduzir |
|---|---|---|---|
| R1 | Termos do Deezer: o player próprio contraria a III.3, e um jogo num site de empresa esbarra em III.1 e III.6 | Acesso cortado pelo Deezer ou pedido de retirada | Decisão consciente do dev; nada de áudio guardado; crédito e link por música; sem promoção da marca (D23); a AudioSource troca de fonte sem mexer nas telas; consulta jurídica recomendada (T0.4) |
| R2 | Faixa sem prévia, retirada do Deezer ou trocada por versão de coletânea | Carta muda ou capa errada | Pipeline confere e avisa; `--verificar` periódico; a carta cai na contingência |
| R3 | O site já tem 12 funções serverless (11 do Caderno + 1 do CMS); o plano Hobby da Vercel limita a 12, e o site é Hobby | Deploy recusado | T1.6 (D18). Se for Hobby: consolidar funções do Caderno numa só, como o CMS já fez (`api/cms/[rota].js`), numa tarefa à parte antes de F3, ou subir de plano. Resolver antes do primeiro push da branch, porque a Vercel faz deploy de prévia a cada push |
| R4 | Custo do Upstash num pico viral (o original teve 142 mil votos só em 1970) | Conta paga ou cota estourada | ~300 comandos por partida; ranking em 1 comando com cache de 60 s; sem escrita em `GET sessao`; limites por sessão e teto por IP (cada requisição com sessão faz 1 INCR a mais, para o teto); plano pago com teto de orçamento no Upstash (T0.1), porque o mesmo Redis atende o CMS e o Caderno; T4.4 mede |
| R5 | Votos falsos | Ranking distorcido | Turnstile no 1º voto de cada sessão, um voto por sessão e ano, limite por sessão, voto sem sessão no limite por pessoa e teto por IP com janela diária (D32) |
| R6 | A IA erra o ano da gravação original ou inventa faixa | Catálogo errado e reclamação | Fonte por linha, revisão humana por década, `revisado=sim` obrigatório no modo final |
| R7 | Autoplay bloqueado, principalmente no celular | Prévia não toca | "Começar" com toque, evento `bloqueado` e mensagem "Toque para ouvir" |
| R8 | LGPD: as chamadas ao Deezer (JSONP, prévias e capas) saem do navegador do visitante, com o IP dele | Exposição legal | Nada do Deezer carrega antes de abrir o jogo; aviso de privacidade cita o Deezer; T4.3 |
| R9 | Parecer demais com o jogo original | Problema de imagem e de direito | D13: identidade, nome e textos próprios; a mecânica fica |
| R10 | Mudar um id de música apaga os votos dela | Ranking perde histórico | Id imutável (C1); remoção não apaga contagens |
| R11 | Se staging e produção usarem o mesmo Redis do CMS, o item do menu aparece em produção antes do jogo existir lá | Link quebrado | T5.3 só depois do deploy em produção |
| R12 | Curadoria polêmica (faltou gênero ou região) | Reclamação pública | Publicar a regra de curadoria no menu do jogo; indicações da comunidade depois do MVP |
| R13 | ~~`docs/` no `.gitignore`~~ | — | Resolvido por D17 |

## 10. Pendências do dev

- [x] `docs/` no `.gitignore`: resolvido por D17.
- [x] Plano da Vercel: Hobby → T1.6 (D18).
- [ ] Plano e cota do Upstash (T0.1).
- [x] Contas e chaves (T0.2, T0.5), feito em 2026-12-03: widget "Disco de Ouro" no Cloudflare Turnstile (modo Gerenciado; hosts `www.hdlsolucoes.dev.br`, `hdlsolucoes.dev.br`, `hdl-solucoes-mu.vercel.app` e `hdl-solucoes-git-staging-hdlsolucoes-projects.vercel.app`). Na Vercel, `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`, `JOGOS_SEGREDO_SESSAO` e `CADERNO_SALT` existem em Production e Preview (conferido com `vercel env ls`).
- [ ] Logo oficial do Deezer: hoje há um logo provisório em `src/jogos/disco-de-ouro/ui.tsx` (`LogoDeezer`).
- [x] Catálogo de 1970–2026: aprovado pelo dev em 2026-12-03. As notas (`nota`) e o relatório continuam valendo como roteiro de ajustes: trocar uma música publicada apaga os votos dela.
- [ ] Em janeiro de 2027, refazer 2026 com a lista anual da Pro-Música (hoje é a do 1º semestre).
- [ ] Consulta jurídica sobre o uso do Deezer (T0.4), ou registro de que segue sem ela.
- [ ] Quem faz a curadoria humana (T2.17) e aprova `docs/jogos/curadoria.md`.
- [ ] Texto final do item do menu ("Jogos") e do resumo do Disco de Ouro no hub.
- [ ] Conferir a lista do exemplo (T0.5).
