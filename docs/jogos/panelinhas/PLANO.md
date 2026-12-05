# Plano — Panelinhas

Planejamento de 2026-12-05 · branch `feature/jogo-panelinhas`, a partir da base dos jogos diários · produto `site-hdl` · **sem bump de versão** (D-33) · base: [../diario/PLANO.md](../diario/PLANO.md) e [ADR-003](../adr-003-motor-desafio-diario.md) · ADR reservada: `adr-004-panelinhas.md` (o PR escreve a partir da seção 2).

Decisões deste jogo: **PN-01**, **PN-02** e assim por diante. **Sigilo (D-28):** este documento não traz palavra, tema nem grupo real, nem exemplo que possa coincidir com eles.

## 1. Entendimento

O jogo mostra 16 palavras embaralhadas, que formam 4 grupos de 4 com um tema escondido. Os níveis vão de 1 (fácil) a 4 (difícil), cada um com uma cor. A pessoa escolhe 4 palavras e envia. Se acertar, o grupo aparece com o tema. Se errar, perde uma das 4 vidas, e no 4º erro a partida acaba. Quando 3 das 4 palavras são do mesmo grupo, o jogo avisa "faltou uma". No fim aparecem todos os temas. O compartilhar mostra a grade de cores das tentativas, sem spoiler. A fila tem 30 dias de mistura brasileira, com 1 grupo de tecnologia por dia, mais reservas.

## 2. Decisões

| # | Decisão | Origem | Por quê |
|---|---|---|---|
| PN-01 | O aparelho recebe `{ palavras: string[16], grupos: [{ nivel, tema, itens: number[4] }] }`, com os grupos em ordem de nível e `itens` como índices em `palavras` | Arquiteto | Índice dispensa normalizar texto e deixa a jogada pequena. A partida roda no aparelho (D-11) |
| PN-02 | A jogada é `{ palavras: [a, b, c, d] }`: 4 índices distintos de 0 a 15, na ordem em que a pessoa tocou. As regras comparam como conjunto | Arquiteto | A ordem do toque só serve para a grade de compartilhar |
| PN-03 | Tentativa igual a uma errada anterior (`repetida`) e palavra de grupo já achado (`ja_achada`) são recusadas por `aplicar`: não entram no registro e não contam erro | Dev ("repetida não conta erro") + arquiteto | O aparelho nunca manda essas jogadas. Por isso o servidor recusa o registro que as traga |
| PN-04 | "Faltou uma": uma tentativa errada com 3 palavras do mesmo grupo devolve `ultimaAcao: 'quase'` e conta erro | Dev ("desejável") | — |
| PN-05 | `maxJogadas` = **7** (3 erros e 4 acertos, ou 4 erros e 3 acertos). Corrige o 8 do esboço (§12 da base) | Arquiteto | É o maior registro possível |
| PN-06 | **Ordem:** o gerador sorteia as 16 com `ordenarComChave(chave, 'panelinhas', 'palavras:<dia>', palavras)`. O aparelho mostra essa ordem, que é a mesma para todos, e tem um botão "Embaralhar" local: não é guardado nem vai no registro. Não há embaralhamento por aparelho com semente | Arquiteto | A ordem determinística não muda dia publicado quando a fila é gerada de novo. A posição não dá pista, então não há o que esconder por aparelho |
| PN-07 | O grupo de tecnologia fica marcado na fila (`tecnologia`: nível de 1 a 4) e é conferido pelo gancho e pelo `validarFila`. Não vai ao aparelho | Dev (1 por dia) + arquiteto | O validador garante a regra; a pessoa não precisa saber |
| PN-08 | Comunidade em `categorias`, com códigos `['0', '1', '2', '3', 'x']`: vitória com N erros ou derrota | Base §12 | — |
| PN-09 | O último grupo **não** se completa sozinho: a pessoa envia as 4 palavras que sobraram | Dev (PN-Q1, decidido) | É como no jogo conhecido. Mudar isso altera o `maxJogadas` (6) e a grade |
| PN-10 | A entrada do gancho é um CSV com uma linha por dia e as palavras de cada grupo separadas por `\|`. Reserva é a linha com `dia` vazio: é conferida e não entra na fila | Arquiteto | Usa o `lerCsv` que já existe (`scripts/jogos/disco-de-ouro/csv.mjs`) e o caminho padrão da base (`dados/fila.csv`) |
| PN-11 | A conferência contra o exemplo público é por **tema e por palavra** (normalizados), na fila e nas reservas | Arquiteto | O exemplo não pode antecipar nenhuma palavra real |
| PN-12 | Cores e nomes dos níveis: 1 amarelo "Fácil", 2 verde "Médio", 3 azul "Difícil", 4 roxo "Muito difícil". Texto escuro com contraste de pelo menos 4,5:1 nos dois temas. No compartilhar: 🟨 🟩 🟦 🟪 | Dev (PN-Q2, decidido) | Convenção conhecida. O nome do nível aparece em texto, então a cor nunca é o único sinal |

## 3. Impacto

| Área | O que muda |
|---|---|
| Dados | Redis da base: `{prefixo}:pn:r:{dia}:{sid}` e `{prefixo}:pn:c:{dia}`, com os campos `0`, `1`, `2`, `3` e `x`. No aparelho: `hdl-jogos:pn:partida`, `:historico` e `:como-jogar` |
| Contratos | Nenhum contrato comum muda. O jogo define a forma de `conteudo` e de `jogadas`, descrita em `docs/jogos/panelinhas/api.yaml` |
| Segurança | A fila vai cifrada com `JOGOS_CHAVE_FILAS` (AAD `panelinhas:fila:v1`). O conteúdo de hoje vai ao aparelho (risco R5, aceito). Log e terminal nunca mostram conteúdo |
| Outros produtos | Nenhum. A meta da base continua valendo: até 4 comandos por partida |

## 4. Regras puras — `src/jogos/panelinhas/regras.js`

Exporta `REGRAS` (`RegrasJogoDiario`, `versao: 1`) e as constantes `NIVEIS = [1, 2, 3, 4]`, `MAX_ERROS = 4` e `TOTAL_PALAVRAS = 16`. Não importa nada de `api/`. Usa só ES2020, porque o `tsconfig.app.json` usa a lib ES2020: nada de `.at()`, `Object.hasOwn` nem `structuredClone`.

- **`estadoInicial(conteudo)`**: `{ achados: [], erros: 0, tentadas: [] }`. `achados` guarda os níveis na ordem em que foram achados. `tentadas` guarda as chaves das tentativas erradas, no formato `'a-b-c-d'`, com os índices em ordem crescente.
- **`lerJogada(bruta)`**: aceita um objeto com `palavras`, uma lista de exatamente 4 inteiros distintos de 0 a 15. Devolve `{ palavras: <ordenados> }`; qualquer outra coisa devolve `null`. Campos extras são ignorados.
- **`aplicar(estado, { palavras }, conteudo)`**, nesta ordem:

| Caso | Resultado |
|---|---|
| Alguma palavra é de um nível já achado | `{ ok: false, codigo: 'ja_achada' }` |
| A chave já está em `tentadas` | `{ ok: false, codigo: 'repetida' }` |
| As 4 palavras são de um grupo | O nível entra em `achados`, com `ultimaAcao: 'achou:<nivel>'`. No 4º grupo, `fim = { codigo: String(erros), valor: erros }` |
| 3 palavras de um mesmo grupo | `erros + 1`, a chave entra em `tentadas`, `ultimaAcao: 'quase'` |
| Outro erro | `erros + 1`, a chave entra em `tentadas`, `ultimaAcao: 'errou'` |
| `erros` chega a 4 | `fim = { codigo: 'x' }` (sem `valor`) |

- **`maxJogadas`**: 7 (PN-05).
- **O servidor recusa** (400 `resultado_invalido`, pelo `refazerPartida`):
  - jogada que não é objeto, sem 4 índices, com índice fora de 0 a 15, repetido ou não inteiro;
  - palavra de grupo já achado ou tentativa repetida;
  - jogada depois do fim;
  - mais de 7 jogadas;
  - registro sem fim.

## 5. Servidor — `api/_lib/jogos/panelinhas/`

- **Dia na fila cifrada:** `{ dia, palavras: string[16], grupos: [{ nivel, tema, itens: number[4] }] × 4, tecnologia: 1..4 }`.
- **`validar-fila.js`** exporta `validarFila(fila, { modo })` e `normalizar(texto)`, que tira acentos, maiúsculas, espaços e hífens. Ele confere só a **forma**, e roda no servidor e no gancho:
  - 16 textos de 1 a 12 caracteres, distintos depois de normalizar;
  - 4 grupos com níveis 1, 2, 3 e 4, em ordem;
  - tema de 1 a 80 caracteres;
  - `itens` com 4 índices distintos, e a união dos 4 grupos dá exatamente 0 a 15;
  - `tecnologia` de 1 a 4;
  - no modo `final`, pelo menos 30 dias.

  As mensagens têm a forma `dia N: grupos[2].itens …`, sem conteúdo.
- **`paraOAparelho(d)`**: `{ palavras: [...d.palavras], grupos: d.grupos.map(({ nivel, tema, itens }) => ({ nivel, tema, itens: [...itens] })) }`. É uma lista de campos permitidos: nem `dia` nem `tecnologia` saem. Fica com cerca de 1 KB.
- **`comunidade`**: `{ tipo: 'categorias', codigos: ['0', '1', '2', '3', 'x'] }`.
- **`jogo.js`** monta o objeto `{ slug, regras: REGRAS, conteudo: { tipo: 'fila', gerada, exemplo, validarFila }, paraOAparelho, comunidade }`, com imports estáticos de `./fila.gerada.js` e `./fila.exemplo.js`, e não executa mais nada no topo. O `fila.gerada.js` nasce com `export default null` (situação `ausente` no ensaio) e o script o sobrescreve.

## 6. Gancho da fila — `scripts/jogos/panelinhas/fila.mjs`

`executar(argv, deps)` chama `executarFilaDiaria(argv, JOGO, deps)`. O CSV é UTF-8, lido com `lerCsv` de `scripts/jogos/disco-de-ouro/csv.mjs`. Todo texto passa por `normalize('NFC')`, e os limites contam pontos de código (`[...texto].length`), para um acento decomposto não estourar os 12 caracteres.

| Coluna | Regra (erro, salvo quando diz aviso) |
|---|---|
| `id` | Inteiro ≥ 1, único (o id da curadoria) |
| `dia` | Vazio (reserva) ou inteiro de 1 a 400, único |
| `tecnologia` | Inteiro de 1 a 4: o nível do grupo de tecnologia |
| `tema_1` … `tema_4` | De 1 a 80 caracteres, sem quebra de linha (aviso acima de 50). O sufixo é o nível |
| `palavras_1` … `palavras_4` | Exatamente 4 itens separados por `\|` (os espaços das pontas são ignorados). Cada item tem de 1 a 12 caracteres e casa com `^[\p{L}\p{N}]+(?:[ -][\p{L}\p{N}]+)*$` (flag `u`) |
| `revisado` | `sim` ou `nao`; o modo final exige `sim` (os dois revisores aprovaram) |
| `nota` | Opcional, livre, ignorada (por exemplo, as pistas falsas da curadoria) |

- **Na linha:** as 16 palavras são distintas depois de normalizar. Palavra igual ao tema do próprio grupo é erro; tema contido na palavra é aviso.
- **Entre linhas** (fila e reservas):
  - tema repetido é erro;
  - grupo com as mesmas 4 palavras é erro;
  - a mesma palavra em dias diferentes é aviso.
- **Modo final:** dias de 1 a N sem lacuna, com N ≥ 30. O `--rascunho` aceita menos dias e `revisado = nao`.
- **Reservas:** passam pelas mesmas regras e pela conferência com o exemplo. Viram um aviso com a contagem e não entram na fila.
- **Mensagens:** citam linha e coluna, nunca o conteúdo. Por exemplo: `linha 9, coluna palavras_3: esperadas 4 palavras separadas por "|", vieram 3` e `linha 12, coluna tema_2: tema igual ao da linha 4, coluna tema_1`.
- **`montarDia(linha, { chave })`:** junta as palavras dos níveis 1 a 4, ordena com `ordenarComChave` (PN-06) e calcula `grupos[n].itens` com as novas posições, em ordem crescente.
- **`itensDoDia(d)`:** `tema:<normalizado>` de cada grupo e `palavra:<normalizada>` de cada uma das 16 (PN-11).
- **`relatorioDia(d)`:** uma linha por nível, com tema, palavras e a marca de tecnologia. Isso só vai para o relatório, fora do git.
- **`formaDoDia`:** o padrão (o dia inteiro).
- **`conferirPublicada`:** não tem.

Se o gancho acusar repetição com o exemplo, troque o item **no exemplo** antes do primeiro commit dele. Se o exemplo já estiver no git, troque o dia real por uma reserva, para o histórico do exemplo não apontar o que há na fila real.

## 7. Fila de exemplo — `api/_lib/jogos/panelinhas/fila.exemplo.js`

Mesma forma do PA: `{ versao: 1, formato: 'aberto', jogo: 'panelinhas', inicio: null, fila: { versao: 1, jogo, geradoEm, rascunho: true, dias } }`.

- **3 dias inventados**, já no formato da fila (com as palavras embaralhadas à mão e `itens` coerentes), e com `tecnologia` em cada dia.
- Para testar a tela, o exemplo precisa ter:
  - uma palavra de 12 caracteres sem espaço;
  - um item de duas palavras;
  - um item com hífen;
  - um grupo que provoque "faltou uma".
- O conteúdo é inventado e diferente da fila real (o gancho confere).

## 8. Telas — `src/jogos/panelinhas/Jogo.tsx` sobre a `CascaDiaria`

A casca cuida de carregando, erro, sem desafio, ensaio, verificação, envio, comunidade, sequência, compartilhar e contagem. `children` e `fim` devolvem componentes (`{(ctx) => <Tabuleiro {...ctx} />}`) e nunca chamam hook direto, porque a casca troca um pelo outro no fim. O CSS fica em `panelinhas.css`, com o prefixo `pn-`.

**Tabuleiro (jogando):**

- Grupos achados, na ordem em que foram achados: uma faixa na cor do nível, com o nome do nível em texto, o tema em negrito e as 4 palavras.
- Grade com 4 colunas das palavras que restam. Cada palavra é um `<button aria-pressed>`. A selecionada fica com fundo escuro, texto claro e borda, para a cor não ser o único sinal. São no máximo 4; um 5º toque não faz nada e avisa "Escolha no máximo 4 palavras".
- "Erros restantes: N", com 4 marcadores (o texto é o sinal; os marcadores são `aria-hidden`).
- Botões "Embaralhar", "Desmarcar" (desabilitado sem seleção) e "Enviar" (habilitado só com 4).
- Depois de errar, a seleção continua (para trocar uma palavra). Depois de acertar, ela é limpa.
- Avisos: o visível e o do leitor de tela (`anunciar`) dizem a mesma coisa:

| Caso | Aviso |
|---|---|
| Achou um grupo | "Grupo achado: <tema>." |
| `quase` | "Faltou uma! Erros restantes: N." |
| `errou` | "Não é um grupo. Erros restantes: N." |
| `repetida` | "Você já tentou essas 4." |
| `ja_achada` | "Essas palavras já estão em um grupo." |

**Fim (revelação):**

- O título diz "Você achou os 4 grupos!" (e, abaixo, "com N erro(s)") ou "Não foi dessa vez.".
- Os 4 grupos aparecem em ordem de nível, e o que não foi achado leva o texto "não achado".
- "Suas tentativas": a grade de quadrados, `aria-hidden`, mais uma lista para o leitor de tela no formato "Tentativa 2: 3 palavras do nível 1 e 1 do nível 2".

**Textos:**

- Resumo no hub: "Separe 16 palavras em 4 grupos com algo em comum."
- "Como jogar":
  1. "Ache 4 grupos de 4 palavras com algo em comum."
  2. "Escolha 4 palavras e toque em Enviar. Os grupos vão do mais fácil (amarelo) ao mais difícil (roxo)."
  3. "Você tem 4 erros para gastar; no 4º, a partida acaba."
  4. "Se 3 das 4 forem do mesmo grupo, avisamos: faltou uma."
- `ehVitoria`: `codigo !== 'x'`.
- `rotuloDaFatia`: `0` "Sem erro", `1` "1 erro", `2` e `3` "N erros", `x` "Não fechou".
- Sem `creditos` próprios.

**Compartilhar** (`compartilhar.js`, puro): a primeira linha é "Achei os 4 grupos sem erro" (ou "com 1 erro", "com N erros") ou "Achei N de 4 grupos". Depois vem uma linha por jogada, com 4 quadrados na cor do nível de cada palavra, na ordem do toque. Não há palavra nem tema. A casca acrescenta o título, o número e o link.

**Acessibilidade e 360 px:**

- A grade fica em 4 colunas com espaço de 6 a 8 px entre elas, e cada botão tem pelo menos 44 px (até 64 px com duas linhas).
- A fonte cai com o tamanho da palavra (até 6, de 7 a 9 e de 10 a 12 caracteres). A palavra pode quebrar em até 2 linhas, com `hyphens: auto` e `overflow-wrap: anywhere`.
- Não pode haver rolagem horizontal, nem com 12 caracteres sem espaço.
- A tremida do erro e a subida do grupo somem com `prefers-reduced-motion`.
- O foco só se move depois da primeira jogada: depois de um grupo achado, vai para o primeiro botão da grade.

## 9. Tarefas

| Id | Agente | O quê | Pronto quando | Depende |
|---|---|---|---|---|
| T1 | `hdl:implementador` | `src/jogos/panelinhas/regras.js` e `regras.test.mjs` | Os testes da seção 10.1 passam | — |
| T2 | `hdl:implementador` (servidor) | `api/_lib/jogos/panelinhas/validar-fila.js`, `jogo.js`, `fila.exemplo.js` e `fila.gerada.js` (`null`); `api/_testes/panelinhas.test.mjs` | Seção 10.3 | T1 |
| T3 | `hdl:implementador` (scripts) | `scripts/jogos/panelinhas/fila.mjs` (com `csv.mjs`, se quiser) e `fila.test.mjs` | Seção 10.2 | `validar-fila.js` de T2 |
| T4 | `hdl:implementador` (cliente) | `Jogo.tsx`, `textos.js`, `compartilhar.js` e o teste dele, e `panelinhas.css` | Seção 8 em 360, 390 e 1280 px, no ensaio com o exemplo | T1 (em paralelo com T2 e T3) |
| T5 | Curadoria (quem orquestra, mais 2 revisores) | Converter `revisado.json` para o CSV da seção 6; rodar `--rascunho` e depois o modo final | O terminal mostra só contagens; a fila cifrada tem 30 dias e `inicio: null` | T3 |
| T6 | `hdl:implementador` | `meta.js` (resumo e `pronto: true`) junto com REGRAS e a definição | O teste de consistência da base passa. Antes disso ele falha no meio do PR, e isso é esperado | T2 e T4 |
| T7 | `hdl:redator` | README do jogo pronto, `api.yaml` (`conteudo` e `jogadas`), `curadoria.md`, `telas.md` e `docs/jogos/adr-004-panelinhas.md` | Sem conteúdo real | T4 |
| T8 | `hdl:testador`, depois `hdl:revisor` e `hdl:seguranca` | Seção 13 da base, passos 6 e 7, e a revisão do diff | Tudo verde, e nada fora das pastas do jogo | T1 a T7 |

T2, T3 e T4 rodam em paralelo depois de T1.

## 10. Testes

1. **Regras** (`regras.test.mjs`):
   - estado inicial;
   - os casos da tabela da seção 4, com `achou:<n>`, `quase`, `errou`, `repetida` e `ja_achada`;
   - vitória com 0 e com 3 erros (código e valor) e derrota `x` com 0 a 3 grupos achados;
   - `lerJogada` recusa: não objeto, 3 ou 5 índices, índice repetido, 16, -1, 1.5 e `'3'`.
   - **Partida refeita:** 500 partidas legais sorteadas com semente fixa dão em `refazerPartida` o mesmo fim da aplicação passo a passo. O `refazerPartida` recusa jogada depois do fim, 8 jogadas, partida sem fim e objeto com *getter* que lança erro.
   - **Compartilhar:** o texto não contém nenhuma das 16 palavras nem dos 4 temas; a cor segue o nível; a ordem segue o toque.
2. **Gancho** (`scripts/jogos/panelinhas/fila.test.mjs`), com CSV temporário e marcas fáceis de procurar:
   - nenhuma marca na saída do terminal;
   - toda mensagem cita linha e coluna;
   - as reservas ficam fora da fila e são conferidas;
   - com a mesma chave, o módulo decifrado sai igual; com outra chave, a ordem muda;
   - os `itens` apontam para as palavras do grupo certo;
   - `tecnologia` é conferida;
   - repetição com o exemplo é recusada, no dia e na reserva;
   - o modo final exige 30 dias e `revisado = sim`.
3. **Servidor** (`api/_testes/panelinhas.test.mjs`, com `api/_testes/apoio-diario.mjs`):
   - a definição passa em `validarDefinicao` e usa o mesmo objeto `REGRAS`;
   - todo fim possível está em `comunidade.codigos`;
   - `paraOAparelho` traz exatamente as chaves `palavras` e `grupos` e fica abaixo de 100 KB com gzip;
   - o exemplo passa em `validarFila` e tem 3 dias;
   - partida pelo handler, em ensaio: registro legal dá 200 com o código; registro ilegal dá 400 `resultado_invalido` com 0 comandos.
4. **Manual na staging:** os passos da seção 13 da base, com uma palavra de 12 caracteres em 360 px.

## 11. Riscos e dúvidas

| Risco | Como reduzir |
|---|---|
| Palavra que cabe em dois grupos | Curadoria: a pegadinha fica no nível 4, e os dois revisores conferem que cada palavra fecha um só grupo |
| Grupo de tecnologia difícil para leigos | Curadoria: preferir tecnologia do dia a dia; o nível do grupo é livre |
| Palavra longa em 360 px | PN-12, seção 8 e o exemplo com 12 caracteres |
| Trapaça olhando o conteúdo de hoje | R5, aceito pelo dev |

**Dúvidas de produto (para o dev):**

Decididas pelo dev depois do planejamento:

- **PN-Q1:** o último grupo **não** se completa sozinho (PN-09 fica como está).
- **PN-Q2:** níveis amarelo "Fácil", verde "Médio", azul "Difícil" e roxo "Muito difícil", com o nome escrito junto da cor (PN-12).
- **PN-Q3:** os textos da seção 8 (resumo do hub, "Como jogar" e compartilhar) estão **aprovados** como estão.

## 12. Cabe no checklist da base (seção 13) sem tocar em arquivo comum

**Sim.** O PR cria e edita só arquivos destas pastas:

- `src/jogos/panelinhas/`;
- `api/_lib/jogos/panelinhas/`;
- `scripts/jogos/panelinhas/`;
- `docs/jogos/panelinhas/`;
- `docs/jogos/adr-004-panelinhas.md`;
- `api/_testes/panelinhas.test.mjs`.

Ele só importa peças comuns (`CascaDiaria`, `ordenarComChave`, `executarFilaDiaria` e `lerCsv`), sem mudá-las. Não usa dependência nova.

Nota de construção: a base já entrega o estado de **depois** da jogada ao `textoDaAcao` (commit `d24a2d5`), então o aviso conta os erros restantes direto, como `MAX_ERROS - ctx.estado.erros`.

## 13. Versão

Sem bump (D-33). Entra na 1.17.0 (minor) do PR de release.

## 14. Construção

Feita na branch `feature/jogo-panelinhas`. Divergências em relação ao plano: nenhuma de contrato. Os arquivos de teste auxiliares `src/jogos/panelinhas/conteudo-teste.mjs` (conteúdo inventado) e `scripts/jogos/panelinhas/csv.mjs` (leitura e regras do CSV, separadas do `fila.mjs`) são só organização. A fila real ainda não foi gerada (falta `JOGOS_CHAVE_FILAS`): `fila.gerada.js` fica com `export default null`, e o ensaio mostra `filaReal: ausente`.
