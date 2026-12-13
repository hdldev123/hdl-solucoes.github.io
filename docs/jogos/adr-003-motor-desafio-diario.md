# ADR-003 — Motor do desafio diário: partida no aparelho, servidor mínimo e vagas pré-declaradas

Data: 2026-12-04 · Status: aceita (revista no mesmo dia com as respostas do dev; [PLANO §11](diario/PLANO.md#11-dúvidas)) · Produto: site-hdl · Decisões detalhadas: [diario/PLANO.md](diario/PLANO.md#2-decisões)

## Contexto

O site vai ganhar 8 jogos diários: Panelinhas, Emojionário, Quanto Custava?, Rumo Certo, Coroas, Tarja Preta, Colmeia e Termômetro. Eles saem em 8 PRs, um por jogo, em 3 ondas, com estreia no mesmo dia. O Primeiro Acorde ([ADR-002](adr-002-primeiro-acorde.md)) já tem um "desafio do dia" com a partida guardada no servidor, mas ele é caro: cerca de 55 a 65 comandos do Redis por pessoa e dia.

Restrições:

- O plano Hobby da Vercel limita a 12 funções; o site usa 11, e todos os jogos ficam na função única `api/jogos/[rota].js`.
- O Hobby também limita o mês a 1 milhão de invocações e 1 milhão de requisições de CDN. Passou da cota, o recurso para por até 30 dias, e isso vale para o site inteiro.
- O Upstash é o **plano grátis** (500 mil comandos por mês), no mesmo banco do CMS e do Caderno. O `EVAL` conta 1 comando mais 1 por `redis.call`.
- O repositório é público, e o dev não revisa o conteúdo, porque quer jogar sem saber as respostas. Dois agentes revisam a curadoria.
- Os 8 PRs não podem conflitar. Hoje, um jogo novo edita 6 arquivos compartilhados.
- O empacotador da Vercel (@vercel/nft) só rastreia `import` estático ou `import()` com texto literal.

## Decisão

1. **Partida no aparelho** (decisão do dev). O desafio de hoje vai inteiro para o aparelho, e o jogo roda no cliente com regras puras (`src/jogos/<slug>/regras.js`). O servidor faz três coisas:
   - `GET desafio`: o conteúdo do dia, sem Redis, sem sessão e com cache da CDN até a virada;
   - `POST resultado`: um envio por partida. O servidor **refaz a partida** a partir do registro de jogadas, com as mesmas regras puras, e conta uma vez por sessão e dia, com um `EVAL` de 3 comandos;
   - `GET comunidade`: a distribuição, com cache de 300 s na CDN.

   **Meta: no máximo 4 comandos do Redis por partida.** Não há palpite por jogada, compare-and-set nem limite no Redis nos jogos novos. O PA não muda.
2. **Cache sem erro de dia.** O dia vai na URL. O servidor só entrega o dia de hoje, recusando o de amanhã e o de ontem com `no-store`. O cache vence antes da meia-noite de Brasília e não usa `stale-while-revalidate`. Dias futuros ficam cifrados e nunca saem do servidor antes do dia.
3. **Vagas pré-declaradas.** Este PR cria as 8 vagas (slug, sigla, grupo e ícone) com esqueletos na pasta de cada jogo. Os registros importam as vagas de forma estática. O PR de um jogo só mexe nas próprias pastas.
4. **Uma chave, um rótulo por jogo.** `JOGOS_CHAVE_FILAS` cifra as 6 filas (AES-256-GCM, AAD `<slug>:fila:v1`) e deriva, por HKDF com rótulo por jogo, a semente secreta de Coroas e Colmeia.
5. **Estreia conjunta e ensaio.** A constante `ESTREIA_DIARIOS` só é definida no PR de release. Antes dela, a produção esconde os jogos e responde "sem desafio". A staging serve só conteúdo de ensaio, com selo, e diz se a fila real e a chave funcionam.
6. **Cache longo dos arquivos com hash** (`/assets/*`, `immutable`) no `vercel.json`. Sem ele, cada abertura de página revalida JS e CSS, e cada revalidação conta como requisição de CDN no Hobby.

## Alternativas descartadas

- **Partida no servidor, como o PA.** Custaria de 6 a 12 comandos e uma invocação por jogada, e nos jogos de muitos palpites a cota do Hobby acabaria com ~150 pessoas por dia. O dev escolheu a partida no aparelho e aceitou o risco de trapaça com o desafio de hoje.
- **Consulta por palpite com cache da CDN.** Reduz o Redis, mas cada palpite ainda conta como requisição de CDN no Hobby.
- **Resultado declarado.** Mais simples, mas deixaria entrar na comunidade resultados impossíveis. Refazer a partida custa 0 comandos e usa as mesmas regras do cliente.
- **Dois comandos soltos no resultado** (`SET NX EX` e `HINCRBY`, 2 comandos em vez de 3). Não seriam atômicos; o dev pediu um `EVAL` enxuto.
- **Descoberta automática dos jogos.** No cliente seria com `import.meta.glob`; no servidor, com `import()` de caminho montado e `includeFiles`. No servidor, depende de o @vercel/nft rastrear caminhos montados, e os scripts Node não têm `import.meta.glob`.
- **Registro gerado no build.** Versionado, os 8 PRs conflitam; sem versionar, o servidor depende da ordem do build na Vercel.

## Consequências

- Uma partida custa no máximo 4 comandos. Uma pessoa que joga os 8 gasta no máximo 32 por dia; o PA gasta ~60 sozinho. O que cabe nos 500 mil depende do consumo atual do CMS, do Caderno, do PA e do Disco de Ouro, estimado entre ~125 e ~620 mil por mês ([PLANO §9](diario/PLANO.md#9-orçamento-upstash-e-vercel)), que o dev confere no painel.
- Riscos aceitos pelo dev: trapaça com o desafio de hoje; a partida não passa de um aparelho para outro; limpar o cookie permite contar de novo.
- O resultado é refeito no servidor: a comunidade só conta partidas possíveis. As jogadas não são guardadas.
- `GET desafio` funciona mesmo com o Redis fora do ar.
- Os 8 PRs não se tocam. O teste de consistência denuncia PR de jogo que mexa fora da própria pasta. Mudança no motor vai num PR próprio.
- Uma chave só concentra o risco. Se ela vazar, é preciso trocar o conteúdo dos dias futuros; se ela for trocada, as 6 filas precisam ser cifradas de novo e os tabuleiros futuros mudam.
- Nenhuma função nova e nenhuma dependência nova. O `vercel.json` ganha só a regra de `/assets/`. Variáveis novas: `JOGOS_CHAVE_FILAS` (segredo, Production e Preview) e `JOGOS_PAUSADOS` (opcional, sem segredo).

## Mudanças de contrato

| Data | Contrato | Mudança |
|---|---|---|
| 2026-12-04 | `src/jogos/primeiro-acorde/contrato.js` | Funções do dia passam a vir de `src/jogos/diario/dia.js` (reexportação; mesmo comportamento) |
| 2026-12-04 | `api/_lib/jogos/rotas.js` | Mapa `JOGOS` inclui os jogos diários prontos; a rota pode declarar `usaRedis: false`, `precisaSegredo`, `limiteMemoria`, `limiteCorpo` e cabeçalhos de cache; `corpo_invalido` também para os diários; `deps.diario` para testes e simulação |
| 2026-12-04 | API dos jogos diários | Versão 1: `GET desafio`, `POST resultado` e `GET comunidade` ([PLANO §4.6](diario/PLANO.md#46-api-comum)) |
| 2026-12-05 | `src/jogos/diario/` (gráfico e fim) | O gráfico da comunidade esconde faixas vazias nas pontas (a da própria pessoa fica sempre); o percentil só aparece para quem venceu (`ehVitoria`); comentário de `percentilNasFaixas` corrigido (faixa aberta vale o meio). Sem mudança de API |
| 2026-12-04 | Módulo de fila | Versão 1 das filas novas, com o campo `jogo` e o AAD `<slug>:fila:v1` |
| 2026-12-04 | `vercel.json` | Cache longo (`immutable`) em `/assets/*` |
| 2026-12-05 | API dos jogos diários | Revisões: os dois `GET` só aceitam a URL canônica exata (`jogo=<slug>&dia=AAAA-MM-DD`; outra forma, 400 `parametro_invalido`); `GET comunidade` ganha limite em memória por IP (120 por 60 s); no resultado, o limite por IP vale antes do Turnstile, e o par sessão, jogo e dia já registrado na instância responde `registrado: false` sem comando; a marca no Redis guarda `'1'`; `VERCEL_ENV` ausente ou vazio vale produção |
| 2026-12-06 | Definição do jogo gerado e hub | `conteudo.inicio` (AAAA-MM-DD ou `null`) na definição do jogo gerado e `inicio` opcional no `meta.js` da vaga: cada jogo estreia no dia em que chega à `main` (D-08). `inicioDoModulo(def)` em `conteudo.js` devolve o início da fila ou o do gerado; sem `inicio` vale `ESTREIA_DIARIOS`. Sem mudança de API |
