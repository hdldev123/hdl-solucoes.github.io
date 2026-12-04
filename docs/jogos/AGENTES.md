# Agentes — aba Jogos e Disco de Ouro

Planejamento de 2026-12-03 · roteado por `/hdl:cerebro-central` · plano técnico em [PLANO.md](PLANO.md)

São 12 papéis, todos criados a partir dos agentes da HDL, mais o dev. A ordem tem três tempos:

1. O arquiteto escreve e congela os contratos (fase F1, portão G1).
2. As frentes constroem contra esses contratos e contra uma API e um áudio falsos. Por decisão do dev (PLANO D19), nesta rodada elas rodam uma por vez, nesta sessão e na mesma branch, sem commit; os papéis e as pastas continuam valendo.
3. O arquiteto integra, a qualidade revisa, e o dev publica.

Ninguém faz push, PR, merge nem deploy: isso é do dev.

## Cadeia de skills

Cadeia de "funcionalidade nova" da `/hdl:cerebro-central`, aplicada a esta demanda:

1. `/hdl-ecossistema:site-hdl`: contexto e regras do site (carregada).
2. `/hdl-produto:requisitos-prd`: **pulada**. As decisões vieram do dev, e os critérios de aceite estão no [PLANO §8](PLANO.md#8-critérios-de-aceite-do-mvp).
3. `/hdl-produto:ui-ux`: especificação das telas (T1.4).
4. `/hdl-produto:arquitetura-software`: ADR e contratos (T1.1 a T1.3).
5. `/hdl-engenharia:fluxo-desenvolvimento` com `/hdl-engenharia:desenvolvimento-api-rest`: construção e integração (F2, F3).
6. `/hdl-qualidade:qa-testes`: plano e execução dos testes (T2.21, T2.22, T4.1).
7. `/hdl-qualidade:revisao-codigo`: portão dos contratos e revisão final (G1, T4.2).
8. `/hdl-engenharia:seguranca-aplicacoes` e `/hdl-operacao:lgpd-compliance`: cookie, IP, Turnstile, chamadas ao Deezer (T1.2, T4.3).
9. `/hdl-engenharia:simulacao-usuarios-simultaneos`: pico de votos, só com o "sim" do dev (T4.4).
10. `/hdl-qualidade:documentacao-tecnica`: README do jogo e notas da versão (T4.5).
11. `/hdl-qualidade:devops-ci-cd`: versão 1.10.0 e publicação (T5.2).
12. `/hdl-gestao:marketing`: divulgação, opcional (T5.4).

## Ordem e paralelismo

```mermaid
flowchart LR
  subgraph F0["F0 · dev, em paralelo"]
    D1["T0.1 plano Vercel e Upstash"]
    D2["T0.2 Turnstile"]
    D4["T0.4 consulta jurídica"]
    D5["T0.5 segredo + conferir exemplo"]
  end
  subgraph F1["F1 · contratos"]
    A1["T1.1 ARQ<br/>catálogo + ADR"] --> A2["T1.2 ARQ + SEG<br/>API e Redis"]
    A1 --> A3["T1.3 ARQ<br/>interfaces + esqueleto"]
    A1 --> U1["T1.4 UX<br/>telas"]
    C0["T1.5 CUR<br/>critério de curadoria"]
    A2 --> G1{"G1 · REV<br/>contratos congelados"}
    A3 --> G1
    U1 --> G1
  end
  subgraph F2["F2 · frentes em paralelo"]
    TEL["TEL telas"]
    API["API API e Redis"]
    AUD["AUD áudio Deezer"]
    MMC["MMC mata-mata e 9:16"]
    QA["QA plano e testes"]
    RED["RED textos"]
    CAT["CAT pipeline"]
    CUR["CUR rascunho CSV"] --> HUM["DEV curadoria humana<br/>6 décadas"]
    CAT --> HUM
  end
  G1 --> TEL & API & AUD & MMC & QA & RED & CAT
  C0 --> CUR
  TEL & API & AUD & MMC --> INT["F3 · ARQ integra"]
  HUM --> INT
  INT --> Q["F4 · QA, REV, SEG"]
  Q --> L["F5 · DEV publica<br/>e põe 'Jogos' no menu"]
  D4 -.->|"bloqueia só F5"| L
```

**O que roda em paralelo:** depois de G1, as frentes TEL, API, AUD, MMC, QA, RED e CAT correm ao mesmo tempo; nenhuma espera outra, porque as telas usam `api/falsa.js` e uma AudioSource falsa. A curadoria (CUR e depois o dev) corre desde T1.5 e é o caminho mais longo. As tarefas do dev em F0 também correm em paralelo; só T0.4 bloqueia o lançamento.

## Resumo dos papéis

| Sigla | Papel | Agente da HDL | Modelo | Fases |
|---|---|---|---|---|
| ARQ | Arquitetura, contratos e integração | `hdl:arquiteto` | Opus | F1, F3 |
| UX | Especificação das telas | sessão principal com `/hdl-produto:ui-ux` | Opus | F1 |
| TEL | Telas do jogo e hub | `hdl:implementador` | Sonnet | F2 |
| API | API e Redis | `hdl:implementador` com `/hdl-engenharia:desenvolvimento-api-rest` | Sonnet | F2 |
| AUD | Player de áudio (Deezer) | `hdl:implementador` | Sonnet | F2 |
| CAT | Pipeline do catálogo | `hdl:implementador` | Sonnet | F2 |
| CUR | Rascunho do catálogo por IA | `hdl:analista-negocio` (pesquisa com fonte) | Sonnet | F1, F2 |
| MMC | Mata-mata e compartilhamento | `hdl:implementador` | Sonnet | F2 |
| QA | Testes | `hdl:testador` | Sonnet | F2, F4 |
| REV | Revisão de código | `hdl:revisor` | Opus | G1, F4 |
| SEG | Segurança e LGPD | `hdl:seguranca` | Opus | F1, F4 |
| RED | Textos e documentação | `hdl:redator` | Sonnet | F2, F4 |
| EXP | Buscas pontuais no código | `hdl:explorador` | Haiku | sob demanda |
| DEV | Decisões, contas, curadoria humana, merge, CMS | pessoa | — | F0, F2, F5 |

Nenhum papel usa Fable.

## Ficha de cada agente

### ARQ — Arquitetura, contratos e integração

- **Responsável por:** ADR-001; contratos C1 a C8; esqueleto das rotas e da função; API falsa; integração das frentes (F3); guarda dos contratos.
- **Fora:** telas, regras de negócio dentro das frentes, curadoria, merge.
- **Pode alterar:** `docs/jogos/adr-001-*.md`, `docs/jogos/api-disco-de-ouro.yaml`, `docs/jogos/catalogo.schema.json`, `src/jogos/Jogos.tsx`, `src/jogos/registro.js`, `src/jogos/disco-de-ouro/contrato.js`, `catalogo.js` e `api/falsa.js`, `public/jogos/disco-de-ouro/catalogo.exemplo.json`. Também os arquivos compartilhados `src/App.jsx`, `vercel.json`, `src/cms/esquema.js` (só o `PADRAO` do menu), `api/_lib/limite.js` e `package.json`. Em F3, faz os merges das worktrees.
- **Recebe:** este plano, `docs/jogos/engenharia-reversa.md`, o código do site, as respostas de F0.
- **Entrega:** contratos congelados (registrados no ADR-001); esqueleto que compila; frentes integradas em F3; envelope para cada frente.
- **Depende de:** nada para começar; T0.5 para a fixture. Roda sozinho em F1, com UX em paralelo depois de T1.1.
- **Pronto quando:** `npm run lint`, `npm test` e `npm run build` passam, e o REV aprova G1 sem achado bloqueante. Em F3: partida completa em `npm run dev`.

### UX — Especificação das telas

- **Responsável por:** `docs/jogos/telas.md`: as 10 telas e seus estados (PLANO §6), hierarquia, acessibilidade, tokens do site, cartas com capa (e arte própria quando faltar capa), créditos do Deezer, imagem 9:16.
- **Fora:** código; textos finais (são do RED); qualquer cópia do visual do original (D13).
- **Pode alterar:** `docs/jogos/telas.md`.
- **Recebe:** PLANO §2 e §6, `docs/jogos/engenharia-reversa.md` (só o comportamento), os tokens em `src/estilos/tokens.css`.
- **Entrega:** especificação por tela e um envelope para TEL, MMC e RED.
- **Depende de:** T1.1. Roda em paralelo com T1.2 e T1.3.
- **Pronto quando:** cada linha da tabela de telas tem estrutura, estados, comportamento de foco e teclado, e onde ficam o logo e os links do Deezer. Verificação: o REV confere no G1.

### TEL — Telas do jogo e hub

- **Responsável por:** hub, menu do jogo, tela do ano, resultado, pular para o ano, suas escolhas, rankings, modo só no aparelho, cliente HTTP, embaralhar por semente, acessibilidade (T2.1 a T2.6).
- **Fora:** player (é do AUD), mata-mata e imagem 9:16 (são do MMC), API, contratos.
- **Pode alterar:** `src/jogos/Hub.tsx`, `src/jogos/jogos.css`, `src/jogos/disco-de-ouro/telas/`, `embaralhar.js` (+ teste), `api/cliente.js`.
- **Recebe:** C1, C2, C4, C6, C7, C8; `docs/jogos/telas.md`; textos do RED (até chegarem, usa os provisórios da especificação).
- **Entrega:** telas funcionando contra `api/falsa.js` e uma AudioSource falsa; envelope para o ARQ.
- **Depende de:** G1. Roda em paralelo com API, AUD, MMC, CAT, QA e RED.
- **Pronto quando:** uma partida completa contra a API falsa no celular e no desktop; teste de `embaralhar` (mesma semente e ano dão a mesma ordem; todas as 10 cartas aparecem); `npm run lint` e `npm test` passam.

### API — API e Redis

- **Responsável por:** função única `api/jogos/[rota].js`, sessão por cookie assinado, votos com script Lua, Turnstile, limites por IP, rankings, mata-mata (T2.7 a T2.10).
- **Fora:** front, catálogo, contratos (mudança passa pelo ARQ).
- **Pode alterar:** `api/jogos/`, `api/_lib/jogos/`, `api/_testes/jogos-*.test.mjs`. O parâmetro de prefixo em `api/_lib/limite.js` é pedido ao ARQ, que altera.
- **Recebe:** C1, C2, C3; `docs/jogos/api-disco-de-ouro.yaml`; `api/_lib/http.js`, `redis.js` e `limite.js` como base.
- **Entrega:** rotas que seguem o OpenAPI, testes com Redis falso, lista de variáveis de ambiente novas; envelope para ARQ e QA.
- **Depende de:** G1; T0.2 para o Turnstile real. Roda em paralelo com as outras frentes.
- **Pronto quando:** todos os códigos de erro da C2 têm teste; dois votos da mesma sessão no mesmo ano contam um; trocar o voto move a contagem; `mata-mata` com `id` repetido devolve `ja_registrado`; `GET rankings` traz o `Cache-Control` da C2; `npm test` passa.

### AUD — Player de áudio (Deezer)

- **Responsável por:** AudioSource `deezer` e `nenhum`: JSONP de `/track/{id}`, pré-carga das 10 prévias do ano, `<audio>` com trecho por `inicio`/`duracao`, link expirado (busca de novo), volume, autoplay bloqueado, fila do modo normal (T2.11 e T2.12).
- **Fora:** telas (expõe só a interface C4), catálogo, termos (decididos pelo dev, PLANO §2).
- **Pode alterar:** `src/jogos/disco-de-ouro/audio/`.
- **Recebe:** C4, C6; PLANO §2 ("O que isso muda no jogo"); o catálogo de exemplo com `deezerId` reais.
- **Entrega:** módulo com a interface C4 e testes da parte que não depende do navegador (JSONP com `script` falso, trechos, fila); envelope para TEL, MMC e ARQ.
- **Depende de:** G1. Roda em paralelo com as outras frentes.
- **Pronto quando:** no celular e no desktop, toca o trecho certo, para ao trocar de faixa, emite `bloqueado` quando não houve toque e `erro` para faixa sem prévia; nada do Deezer carrega antes de abrir o jogo; o áudio nunca é baixado para o site.

### CAT — Pipeline do catálogo

- **Responsável por:** `scripts/jogos/disco-de-ouro/catalogo.mjs`: CSV → validação C1 → busca no Deezer (search, track, album) → `relatorio.md` → `catalogo.v1.json`; modo `--verificar`, que confere se as faixas publicadas ainda têm prévia (T2.15 e T2.16).
- **Fora:** escolher músicas (CUR e o dev); editar o JSON à mão.
- **Pode alterar:** `scripts/jogos/disco-de-ouro/` (menos `dados/catalogo.csv`), o script `jogos:catalogo` no `package.json` (pedido ao ARQ), `public/jogos/disco-de-ouro/catalogo.v1.json` (só pelo script).
- **Recebe:** C1 e `contrato.js`.
- **Entrega:** pipeline com testes; relatório que lista, por faixa, não encontrada, sem prévia, coletânea, ao vivo ou remaster, ano do álbum diferente e título divergente, com o link da faixa achada; envelope para o dev e o ARQ.
- **Depende de:** G1. Roda em paralelo com as outras frentes.
- **Pronto quando:** com respostas do Deezer gravadas em teste, gera o JSON esperado; com um CSV quebrado, para e diz a linha e o motivo; o modo final recusa `revisado=nao`; `npm test` passa.

### CUR — Rascunho do catálogo por IA

- **Responsável por:** `docs/jogos/curadoria.md` (T1.5) e o rascunho do CSV, 280 linhas por tarefa (T2.13 e T2.14), com uma fonte verificável por linha para o ano da gravação original.
- **Fora:** escolher a versão no Deezer (é do pipeline e do revisor); marcar `revisado=sim`; inventar faixa ou ano sem fonte.
- **Pode alterar:** `docs/jogos/curadoria.md` e `scripts/jogos/disco-de-ouro/dados/catalogo.csv`.
- **Recebe:** PLANO §5 (C1, colunas do CSV); a seção "Catálogo brasileiro" de `docs/jogos/engenharia-reversa.md`; aprovação do dev ao critério.
- **Entrega:** CSV com `revisado=nao`, sem `deezer_id` (o pipeline busca); lista de anos em que ficou com menos de 10 faixas confiáveis; envelope para o dev.
- **Depende de:** T1.5 aprovado. Roda em paralelo com todas as frentes de F2.
- **Pronto quando:** 57 anos × 10 linhas, cada uma com `fonte`. Verificação: o pipeline roda no modo rascunho sem erro de formato; o dev confere uma amostra de 20 linhas antes da revisão completa.

### MMC — Mata-mata e compartilhamento

- **Responsável por:** funções puras do mata-mata (C5), telas do confronto e da vencedora, retomar e limpar, aviso de outra aba, envio único da campeã, imagem 9:16 e compartilhamento (T2.18 a T2.20).
- **Fora:** player (usa a C4), API (usa o cliente do TEL), ranking por ano.
- **Pode alterar:** `src/jogos/disco-de-ouro/mata-mata/` e `src/jogos/disco-de-ouro/compartilhar/`.
- **Recebe:** C1, C4, C5, C6, C7; `docs/jogos/telas.md`.
- **Entrega:** módulo de lógica com testes, telas e gerador de imagem; envelope para o ARQ.
- **Depende de:** G1. Roda em paralelo com as outras frentes.
- **Pronto quando:** os testes cobrem 56 participantes (55 confrontos, 6 rodadas), 7 (bye), 2, desfazer e key inválida; a imagem sai com 1080×1920 sem recurso externo; o Web Share funciona no celular e cai em "Baixar" no desktop; `npm test` passa.

### QA — Testes

- **Responsável por:** `docs/jogos/plano-de-testes.md` a partir do PLANO §8 e dos contratos; testes de contrato; ampliar os testes da API; roteiro manual em staging; simulação de carga com o "sim" do dev (T2.21, T2.22, T4.1, T4.4).
- **Fora:** corrigir código de outra frente: devolve o achado ao dono.
- **Pode alterar:** `docs/jogos/plano-de-testes.md`, arquivos `*.test.mjs` novos e os testes de `api/_testes/jogos-*`.
- **Recebe:** contratos congelados; envelopes de cada frente.
- **Entrega:** relatório com o resultado real (passou, falhou, não testado e por quê).
- **Depende de:** G1 para o plano; T2.8 para os testes da API; F3 para o roteiro em staging.
- **Pronto quando:** cada critério do PLANO §8 tem pelo menos um teste ou passo de roteiro, com resultado registrado.

### REV — Revisão de código

- **Responsável por:** portão G1 (contratos contra o plano) e revisão final de `git diff main...HEAD` (T4.2).
- **Fora:** alterar código.
- **Pode alterar:** nada; só lê.
- **Recebe:** PLANO, AGENTES, contratos, o diff.
- **Entrega:** achados por gravidade (bloqueia, deveria corrigir, sugestão) com `arquivo:linha`.
- **Pronto quando:** nenhum achado "bloqueia" aberto.

### SEG — Segurança e LGPD

- **Responsável por:** modelo de ameaças curto em T1.2; revisão em T4.3 (cookie e assinatura, CSRF, limites, Turnstile, injeção no script Lua, dados no Redis, JSONP do Deezer, aviso de privacidade).
- **Fora:** alterar código.
- **Pode alterar:** nada; só lê.
- **Recebe:** C2, C3, o diff, o aviso de privacidade do RED.
- **Entrega:** achados e o que precisa mudar antes do PR.
- **Pronto quando:** nenhum achado bloqueante; as variáveis de ambiente novas estão listadas para o dev, sem valores.

### RED — Textos e documentação

- **Responsável por:** textos de interface em português (telas, erros, avisos), resumo do hub, aviso de privacidade do jogo (T2.23), `docs/jogos/README.md` e notas da versão (T4.5).
- **Fora:** inventar fato, número ou regra; copiar textos do original.
- **Pode alterar:** `src/jogos/disco-de-ouro/textos.js` (criado pelo ARQ no esqueleto), `docs/jogos/README.md`, o rascunho das notas da versão.
- **Recebe:** `docs/jogos/telas.md`, PLANO §2 (créditos do Deezer) e C3 (o que guardamos).
- **Entrega:** textos revisáveis num só arquivo; envelope para TEL e MMC.
- **Depende de:** T1.4. Roda em paralelo com as frentes de F2.
- **Pronto quando:** todas as chaves de `textos.js` usadas nas telas estão preenchidas; o aviso de privacidade cita cookie, IP em hash, prazo de 180 dias e as chamadas ao Deezer, com link.

### EXP — Buscas pontuais

Acha onde algo é definido ou usado, quando uma frente precisa (ex.: "onde o site lê `VITE_*`?"). Não altera nada e devolve caminhos e trechos curtos.

### DEV — Pessoa

Decide as pendências do [PLANO §10](PLANO.md#10-pendências-do-dev), cria contas e variáveis (F0), faz ou indica a curadoria humana (T2.17a–f), aprova o critério de curadoria, faz merge e publicação (F5) e põe "Jogos" no menu pelo painel `/admin` (T5.3).

## Contratos entre os agentes

| Contrato | Quem define | Quem implementa | Quem consome | Onde fica |
|---|---|---|---|---|
| C1 Catálogo | ARQ | CAT (dados), CUR e dev (conteúdo) | TEL, API, AUD, MMC, QA | `contrato.js`, `docs/jogos/catalogo.schema.json`, `catalogo.v1.json` |
| C2 API HTTP | ARQ | API | TEL (cliente), MMC, QA, SEG | `docs/jogos/api-disco-de-ouro.yaml` |
| C3 Redis | ARQ | API | SEG, QA | PLANO §5 e o ADR |
| C4 AudioSource | ARQ | AUD | TEL, MMC | `contrato.js` (JSDoc) |
| C5 Mata-mata | ARQ | MMC | QA | `contrato.js` (JSDoc) |
| C6 localStorage | ARQ | TEL, MMC, AUD | QA | `contrato.js` (constantes) |
| C7 Rotas | ARQ | ARQ (esqueleto) | TEL, MMC | `Jogos.tsx`, `vercel.json`, `App.jsx` |
| C8 Registro de minigames | ARQ | ARQ | TEL, RED | `src/jogos/registro.js` |
| Especificação das telas | UX | TEL, MMC | RED, QA | `docs/jogos/telas.md` |
| Critério de curadoria | CUR, aprovado pelo dev | CUR, dev | CAT | `docs/jogos/curadoria.md` |

**Regra de mudança:** depois do G1, só o ARQ muda um contrato.

1. A frente que precisa da mudança para e pede ao ARQ, dizendo o porquê.
2. O ARQ altera o contrato, sobe a versão e registra a mudança no ADR.
3. O ARQ avisa as frentes da coluna "Quem consome".

Nenhuma frente edita a pasta de outra.

## Como as frentes trabalham juntas

- **Mesma branch, sem commit (D19).** Todas as frentes trabalham em `feature/jogos-disco-de-ouro`, cada uma só nas suas pastas. Arquivos compartilhados só mudam pelo ARQ. Se no futuro as frentes rodarem em paralelo com commits, cada uma usa uma worktree própria (`feature/jogos-ddo-<frente>`) criada depois do G1.
- **Falsos no lugar das dependências.** `api/falsa.js` (C2 em memória) e uma AudioSource falsa (C4) deixam TEL e MMC trabalharem sem a API e o áudio reais. A fixture de 3 anos (C1) faz o mesmo para o catálogo.
- **Pedido padrão a cada agente.** Cada agente recebe o pedido abaixo e devolve o envelope de handoff mais o bloco "Aprendizados para o cérebro" (formato em `/hdl:cerebro-central`, `references/contrato-handoff.md`).

```text
Tarefa: <id e nome, de docs/jogos/PLANO.md §7>
Branch: feature/jogos-disco-de-ouro (sem commit)
Leia antes: docs/jogos/PLANO.md §<seções>, docs/jogos/AGENTES.md (sua ficha), <arquivos do contrato>
Pode alterar: <pastas da ficha>
Não altere: contratos, pastas de outras frentes, arquivos compartilhados, public/caderno/
Pronto quando: <critério da ficha>; npm run lint e npm test passam
Entregue: envelope de handoff + Aprendizados para o cérebro
Não faça push, PR, merge nem deploy. Não ponha segredo no código.
```

## Regras comuns

- Código e nomes em português, como o resto do repositório (`/hdl-engenharia:padrao-escrita-codigo`).
- Rode `npm run lint` e `npm test` antes de cada envelope; `npm run build` quando mexer em rota, pacote ou `vercel.json`.
- Não copie textos, fontes, paleta nem layout do jogo original (D13). A mecânica vem do PLANO; a aparência vem de `docs/jogos/telas.md`.
- Não baixe nem guarde áudio; capas só pela URL do Deezer (PLANO §2).
- Segredos só como nome de variável: `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`, `JOGOS_SEGREDO_SESSAO`.
- Nunca altere `public/caderno/` nem o fluxo do Caderno.

## Primeiro envelope

### Handoff — hdl:cerebro-central → hdl-produto:arquitetura-software (ARQ)

- **Demanda:** criar a aba Jogos no site da HDL com o minigame Disco de Ouro (1 música brasileira por ano, 1970–2026, 10 opções, mata-mata final).
- **Produto:** site-hdl
- **Repositórios e branch:** hdldev123/hdl-solucoes.github.io @ feature/jogos-disco-de-ouro
- **Entregue:**
  - Plano técnico — `docs/jogos/PLANO.md`
  - Agentes, ordem e contratos — `docs/jogos/AGENTES.md`
  - Engenharia reversa de referência — `docs/jogos/engenharia-reversa.md`
- **Decisões tomadas:** jogo dentro do site, na Vercel com Upstash Redis; Vercel Hobby, então funções do Caderno juntadas; prévias e capas do Deezer em player próprio, com os pontos dos termos aceitos pelo dev; catálogo por IA + revisão humana, 1970–1979 primeiro; construção nesta sessão, sem commit. Todas do dev em 2026-12-03 (PLANO §1).
- **Pendências e dúvidas:** plano da Vercel e do Upstash, contas Turnstile e Google Cloud, consulta jurídica, quem faz a curadoria humana. Todas são do dev (PLANO §10).
- **Restrições:** sem segredo no código; LGPD (cookie pseudônimo, IP só em hash); nada de áudio guardado e crédito ao Deezer (PLANO §2); sem promoção da marca HDL no jogo; identidade visual da marca HDL; não mudar o comportamento do Caderno.
- **Pronto para hdl-produto:arquitetura-software quando:** o dev confirmar este plano. T1.1 pode começar sem F0.

## Aprendizados para o cérebro

- tipo: contexto
  produto: site-hdl
  skill: site-hdl
  resumo: O site tem exatamente 12 funções serverless (11 em api/caderno, 1 em api/cms). Uma função nova pode estourar o limite do plano Hobby da Vercel, se for esse o plano.
  evidencia: listagem de api/ na branch main em 2026-12-03 (752c07f)
- tipo: contexto
  produto: site-hdl
  skill: site-hdl
  resumo: O site passa a ter docs/ (PLANO, AGENTES, engenharia reversa) e uma área /jogos/. O contexto.md diz que não há docs/.
  evidencia: docs/jogos/PLANO.md nesta branch
- tipo: contexto
  produto: site-hdl
  skill: site-hdl
  resumo: docs/ está no .gitignore desde bf749d3 (2026-08-06); documentos de planejamento ali não vão para o repositório. O contexto.md não registra isso.
  evidencia: .gitignore linha 29; git log -S"docs/" -- .gitignore
- tipo: decisao
  produto: site-hdl
  skill: site-hdl
  resumo: Minigames rodam dentro do site (Vercel + Upstash Redis), com uma única função api/jogos/[rota].js, e não em projeto separado na Cloudflare.
  evidencia: resposta do dev em 2026-12-03; docs/jogos/PLANO.md D1, D15
- tipo: aprendizado
  produto: geral
  skill: arquitetura-software
  resumo: Os termos de Deezer (27/10/2026), Spotify (15/05/2025) e Apple proíbem ou restringem tocar prévias em jogo num site de empresa. O dev escolheu o Deezer em player próprio aceitando o risco; registrar a decisão e reavaliar se o Deezer reclamar.
  evidencia: docs/jogos/PLANO.md §2, páginas de termos lidas em 2026-12-03
- tipo: correcao-skill
  produto: geral
  skill: cerebro-central
  resumo: Não há agente para curadoria de conteúdo com fonte (catálogo musical); o plano usou hdl:analista-negocio. Avaliar se a lacuna se repete.
  evidencia: docs/jogos/AGENTES.md, papel CUR
- tipo: aprendizado
  produto: site-hdl
  skill: seguranca-aplicacoes
  resumo: Deploys de prévia da Vercel têm URL pública e podem usar o mesmo Redis de produção; chave de teste (Turnstile) ou segredo de desenvolvimento só valem na máquina do dev, e chaves de Redis fora de produção precisam de prefixo próprio.
  evidencia: revisão de segurança da branch feature/jogos-disco-de-ouro; api/_lib/jogos/sessao.js (prefixoDoAmbiente)
- tipo: aprendizado
  produto: geral
  skill: revisao-codigo
  resumo: Em React, um ouvinte de evento externo refeito por useEffect a cada estado perde eventos emitidos antes do próximo render; usar um ouvinte só, lendo refs.
  evidencia: src/jogos/disco-de-ouro/telas/TelaAno.tsx (revelação das cartas), achado da revisão de código

