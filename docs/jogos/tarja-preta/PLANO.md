# Plano — Tarja Preta

Planejamento de 2026-12-05 · branch `feature/jogo-tarja-preta`, a partir da base dos jogos diários (D-29) · produto `site-hdl` · **sem bump de versão** (D-33) · base: [../diario/PLANO.md](../diario/PLANO.md) e [ADR-003](../adr-003-motor-desafio-diario.md) · ADR reservada: `adr-009-tarja-preta.md` (o PR escreve a partir da seção 2).

Decisões deste jogo: **TP-01**, **TP-02** e assim por diante. As quatro dúvidas de produto (TP-Q1 a TP-Q4) foram **respondidas pelo dev em 2026-12-05** e estão aplicadas abaixo; o que mudou na construção está na seção 14. **Sigilo (D-28):** este documento não traz artigo, título nem trecho real. Os exemplos usam marcadores como `<Título>`.

## 1. Entendimento

A tela mostra o trecho inicial de um artigo da Wikipédia em português, com o título acima e todas as palavras tapadas, menos as muito comuns. A pessoa digita uma palavra por vez, e cada palpite revela todas as ocorrências dela no título e no texto. Ela vence ao revelar todas as palavras do título. O tema é cultura geral, com pé no Brasil. No fim aparecem o título, o link do artigo e o crédito CC BY-SA, com a revisão usada. Uma partida tem muitos palpites; ela roda no aparelho, e o servidor refaz a partida com as regras puras, a partir de um registro que cabe no limite de 16 KB.

## 2. Decisões

| # | Decisão | Origem | Por quê |
|---|---|---|---|
| TP-01 | **O texto vai já dividido pelo script:** `partes` é uma lista que alterna separador e palavra, e começa com separador (que pode ser vazio). Palavra é uma sequência máxima de letras, marcas e dígitos Unicode (`[\p{L}\p{M}\p{N}]+`); o resto é separador. O título vem dividido do mesmo jeito. Quebra de parágrafo é `\n` num separador | Base §12 ("já dividido no script") + arquiteto | O aparelho e o servidor usam a mesma divisão, gravada no dia. Uma mudança futura no divisor não muda um dia já publicado |
| TP-02 | **Normalização** `normalizar(p)`: NFKD, sem marcas (`\p{M}`), minúsculas. Toda palavra do trecho e do título, depois de normalizada, cabe em `^[a-z0-9]{1,24}$`; o gancho e o `validarFila` recusam o dia que não cabe | Arquiteto | NFKD transforma `º`, `ª` e `²` em letra ou dígito. O limite de 24 garante o tamanho do registro (TP-07) e que toda palavra do título pode ser digitada |
| TP-03 | **Palpite revela as ocorrências da mesma forma normalizada:** acento e maiúscula não contam. Plural e flexão não se juntam (**decidido pelo dev, TP-Q1**) | Dev ("revela as ocorrências da palavra") + arquiteto | Regra simples, igual nos dois lados e sem falso acerto (com acento ignorado, já há colisões como "país" e "pais") |
| TP-04 | **Palavras comuns abertas:** lista fixa e pública em `src/jogos/tarja-preta/comuns.js`, já normalizada, com 160 formas (seção 4.2). Palpite de palavra comum é recusado (`comum`) e não conta | Dev + arquiteto | Mudar a lista muda as regras: `REGRAS.versao` sobe |
| TP-05 | **Vitória:** todas as palavras do título que não são comuns reveladas. O título precisa ter pelo menos 1 palavra fora da lista comum | Dev | — |
| TP-06 | **Desistir** (**decidido pelo dev, TP-Q2**): a jogada `{ "desistir": true }` encerra a partida como "Não revelou", com confirmação na tela | Arquiteto | Sem ela, quem trava não vê o artigo nem a comunidade |
| TP-07 | **Teto de 400 palpites** (`maxJogadas` 400). Pior caso do corpo: 31 bytes de envelope + 400 × 27 (palavra de 24 letras com aspas e vírgula) + 2.065 do Turnstile (token de até 2.048 caracteres, pela documentação da Cloudflare) = **12,9 KB**, abaixo dos 16 KB. O 400º palpite sem vitória encerra como "Não revelou" | Arquiteto (pedido do dev: caber nos 16 KB) | 3,4 KB de folga, sem mudar o limite da base. Com intro curta, uma partida típica do gênero fica bem abaixo de 200 |
| TP-08 | **Registro compacto:** cada palpite é o texto já normalizado (`"rio"`); a desistência é o objeto `{ "desistir": true }`. O aparelho normaliza antes de `jogar` | Arquiteto | `lerJogada` aceita só `^[a-z0-9]{1,24}$`, e o tamanho fica previsível |
| TP-09 | **Comunidade em faixas de palpites** (`melhorMenor: true`), com os limites `[10, 20, 30, 40, 50, 60, 80, 100, 125, 150, 200, 250, 300, 400]`: 15 faixas. Vitória: `valor` = número de palpites. "Não revelou" (desistência ou teto): `valor = 401`, que cai na última faixa, com o rótulo "Não revelou" | Base §12 + arquiteto | A base exige `valor` numérico nas faixas. A faixa aberta acima de 400 só recebe quem não revelou |
| TP-10 | **Trecho:** introdução do artigo (antes da primeira seção), em parágrafos inteiros, até passar de 120 palavras, com teto de 300 palavras (se o 1º parágrafo passar de 300, corta no fim da última frase antes de 300) e mínimo de 60. Tira parênteses com escrita não latina (pronúncia, nome original). Fica com 2 a 6 KB | Base §12 + arquiteto | Texto que dá contexto sem virar leitura longa no celular |
| TP-11 | **Busca na curadoria:** `npm run jogos:fila -- tarja-preta --buscar` lê `fila.csv` e, para cada página ainda não buscada, faz 1 pedido à API da Wikipédia (`action=query`, `prop=extracts|revisions|info|pageprops`, `exintro`, `explaintext`, `rvprop=ids|timestamp`, `redirects=1`) e guarda em `dados/artigos.json` (fora do git): título canônico, id da página, **id da revisão**, data da revisão, extrato e visitas médias por mês. Um pedido por vez, com 500 ms de intervalo e `maxlag=5`. O terminal mostra só contagens | Dev (buscar na curadoria; guardar texto, título, URL e revisão) + arquiteto | Conferido em 2026-12-05: a API devolve o extrato e a revisão no mesmo pedido. Gerar a fila de novo não refaz a busca, então o texto não muda sozinho |
| TP-12 | **User-Agent** das buscas: `HDL-Jogos-Curadoria/1.0 (+https://www.hdlsolucoes.dev.br/jogos/)`, sem e-mail nem nome de pessoa (**decidido pelo dev, TP-Q4**) | Arquiteto | A política da Wikimedia pede contato no `User-Agent`, e pedido sem `User-Agent` recebe 403 (conferido em 2026-12-05). O Quanto Custava? usou um genérico, sem a HDL |
| TP-13 | **Crédito CC BY-SA 4.0.** Durante o jogo, embaixo do texto: "Trecho de um artigo da Wikipédia em português (CC BY-SA 4.0). Título, autores e link aparecem no fim." No fim, a atribuição completa (seção 8), com link da revisão, do histórico (autores) e da licença, e a indicação das mudanças (trecho cortado, palavras tapadas, notas removidas). O trecho adaptado fica sob a mesma licença | Dev + arquiteto | A licença pede crédito, link da licença e indicação de mudança "de forma razoável ao meio". Dar o título antes estragaria o jogo, então ele vai no fim, com o aviso desde o começo |
| TP-14 | **Os links são montados no aparelho** a partir de `pagina` e `revid` (`encodeURIComponent`, espaço vira `_`), sempre em `https://pt.wikipedia.org/`. A fila não guarda URL | Arquiteto (segurança) | Não há `href` vindo de dado, e o `validarFila` confere o formato de `pagina` |
| TP-15 | **Fila de exemplo inventada:** 3 textos fictícios escritos pelo PR, com `pagina` e `revid` falsos. No ensaio, a tela troca o crédito por "Texto inventado para o ensaio." e não mostra link | Dev ("fila.exemplo.js inventado") | O exemplo não usa texto da Wikipédia (sem questão de licença) e não antecipa nenhum artigo real |
| TP-16 | **Tamanho da palavra tapada** visível: a tarja tem a largura do número de letras, e tocar nela mostra "7 letras" | Arquiteto | Padrão do gênero. O número também vai para o leitor de tela |

## 3. Impacto

| Área | O que muda |
|---|---|
| Dados | Redis da base: `{prefixo}:tp:r:{dia}:{sid}` e `{prefixo}:tp:c:{dia}`, com até 15 campos (`0` a `14`). No aparelho: `hdl-jogos:tp:partida` (até 400 palpites, menos de 12 KB), `:historico` e `:como-jogar` |
| Contratos | Nenhum contrato comum muda. `conteudo` e `jogadas` vão em `docs/jogos/tarja-preta/api.yaml` |
| Segurança | Fila cifrada com o AAD `tarja-preta:fila:v1`. Links montados no aparelho (TP-14). As jogadas não vão para log nem para o Redis (base) |
| Repositório | A fila cifrada fica com cerca de 200 KB (30 dias e reservas, ~4,5 KB cada, em base64). Cada nova geração acrescenta isso ao histórico do git, e o pacote da função cresce o mesmo |
| Licença | Texto CC BY-SA 4.0 da Wikipédia, com atribuição (TP-13) |
| Outros produtos | Nenhum. A meta continua: até 4 comandos por partida |

## 4. Regras puras — `src/jogos/tarja-preta/`

### 4.1 `regras.js`

Exporta `REGRAS` (`versao: 1`), `MAX_PALPITES = 400`, `VALOR_NAO_REVELOU = 401`, `LIMITES`, `normalizar` (de `texto.js`) e `indiceDoConteudo(conteudo)`, guardado num `WeakMap`: contagem de cada forma normalizada no título e no texto, e o conjunto das palavras do título fora da lista comum. Importa `COMUNS` de `comuns.js` e `codigoDaFaixa` de `../diario/comunidade.js`. Usa só ES2020 (`\p{…}` com a flag `u` e `normalize` cabem).

- **`estadoInicial()`**: `{ palpites: [] }`.
- **`lerJogada(bruta)`**: texto que casa com `^[a-z0-9]{1,24}$` vira `{ palavra }`; objeto com exatamente `{ desistir: true }` vira `{ desistir: true }`; o resto devolve `null`.
- **`aplicar(estado, jogada, conteudo)`**:

| Caso | Resultado |
|---|---|
| `desistir` | `fim = { codigo: codigoDaFaixa(LIMITES, 401), valor: 401 }`; `ultimaAcao: 'desistiu'` |
| Palavra em `COMUNS` | `{ ok: false, codigo: 'comum' }` |
| Palavra já em `palpites` | `{ ok: false, codigo: 'repetido' }` |
| Revela a última palavra do título | `fim = { codigo: codigoDaFaixa(LIMITES, n), valor: n }`, com `n` igual ao número de palpites; `ultimaAcao: 'titulo'` |
| 400º palpite sem vitória | `fim` com `valor: 401`; `ultimaAcao: 'limite'` |
| Outros | `ultimaAcao: 'achou'` (1 ou mais ocorrências) ou `'nao_achou'` |

- **`maxJogadas`**: 400.
- **O servidor recusa** (400 `resultado_invalido`): palpite fora do formato, comum, repetido, jogada depois do fim, desistência no meio, mais de 400 jogadas e registro sem fim.
- Refazer 400 palpites custa menos de 1 ms (índice montado uma vez).

### 4.2 `comuns.js` (lista pública, normalizada)

Artigos, preposições e contrações, conjunções, pronomes e formas muito frequentes de "ser", "estar", "ter" e "haver":

- **Artigos:** o, a, os, as, um, uma, uns, umas.
- **Preposições:** de, em, por, para, pra, com, sem, sob, sobre, entre, ate, desde, apos, contra, ante, perante.
- **Contrações:** do, da, dos, das, no, na, nos, nas, ao, aos, pelo, pela, pelos, pelas, num, numa, nuns, numas, dum, duma, deste, desta, destes, destas, neste, nesta, nestes, nestas, desse, dessa, desses, dessas, nesse, nessa, nesses, nessas, daquele, daquela, daqueles, daquelas, naquele, naquela, naqueles, naquelas, aquele, aquela, aqueles, aquelas, dele, dela, deles, delas, nele, nela, neles, nelas.
- **Conjunções:** e, ou, mas, que, se, como, quando, porque, pois, porem, nem, embora, enquanto, onde.
- **Pronomes:** ele, ela, eles, elas, eu, voce, seu, sua, seus, suas, este, esta, estes, estas, esse, essa, esses, essas, isso, isto, aquilo, lhe, lhes, me, te, qual, quais, cujo, cuja, cujos, cujas.
- **Verbos:** e (é), sao, foi, foram, era, eram, ser, sendo, sido, esta (está), estao, estava, tem, tinha, ter, ha, houve.
- **Advérbios e quantidades:** nao, mais, muito, muitos, muita, muitas, ja, ainda, tambem, assim, entao, so, apenas, bem, menos, tao, todo, toda, todos, todas.

Formas que coincidem depois da normalização (como "é" e "e", "à" e "a") ficam uma vez só.

### 4.3 `texto.js`

`normalizar(p)` e `dividir(texto)` (a mesma divisão da TP-01). O script usa `dividir`; o aparelho e o servidor só leem `partes` e chamam `normalizar`.

## 5. Servidor — `api/_lib/jogos/tarja-preta/`

- **Dia na fila cifrada:** `{ dia, titulo: string[], partes: string[], pagina, revid, dataRevisao }`. `titulo` e `partes` seguem a TP-01; `pagina` é o título canônico da página, com até 200 caracteres e sem `#<>[]|{}` nem quebra de linha; `revid` é inteiro positivo; `dataRevisao` é `AAAA-MM-DD`.
- **`validar-fila.js`** exporta `validarFila(fila, { modo })` e `paraOAparelho`. Confere:
  - alternância das partes: separador sem letra nem dígito, palavra só com letras, marcas e dígitos;
  - toda palavra normalizada em `^[a-z0-9]{1,24}$` (TP-02);
  - de 60 a 300 palavras no texto; de 1 a 6 no título; pelo menos 1 palavra do título fora da lista comum;
  - nenhuma `pagina` repetida;
  - no modo `final`, pelo menos 30 dias.
- **`paraOAparelho(d)`**: `{ titulo, partes, pagina, revid, dataRevisao }`. Cerca de 2 a 6 KB bruto e menos de 3 KB em gzip.
- **`comunidade`**: `{ tipo: 'faixas', limites: LIMITES, melhorMenor: true }`.
- **`jogo.js`**: como nos jogos da 1ª onda (`fila.gerada.js` nasce `null`). Sem `limiteCorpo`: os 16 KB da base bastam (TP-07).

## 6. Gancho da fila — `scripts/jogos/tarja-preta/fila.mjs`

Opções próprias, tratadas antes de `executarFilaDiaria`:

- `--buscar` (TP-11): busca só as páginas do CSV que ainda não estão em `artigos.json`;
- `--buscar --atualizar`: busca de novo as páginas dos dias que ainda não foram ao ar.

Pedido com falha, página inexistente ou desambiguação (`pageprops.disambiguation`) vira contagem no terminal e mensagem com número de linha no relatório. As outras opções são as da base.

**`dados/fila.csv`:**

| Coluna | Regra (erro, salvo quando diz aviso) |
|---|---|
| `id` | Inteiro ≥ 1, único |
| `dia` | Vazio (reserva) ou inteiro de 1 a 400, único |
| `pagina` | De 1 a 200 caracteres; precisa estar em `artigos.json` (senão: "rode --buscar") |
| `titulo_jogo` | Opcional. Título mostrado no jogo; se vazio, o título canônico sem o parêntese de desambiguação do fim. Precisa ser o título canônico ou um prefixo dele |
| `tema` | `brasil` ou `mundo` |
| `area` | `historia`, `geografia`, `ciencia`, `cultura`, `esporte`, `sociedade` ou `natureza` |
| `revisado` | `sim` ou `nao`; o modo final exige `sim` (os dois revisores leram o trecho no relatório) |
| `nota` | Opcional |

- **`montarDia(linha)`:** pega o extrato em `artigos.json`, aplica a TP-10 (parágrafos, corte, parênteses de escrita não latina, espaços), divide (TP-01) e devolve o dia da seção 5. Problemas vão para `ctx.erros` com o número da linha: trecho curto, palavra fora do alfabeto, palavra longa, título sem palavra fora da lista comum.
- **Avisos:**
  - palavra do título que não aparece no trecho;
  - visitas médias abaixo de 3.000 por mês (artigo pouco conhecido);
  - menos de 50% dos 30 dias com `tema = brasil` ("pé no Brasil");
  - a mesma `area` em 3 dias seguidos;
  - revisão com mais de 2 anos.
- **Entre linhas:** a mesma `pagina` (normalizada) é erro.
- **Modo final:** dias de 1 a N sem lacuna, com N ≥ 30. Reservas como nos outros jogos.
- **`itensDoDia(d)`**: `pagina:<normalizada>`.
- **`relatorioDia(d)`**: título, página, revisão, número de palavras e o trecho com o título destacado. Só vai para o relatório.
- **Mensagens** citam linha e coluna, nunca o valor. Exemplo: `linha 4: o trecho tem palavra fora do alfabeto latino; troque o artigo`.

**Critérios da curadoria** (detalhe em `curadoria.md`):

- cultura geral com pé no Brasil;
- artigo conhecido, com introdução de pelo menos 60 palavras;
- sem listas nem desambiguações;
- título de até 6 palavras;
- fora: política partidária atual, políticos em atividade e pessoas vivas em polêmica atual (pessoa viva pode, fora esses casos: **decidido pelo dev, TP-Q3**), tragédias com menos de 10 anos, violência explícita, sexo e religião em tom de disputa;
- os dois revisores leem o trecho final, e não só o título.

## 7. Fila de exemplo — `api/_lib/jogos/tarja-preta/fila.exemplo.js`

3 dias com textos fictícios escritos no PR (TP-15), com 60 a 120 palavras cada, títulos de 1, 2 e 3 palavras, uma palavra com acento no título, um número e uma palavra comum no título. `pagina: 'Exemplo inventado N'` e `revid` de 1 a 3.

## 8. Telas — `src/jogos/tarja-preta/Jogo.tsx` sobre a `CascaDiaria`

CSS em `tarja-preta.css`, com o prefixo `tp-`.

**Tabuleiro:**

- Título no alto ("Título:" e as tarjas) e o texto em parágrafos.
- Tarja: bloco escuro com largura de cerca de 0,6 em por letra (temas claro e escuro), com o texto oculto para leitor de tela "tapada, 7 letras". Tocar na tarja mostra "7 letras" num balão (TP-16).
- As ocorrências do último palpite ficam destacadas com contorno e negrito, não só cor.
- Campo fixo embaixo da tela em telas estreitas:
  - rótulo "Seu palpite", botão "Revelar";
  - `autocapitalize="none"`, `autocorrect="off"`, `spellcheck={false}`, `enterkeyhint="send"`, fonte de 16 px ou mais;
  - erros com `aria-describedby`:

| Caso | Mensagem |
|---|---|
| Mais de uma palavra ou símbolo | "Digite uma palavra só, sem espaço." |
| Mais de 24 letras | "Palavra longa demais (até 24 letras)." |
| `comum` | "Essa palavra já vem aberta." |
| `repetido` | "Você já tentou essa palavra." |

- Linha de situação: "Palpites: N de 400", "Título: 1 de 2 palavras" e "Texto: N% revelado". Aviso a partir de 380: "Restam 20 palpites."
- "Seus palpites (N)": lista que abre e fecha, com a contagem de cada um ("rio · 12"), filtro "só os que acharam" e o botão "Próxima ocorrência" do último palpite (rola até ela).
- Botão "Desistir e ver o artigo", com confirmação ("Desistir mostra o artigo e encerra a partida de hoje.").
- Embaixo do texto, o aviso da TP-13 (ou "Texto inventado para o ensaio.").
- Anúncio (`textoDaAcao`): "rio: 12 ocorrências.", "rio: nenhuma ocorrência." ou "Você revelou o título!".

**Fim:**

- "Você revelou o título em N palpites!" ou "Não foi dessa vez."
- O título, grande, e o texto todo aberto; as palavras que a pessoa não revelou aparecem sublinhadas com pontos e com o texto oculto "não revelada".
- "Ler o artigo na Wikipédia" (link da revisão, nova aba, `rel="noopener noreferrer"`, com o texto "abre em nova aba" para o leitor de tela).
- `creditos` (na casca): "Trecho adaptado de “`<Título>`”, da Wikipédia em português (revisão de DD/MM/AAAA), escrito pelos autores listados no histórico do artigo. Licença CC BY-SA 4.0. Mudanças: trecho cortado, palavras tapadas, notas e parênteses de pronúncia removidos." Links: revisão, histórico e licença (`https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br`). No ensaio, sem links.

**Textos:**

- Resumo no hub: "Descubra o artigo da Wikipédia escondido sob as tarjas."
- "Como jogar":
  1. "O texto é o começo de um artigo da Wikipédia em português, com as palavras tapadas."
  2. "Digite uma palavra: todas as vezes que ela aparece são reveladas. Acento e maiúscula não contam."
  3. "As palavras mais comuns, como “de”, “o” e “que”, já vêm abertas."
  4. "Você vence quando revela todas as palavras do título."
- `ehVitoria`: `valor !== 401`.
- `rotuloDaFatia`: "até 10 palpites", "de 11 a 20", …, "de 301 a 400" e, na última, "Não revelou".

**Compartilhar** (`compartilhar.js`): "Revelei o título em N palpites" ou "Não revelei o título", e "Texto revelado: N%". Não leva palavra nenhuma.

**360 px e acessibilidade:** texto com 16 px e `overflow-wrap: anywhere`; o campo fixo não cobre a última linha (espaço de sobra no fim); nada rola na horizontal. Resumo "Palpites… Título… Texto…" em `aria-live="polite"` só depois de cada palpite. Destaque sem animação com `prefers-reduced-motion`.

## 9. Tarefas

| Id | Agente | O quê | Pronto quando | Depende |
|---|---|---|---|---|
| T1 | `hdl:implementador` | `texto.js`, `comuns.js`, `regras.js` e os testes | Seção 10.1 | — |
| T2 | `hdl:implementador` (servidor) | `validar-fila.js`, `jogo.js`, `fila.exemplo.js`, `fila.gerada.js` (`null`) e `api/_testes/tarja-preta.test.mjs` | Seção 10.3 | T1 |
| T3 | `hdl:implementador` (scripts) | `fila.mjs` (`--buscar`, corte, divisão e conferências) e o teste com `fetch` falso | Seção 10.2 | `validar-fila.js` de T2 |
| T4 | `hdl:implementador` (cliente) | `Jogo.tsx`, `textos.js`, `compartilhar.js` com teste e `tarja-preta.css` | Seção 8 em 360, 390 e 1280 px | T1. **Paralela** a T2 e T3 |
| T5 | Curadoria (quem orquestra, mais 2 revisores) | Escolher as páginas, `--buscar`, ler os trechos no relatório, `--rascunho` e depois o final | O terminal mostra só contagens; 30 dias; `inicio: null` | T3 (e TP-Q4 respondida) |
| T6 | `hdl:implementador` | `meta.js` (resumo e `pronto: true`) junto com `REGRAS` e a definição | Teste de consistência verde | T2 e T4 |
| T7 | `hdl:redator` | README, `api.yaml`, `curadoria.md` (critérios, licença, crédito), `telas.md` e `adr-009-tarja-preta.md` | Sem conteúdo real | T4. **Paralela** a T5 |
| T8 | `hdl:testador`, depois `hdl:revisor` e `hdl:seguranca` | Seção 13 da base, passos 6 e 7, e a revisão (tamanho do corpo, links montados, nada de jogada em log, crédito) | Tudo verde | T1 a T7 |

## 10. Testes

1. **Regras e texto:**
   - `normalizar`: acento, cedilha, maiúscula, `º`, `ª` e `²`;
   - `dividir`: hífen, apóstrofo, números com ponto, parágrafos, texto que começa com palavra;
   - palpite revela todas as ocorrências no título e no texto;
   - comum e repetido recusados sem contar;
   - vitória no palpite que revela a última palavra do título, mesmo com palavra comum no título;
   - desistência e teto dão `valor` 401 e o código da última faixa;
   - `lerJogada` recusa maiúscula, acento, espaço, 25 letras, número fora de texto e objeto com outra chave;
   - 300 partidas legais sorteadas com semente fixa são aceitas por `refazerPartida` com o mesmo fim; recusa jogada depois do fim, 401 jogadas e registro sem fim;
   - **corpo no pior caso:** 400 palpites de 24 letras e um token de 2.048 caracteres serializados ficam abaixo de 16.384 bytes (asserção com o número);
   - o compartilhar não contém nenhuma palavra do título nem do texto;
   - `comuns.js` não tem forma repetida nem palavra fora de `^[a-z0-9]+$`.
2. **Gancho**, com `fetch` falso e CSV temporário:
   - o pedido leva o `User-Agent` da TP-12 e `maxlag`; trata 403, página inexistente e desambiguação;
   - corte da TP-10 (parágrafos, teto de 300, mínimo de 60, frase longa);
   - parêntese com escrita não latina removido; palavra fora do alfabeto acusada;
   - nada do trecho nem do título no terminal;
   - reservas e exemplo conferidos; página repetida recusada.
3. **Servidor:**
   - definição válida, com o mesmo `REGRAS`; todo fim possível dá um código das faixas;
   - `paraOAparelho` traz exatamente as 5 chaves e fica abaixo de 100 KB com gzip (na prática, abaixo de 3 KB);
   - o exemplo é válido;
   - partida pelo handler em ensaio: 400 palpites dá 200; jogada a mais ou palavra comum no registro dá 400 com 0 comandos.
4. **Manual:** teclado do Android e do iOS (sem correção automática), campo fixo com o teclado aberto, NVDA e TalkBack lendo as tarjas, links do crédito e 360 px.

## 11. Riscos e dúvidas

| Risco | Como reduzir |
|---|---|
| Título que se deduz cedo (a 1ª frase quase sempre começa por ele) | Parte do gênero. Tudo vem tapado, e o título conta para a vitória só quando todas as palavras dele aparecem |
| Normalização frustra (plural e flexão) | TP-03 e TP-Q1. Uma versão 2 das regras pode juntar formas, com `versao` nova |
| Tema polêmico ou erro no texto da Wikipédia | Critérios da seção 6; 2 revisores leem o trecho final; a revisão fica congelada |
| Atribuição CC BY-SA mal feita | TP-13, revisão de segurança e texto em `curadoria.md` |
| API da Wikipédia bloqueia o script | `User-Agent` com contato (TP-12), 1 pedido por vez e `maxlag` |
| Registro grande demais | TP-07 com teste do pior caso |
| Artigo pouco conhecido | Aviso de visitas (seção 6) e revisão |

**Respostas do dev às dúvidas de produto (2026-12-05):**

- **TP-Q1:** só a **forma exata** revela. Acento e maiúscula não contam; plural e flexões não (palpite "rio" não revela "rios").
- **TP-Q2:** botão **"Desistir e ver o artigo"**, com confirmação. Conta como "Não revelou" na comunidade e quebra a sequência.
- **TP-Q3:** pessoa viva pode ser a resposta, **menos** políticos em atividade e pessoas em polêmica atual. É regra da curadoria (`curadoria.md`).
- **TP-Q4:** o `--buscar` se identifica com o User-Agent `HDL-Jogos-Curadoria/1.0 (+https://www.hdlsolucoes.dev.br/jogos/)`, sem e-mail nem nome de pessoa.

**Decisões técnicas tomadas aqui** (registradas; o dev pode pedir mudança): teto de 400 palpites (TP-07); lista de palavras comuns (seção 4.2); tamanho do trecho (TP-10); faixas (TP-09); largura da tarja pelo número de letras (TP-16).

## 12. Cabe no checklist da base (seção 13) sem tocar em arquivo comum

**Sim.** O PR cria e edita só arquivos de:

- `src/jogos/tarja-preta/`;
- `api/_lib/jogos/tarja-preta/`;
- `scripts/jogos/tarja-preta/`;
- `docs/jogos/tarja-preta/`;
- `docs/jogos/adr-009-tarja-preta.md`;
- `api/_testes/tarja-preta.test.mjs`.

O limite de 16 KB da base basta (TP-07). Não usa dependência nova: `fetch`, `Intl` e `normalize` são nativos.

**Ajustes de base recomendados, sem bloquear** (no PR #88, ainda aberto, ou num PR próprio de correção, D-29):

1. **`GraficoComunidade` com faixas** (`src/jogos/diario/ui.tsx`): esconder as faixas vazias nas duas pontas, mantendo sempre a faixa da pessoa. Hoje ele desenha uma linha por faixa: 15 na Tarja Preta e 17 no Coroas, quase todas vazias nos primeiros dias. Sem o ajuste, o gráfico funciona, só fica longo em 360 px.
2. **Percentil só na vitória** (`src/jogos/diario/CascaDiaria.tsx`): calcular `percentil` só quando `ehVitoria(fim)`. Sem o ajuste, quem desiste da Tarja Preta lê "Seu resultado foi melhor que o de N% das pessoas", com N calculado no meio da faixa "Não revelou". No mesmo ajuste, corrigir o comentário de `percentilNasFaixas` em `src/jogos/diario/comunidade.js`, que diz devolver `null` na faixa aberta, mas devolve o meio dela.

## 13. Versão

Sem bump (D-33). Entra na 1.17.0 (minor) do PR de release.

## 14. Construção: o que mudou em relação ao plano

- **Crédito completo na revelação.** A `CascaDiaria` aceita `creditos` só como `ReactNode` estático, e a atribuição precisa do artigo do dia (`pagina`, `revid`, `dataRevisao`). Por isso a atribuição completa fica dentro da revelação do jogo (`fim`), e o `creditos` da casca não é usado. A casca não foi alterada.
- **Busca: relatório próprio.** O `--buscar` grava as mensagens (com o número da linha, sem conteúdo) em `dados/relatorio-busca.md`, e as contagens vão ao terminal. O `--buscar` não gera fila nem pede a chave. As visitas vêm do mesmo pedido (`prop=pageviews`, últimos 60 dias, em média por mês), e pedidos que a Wikipédia manda esperar (`maxlag`, 429, 503) são repetidos até 3 vezes; 403 ou 3 recusas seguidas param a busca.
- **Lista de comuns:** 160 formas (o plano dizia cerca de 150).
- **Link e aviso de ensaio:** a tela troca o crédito (durante a partida e na revelação) por "Texto inventado para o ensaio." só quando o ensaio serve a fila de exemplo (`ensaio.conteudo === 'exemplo'`); o ensaio com a fila real mostra o crédito de verdade.
- **Pior caso do corpo:** o teste do servidor manda 400 palpites de 24 letras e um token de 2.048 caracteres pelo handler real e recebe 200 (cerca de 12,9 KB, abaixo dos 16 KB).
- **Fila real:** `fila.gerada.js` continua `export default null`; o dev a gera cifrada, com a chave, depois da curadoria.

## 15. Dicas (2026-12-13)

O jogo ganhou até 5 dicas por dia, abertas uma por vez, cada uma somando 5 palpites. O planejamento, as decisões (TPD-01 a TPD-17), a publicação e os testes estão em [PLANO-dicas.md](PLANO-dicas.md). O registro da decisão está na seção "Dicas (2026-12-13)" da [ADR-009](../adr-009-tarja-preta.md). Este plano continua valendo para tudo o que as dicas não mudam.
