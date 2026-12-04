# ADR-001 — Disco de Ouro dentro do site, com Redis, Deezer e uma função serverless

Data: 2026-12-03 · Status: aceita · Produto: site-hdl · Decisões detalhadas: [PLANO §1](PLANO.md#1-decisões)

## Contexto

O dev pediu uma aba "Jogos" no menu do site, com vários minigames; o primeiro é o Disco de Ouro, adaptado de [engenharia-reversa.md](engenharia-reversa.md). O prompt original previa Cloudflare Pages + Workers + D1 e prévias do Deezer. O site já roda na Vercel (plano Hobby, limite de 12 funções, que já estavam todas em uso), com Upstash Redis.

## Decisão

1. O jogo fica no repositório do site, em `/jogos/*`, carregado sob demanda (D1).
2. Votos, sessões e mata-matas ficam no Upstash Redis, num mapa de chaves (C3) no lugar do DDL do D1 (D2).
3. Uma função serverless serve todos os jogos: `api/jogos/[rota].js?jogo=<slug>` (D15). Para caber no plano Hobby, as rotas `curtir`, `denunciar` e `interacoes` do Caderno passaram para uma função única, `api/caderno/[rota].js`, sem mudar URLs nem comportamento (D18). O site tem 11 funções.
4. O áudio são as prévias de 30 s do Deezer, tocadas no player do jogo; as capas vêm do Deezer (D3, D4). O dev decidiu conhecendo as cláusulas III.1, III.3 e III.6 dos termos do Deezer (PLANO §2, risco R1).
5. A API do Deezer só aceita JSONP no navegador. O JSONP roda num iframe com `sandbox="allow-scripts"`, sem `allow-same-origin`, e só o link da prévia volta por `postMessage`, conferido por expressão regular. Assim, o script do Deezer não alcança cookies, armazenamento nem o DOM do site.
6. Catálogo em `public/jogos/disco-de-ouro/catalogo.v1.json`, gerado só pelo pipeline (`npm run jogos:catalogo`). Ids imutáveis. Em produção, a API recusa um catálogo marcado como rascunho.
7. Turnstile no primeiro voto. Sem `TURNSTILE_SECRET_KEY` ou sem `JOGOS_SEGREDO_SESSAO`, a API recusa em produção e em prévia; fora de produção, as chaves do Redis têm prefixo próprio (D21).

## Consequências

- Uma publicação só, sem conta nova de hospedagem. Contas novas: Cloudflare (Turnstile).
- O ranking custa 1 comando Redis a cada 60 s por região da CDN; um voto custa cerca de 5 comandos.
- Trocar a fonte de áudio só mexe em `src/jogos/disco-de-ouro/audio/` (interface C4).
- Se o Deezer cortar o acesso, as cartas mostram "Prévia indisponível" e o jogo continua.
- Se as funções do Caderno precisarem de configuração própria no `vercel.json` (memória, duração), a função única recebe essa configuração para as três rotas.

## Mudanças de contrato

| Data | Contrato | Mudança |
|---|---|---|
| 2026-12-03 | C1, C4 | Versão 1: áudio `{ fonte: 'deezer', deezerId, inicio, duracao }` e `capa` do Deezer (troca do YouTube pelo Deezer, decisão do dev) |
| 2026-12-03 | C2, C3 | Depois das revisões: cookie só no primeiro voto e renovado a cada voto; `parametro_invalido` e `participantes_invalido`; cache 30 s + 30 s; uma campeã por sessão (`mm:s:{sid}` no lugar de `mm:{uuid}`); prefixo de chaves por ambiente |
| 2026-12-03 | C4, C6 | `desbloquear()` na AudioSource (iOS); `pendentes` no progresso local |
| 2026-12-03 | C1 | `ANO_FINAL` passa a 2026 (57 anos, D26); gênero `gospel`; o pipeline recusa faixa com letra explícita sem versão limpa (situação `explicita`, D28) |
| 2026-12-03 | C4 | Evento `carregando`; `preparar` pré-carrega as prévias em `<audio>` mudo; segundo `tocar` na faixa que carrega não recomeça; `pausar` durante o carregamento cancela (D29) |
| 2026-12-03 | C2, C3 | Limites por sessão (cookie assinado); sem sessão, por IP (voto 1×, sessão e leitura 5×); teto por IP 20× com janela diária, somando com e sem cookie. Chave `rl:{acao}:{quem}` (D32, simulação de carga) |
