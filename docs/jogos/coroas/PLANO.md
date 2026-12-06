# Plano — Coroas

Planejamento de 2026-12-05 · branch `feature/jogo-coroas`, a partir da base dos jogos diários (D-29) · produto `site-hdl` · **sem bump de versão** (D-33) · base: [../diario/PLANO.md](../diario/PLANO.md) e [ADR-003](../adr-003-motor-desafio-diario.md) · ADR reservada: `adr-008-coroas.md` (o PR escreve a partir da seção 2).

**Status (2026-12-05):** construído na branch `feature/jogo-coroas`; o dev respondeu CR-Q1 a CR-Q3 (seção 10). Mudanças em relação ao plano inicial estão marcadas com "(construção)".

Decisões deste jogo: **CR-01**, **CR-02** e assim por diante. **Sigilo (D-28):** não há fila. Os tabuleiros reais saem da semente secreta do dia, e nenhum documento, teste ou saída de script mostra tabuleiro real. Os testes usam só a semente de ensaio, que é pública.

## 1. Entendimento

A tela mostra uma grade n×n dividida em n regiões de cor. A pessoa põe uma coroa por linha, uma por coluna e uma por região, sem coroas encostadas, nem na diagonal. Ela pode marcar "X" nas casas que já sabe que não têm coroa. O tabuleiro do dia sai de um gerador com **solução única**, a partir da semente secreta do dia (derivada de `JOGOS_CHAVE_FILAS`), sem fila. O tamanho cresce na semana, de 7×7 na segunda a 10×10 no domingo. O resultado é o **tempo**, comparado com o de quem jogou no dia (percentil), sem ranking público e sem apelido. O servidor confere a solução e a plausibilidade do tempo.

## 2. Decisões

| # | Decisão | Origem | Por quê |
|---|---|---|---|
| CR-01 | **Tamanho pelo dia da semana** (de `dia`, em UTC ao meio-dia): segunda e terça 7×7, quarta e quinta 8×8, sexta e sábado 9×9, domingo 10×10 | Dev ("7×7 na segunda até 10×10 no domingo; defina a tabela") + arquiteto | Cresce de forma regular, e o domingo fica com o maior |
| CR-02 | **Conteúdo gerado** (`conteudo.tipo: 'gerado'`), com `versoes: [{ desde: null, gerar: gerarV1 }]`. Qualquer mudança que altere a saída vira uma versão nova, com `desde` num dia futuro | Base D-07 | Uma correção nunca troca o tabuleiro de hoje nem o de um dia já jogado |
| CR-03 | **O aparelho recebe `{ n, regioes }`**: `regioes` é um texto de n² letras (`A` a `J`), linha a linha. As letras são renomeadas na ordem em que aparecem na leitura. **A solução não vai ao aparelho** | Arquiteto | Com solução única, qualquer posição que cumpre as regras é a solução: as regras conferem as restrições sem conhecer a solução. Menos de 150 bytes |
| CR-04 | **Gerador v1** (seção 5): posição das coroas sorteada, regiões crescidas a partir delas, ajuste até a solução ser única, e dois filtros de qualidade (no máximo 1 região de 1 casa; resolvível por dedução, sem chute) | Arquiteto | Medido num protótipo em 365 sementes (seção 5.4) |
| CR-05 | **Duas provas de unicidade:** um resolvedor por busca, que conta as soluções até 2, e um resolvedor por dedução, com regras corretas, que precisa terminar o tabuleiro. Os dois rodam no gerador e nos testes | Arquiteto | Uma prova confere a outra. A dedução também garante "sem chute" |
| CR-06 | **Jogada única** `{ coroas, ms }`: `coroas[r]` é a coluna da coroa na linha `r`, e `ms` é o tempo em milissegundos medido no aparelho. As marcações intermediárias (X, coroas que mudam) ficam só no aparelho. `maxJogadas` = 1 | Base §12 | O registro tem menos de 100 bytes |
| CR-07 | **Plausibilidade nas regras:** tempo mínimo de **n − 4 segundos** (3 s no 7×7, 4 s no 8×8, 5 s no 9×9, 6 s no 10×10) e máximo de 24 h (86.400.000 ms). O aparelho manda `max(ms, mínimo)` para a tela nunca travar num caso impossível; o servidor recusa qualquer valor fora da faixa | Dev (plausibilidade) + arquiteto (valores) | Pôr n coroas pede pelo menos 2n toques. Abaixo do mínimo, só com o tabuleiro resolvido antes. O valor fica baixo para não recusar ninguém de verdade |
| CR-08 | **Comunidade em faixas de segundos** (`melhorMenor: true`), com os limites `[15, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600, 900, 1200, 1800, 2700, 3600]`: 17 faixas, e a última é "mais de 1 h". `fim = { codigo: codigoDaFaixa(LIMITES_S, s), valor: s }`, com `s = floor(ms / 1000)` | Dev (percentil) + arquiteto (faixas) | Faixas estreitas onde fica a maioria e largas no fim. O percentil interpola dentro da faixa. Cada dia tem um só tamanho, então a comparação é sempre entre tabuleiros iguais |
| CR-09 | **Relógio do tempo de jogo:** começa no botão "Começar", que descobre o tabuleiro; **pausa** quando a página fica oculta e no botão "Pausar", que cobre o tabuleiro. Ao voltar à página, fica pausado até a pessoa tocar em "Continuar". Fica salvo no aparelho a cada segundo e ao sair da página; quem recarrega volta pausado | Dev (**CR-Q1**, decidido) + arquiteto | Ninguém estuda o tabuleiro antes de o relógio andar, e quem é interrompido não é punido |
| CR-10 | **Toque:** vazio → X → coroa → vazio. Arrastar a partir de uma casa vazia marca X nas casas do caminho (não mexe em coroa). Botões "Desfazer" e "Limpar" (com confirmação) | Dev ("X auxiliar desejável") + arquiteto | O padrão do gênero |
| CR-11 | **Conflitos destacados** na hora: casas com coroas na mesma linha, coluna ou região, ou encostadas (inclusive na diagonal), ganham hachura e borda vermelhas, e o status diz o primeiro conflito e quantos mais há | Dev (**CR-Q2**, decidido) + arquiteto | Ajuda quem joga pelo toque, como no LinkedIn Queens. Não dá a solução |
| CR-12 | **Fim automático:** ao pôr a n-ésima coroa sem conflito, o jogo chama `jogar({ coroas, ms })` | Arquiteto | Não há botão de conferir para errar |
| CR-13 | **Sem "Desistir" e sem "Ver solução" na v1.** Quem não resolve não tem resultado: não entra na comunidade, e a sequência não conta o dia | Dev (**CR-Q3**, decidido) + arquiteto | Na comunidade em faixas, o código vem do tempo; uma desistência precisaria de um tempo inventado. Mostrar a solução também pediria mandá-la ao aparelho |
| CR-14 | **Regiões sem depender de cor:** borda grossa entre regiões, sempre; letra da região em cada casa no botão "Mostrar letras" (preferência salva no aparelho); paleta de 10 cores com versão clara e escura; nome acessível de cada casa com a região | Base §12 + arquiteto | Daltonismo e leitor de tela |
| CR-15 | **Casa com pelo menos 32 px** no 10×10 a 360 px (cerca de 48 px no 7×7), com navegação completa por teclado. É uma exceção à regra de 44 px da base, só no tabuleiro: fica acima dos 24 px do critério 2.5.8 da WCAG 2.2 (AA) | Arquiteto | 10 casas de 44 px não cabem em 360 px |
| CR-16 | **Compartilhar:** "👑 9×9 em 2:14". Sem tabuleiro | Arquiteto | Sem spoiler |
| CR-17 | **Script do jogo** `scripts/jogos/coroas/fila.mjs` (pelo despachante `npm run jogos:fila -- coroas`): `--medir` gera 365 dias com a semente de ensaio e mostra só tempos e contagens; `--verificar` gera os próximos 30 dias com a **semente real** e mostra só "30 tabuleiros ok" e o maior tempo, nunca um tabuleiro | Arquiteto | O dev confere que a chave real gera os tabuleiros sem ver nenhum |

## 3. Impacto

| Área | O que muda |
|---|---|
| Dados | Redis da base: `{prefixo}:cr:r:{dia}:{sid}` e `{prefixo}:cr:c:{dia}`, com até 17 campos (`0` a `16`). No aparelho: `hdl-jogos:cr:partida`, `:historico`, `:como-jogar` e os do jogo, `hdl-jogos:cr:tabuleiro` (dia, marcas, tempo) e `hdl-jogos:cr:letras` |
| Contratos | Nenhum contrato comum muda. `conteudo` e `jogadas` vão em `docs/jogos/coroas/api.yaml` |
| Segurança | Semente real só com `JOGOS_CHAVE_FILAS` (D-07), rótulo `hdl-jogos:semente:coroas:<real\|ensaio>:v1`. Nada de tabuleiro em log. Tempo medido no aparelho: trapaça aceita (base §12) |
| Servidor | Geração de até ~0,3 s no 10×10, uma vez por instância e por dia (cache do motor); a CDN guarda o `GET desafio` até a virada |
| Outros produtos | Nenhum. A meta continua: até 4 comandos por partida |

## 4. Regras puras — `src/jogos/coroas/regras.js`

Exporta `REGRAS` (`versao: 1`), `TAMANHO_POR_DIA` (CR-01), `TEMPO_MINIMO_MS`, `TEMPO_MAXIMO_MS`, `LIMITES_S` e as funções puras `conflitos(conteudo, marcas)` (usada pela tela) e `solucaoValida(conteudo, coroas)`. Importa `codigoDaFaixa` de `../diario/comunidade.js`. Usa só ES2020.

- **`estadoInicial()`**: `{}`.
- **`lerJogada(bruta, conteudo)`**: objeto com `coroas` (lista de `conteudo.n` inteiros de 0 a n − 1) e `ms` (inteiro de 0 a `TEMPO_MAXIMO_MS`). Devolve `{ coroas, ms }`; qualquer outra coisa devolve `null`.
- **`aplicar(estado, { coroas, ms }, conteudo)`**:

| Caso | Resultado |
|---|---|
| Colunas repetidas, coroas encostadas (linhas seguidas com colunas a 1 de distância) ou duas coroas na mesma região | `{ ok: false, codigo: 'invalida' }` |
| `ms` menor que `TEMPO_MINIMO_MS[n]` | `{ ok: false, codigo: 'tempo' }` |
| Válida | `fim = { codigo: codigoDaFaixa(LIMITES_S, s), valor: s }`, com `s = Math.floor(ms / 1000)`; `ultimaAcao: 'resolveu'` |

- **`conteudo` válido:** `n` de 7 a 10 e `regioes` com n² letras de `A` até a n-ésima, todas presentes. Outro conteúdo faz `lerJogada` devolver `null`.
- **O servidor recusa** (400 `resultado_invalido`): jogada ilegível, posição inválida, tempo fora da faixa e mais de 1 jogada.

## 5. Gerador — `api/_lib/jogos/coroas/`

### 5.1 Arquivos

| Arquivo | O quê |
|---|---|
| `gerador.js` | `gerarV1(semente, { dia })` devolve `{ versao: 1, n, regioes, solucao }`. Usa `criarAleatorio` da base. Lança erro (o motor responde `indisponivel`) se esgotar as tentativas |
| `resolvedor.js` | `contarSolucoes(n, regioes, limite = 2)`: busca linha a linha com máscaras de bits (colunas, regiões e coluna da linha anterior), em ordem fixa, cortando o ramo em que uma região sem coroa já não tem casa nas linhas que restam. `regioes` é a lista de n² números (0 a n − 1). Devolve `{ total, solucoes }` |
| `deducao.js` | `deduzir(n, regioes, { kMax: 3 })`: as regras da seção 5.3. Devolve `{ resolvido, coroas, passos }` |
| `conferir.js` | (construção) `conferirTabuleiro({ n, regioes, solucao })`: solução única pelos dois resolvedores, regiões ligadas e no máximo 1 região de 1 casa. Devolve só descrições curtas dos problemas. Usado pelos testes e pelo script |
| `jogo.js` | Definição: `conteudo: { tipo: 'gerado', versoes: [{ desde: null, gerar: gerarV1 }] }`, `paraOAparelho: (d) => ({ n: d.n, regioes: d.regioes })` e `comunidade: { tipo: 'faixas', limites: LIMITES_S, melhorMenor: true }`. Não executa nada no topo do módulo |

O resolvedor e a dedução são puros e não dependem de `node:crypto`. Ficam no servidor porque só o gerador e os testes os usam; o aparelho só confere as restrições (CR-03).

### 5.2 Algoritmo v1

1. `n = TAMANHO_POR_DIA[dia da semana de dia]`; `a = criarAleatorio(semente)`.
2. Até 300 tentativas:
   1. **Coroas plantadas:** busca com volta atrás, linha a linha, com a ordem das colunas sorteada por `a.embaralhar`. Toda coluna é usada uma vez, e linhas seguidas não têm colunas a 1 de distância.
   2. **Regiões:** cada coroa plantada é a semente de uma região. Enquanto houver casa sem região, a "fronteira" é a lista, em ordem de leitura, das casas sem região vizinhas (por lado) de alguma região. Sorteia uma casa da fronteira (`a.inteiro`) e uma das regiões vizinhas dela (em ordem fixa: cima, baixo, esquerda, direita, sem repetir).
   3. **Ajuste até a solução ser única** (até 300 ajustes): `contarSolucoes(…, 2)`. Se houver uma solução diferente da plantada, pega as casas com coroa nela que não são plantadas, embaralha-as e move a primeira que tenha uma região vizinha diferente da sua, sorteada. **(construção)** A casa leva junto os pedaços da região de origem que ficariam separados da coroa plantada (busca em largura sem a casa), então as duas regiões continuam ligadas e nenhuma casa plantada se mexe. A plantada continua válida, e a outra solução quebra. Se nenhuma casa puder mudar, a tentativa recomeça.

      *Por que mudou:* na versão do protótipo, só se movia a casa que não desligava a região. Em 52 domingos de ensaio, 1.062 de 1.194 tentativas morriam sem nenhuma casa móvel, e o 10×10 chegava a 700 ms. Levar os pedaços soltos junto elimina quase todas essas mortes (máximo de 31 ms no 10×10).
   4. **Filtros:** no máximo 1 região de 1 casa; `deduzir(…, { kMax: 3 }).resolvido` verdadeiro. Se falhar, nova tentativa.
   5. **Renomear** as regiões para `A`, `B`, … na ordem em que aparecem na leitura e montar o texto `regioes`.
3. Determinismo: nada de `Math.random`, relógio, `sort` com comparador aleatório ou dependência da ordem de chaves de objeto. Só inteiros.

### 5.3 Dedução (regras corretas, aplicadas em ordem até nada mudar)

- **D1 — única casa:** linha, coluna ou região sem coroa com uma só casa candidata recebe a coroa. Pôr uma coroa elimina a linha, a coluna, a região e as 8 vizinhas. Grupo sem candidata é contradição.
- **D2 — ataque:** uma candidata cuja coroa eliminaria todas as candidatas de outro grupo sai.
- **D3 — confinamento k** (k de 1 a 3): se as candidatas de k regiões ficam todas em k linhas (ou colunas), as outras casas dessas linhas saem. O contrário também vale: se as candidatas de k linhas (ou colunas) ficam todas em k regiões, as outras casas dessas regiões saem.

Se a dedução põe as n coroas, a solução é única. O resolvedor por busca confirma (CR-05).

### 5.4 Tempo de geração

**Protótipo do arquiteto** (2026-12-05, só a unicidade, sem os filtros da etapa 2.4; 365 sementes por tamanho):

| Tamanho | Mediana | p95 | p99 | Máximo |
|---|---|---|---|---|
| 7×7 | 0,2 ms | 1,1 ms | 2,2 ms | 3,6 ms |
| 8×8 | 0,7 ms | 3,0 ms | 5,0 ms | 8,5 ms |
| 9×9 | 2,5 ms | 13,6 ms | 26 ms | 52 ms |
| 10×10 | 20 ms | 100 ms | 181 ms | 315 ms |

**Gerador v1 construído** (construção; 365 dias seguidos a partir de 2026-12-05 com a semente de ensaio, Node 24, `npm run jogos:fila -- coroas --medir`, já com os filtros da etapa 2.4):

| Tamanho | Dias | Mediana | p95 | p99 | Máximo |
|---|---|---|---|---|---|
| 7×7 | 104 | 0,5 ms | 1,0 ms | 1,6 ms | 3,0 ms |
| 8×8 | 104 | 0,8 ms | 2,2 ms | 2,8 ms | 2,8 ms |
| 9×9 | 105 | 1,7 ms | 6,4 ms | 8,5 ms | 9,4 ms |
| 10×10 | 52 | 5,4 ms | 14,9 ms | 23,7 ms | 23,7 ms |

- Meta do PR, conferida no teste: p99 de até 500 ms e máximo de até 1,5 s em todos os tamanhos. Há folga de uma ordem de grandeza.
- Três tentativas do resolvedor foram medidas. A busca em ordem fixa com o corte de região (a que ficou) venceu a busca que escolhe a linha mais restrita a cada passo, que gasta mais por nó e perde no total.
- Regiões de 1 casa, nos 365 dias: com 1 região de 1 casa, 70 de 104 dias no 7×7, 78 de 104 no 8×8, 84 de 105 no 9×9 e 44 de 52 no 10×10; os demais têm 0 (nunca mais de 1, pelo filtro).
- Em amostra maior (1.500 sementes): 10×10 com p99 de cerca de 25 ms e máximo visto de cerca de 130 ms. Tamanho da maior região: mediana de 27% a 31% do tabuleiro, até 64% em casos raros. A v2 pode equilibrar melhor os tamanhos (ver seção 10).
- A geração roda uma vez por instância e por dia (cache do motor, `slug:modo:dia`), e a CDN guarda o `GET desafio` até a virada; o `POST resultado` numa instância fria gera de novo (R12 da base).

## 6. Ensaio

Sem fila nem exemplo. O ensaio usa a semente de ensaio da base (`CHAVE_ENSAIO`, pública), e a resposta traz `ensaio.conteudo: 'gerado'` e `filaReal: 'nao_se_aplica'`. O tamanho segue o dia da semana de hoje.

## 7. Telas — `src/jogos/coroas/Jogo.tsx` sobre a `CascaDiaria`

CSS em `coroas.css`, com o prefixo `cr-` e as cores `--cr-regiao-a` a `--cr-regiao-j` nos temas claro e escuro. Estado do tabuleiro em `tabuleiro.js` (puro): marcas como texto de n² caracteres (`.`, `x` e `c`), ciclo do toque, arrasto, desfazer e `conflitos`. Relógio em `relogio.js` (puro, com o tempo injetado nos testes).

**Estados do tabuleiro:**

| Estado | O que aparece |
|---|---|
| Antes de começar | Tabuleiro coberto, "Tabuleiro 9×9 de sexta-feira" e o botão "Começar" |
| Jogando | Grade, relógio "2:14" (sem anúncio a cada segundo), "Coroas: 5 de 9", botões "Desfazer", "Limpar", "Mostrar letras" e "Pausar" |
| Pausado (botão ou aba oculta) | Tabuleiro coberto, "Pausado" com o tempo parado e o botão "Continuar". Voltar à página não retoma sozinho |
| Conflito | Hachura e borda nas casas, e o status (`aria-live="polite"`) "Mais de uma coroa na linha 3." (ou na coluna, na região C, ou "Coroas encostadas nas linhas 3 e 4"), com "Mais N conflitos." se houver outros (construção: o texto vale para 2 ou mais coroas) |
| Recarregou a página | Volta com as marcas e o tempo salvos, pausado |

**Grade:**

- `role="grid"`, um só ponto de tabulação, foco que anda com as setas (Home e End vão ao começo e ao fim da linha).
- Espaço ou Enter roda o ciclo (também o clique de leitor de tela); `x` marca X; `c` põe coroa; Delete ou Backspace limpa; Ctrl+Z ou Cmd+Z desfaz.
- Nome de cada casa: "Linha 3, coluna 5, região C, amarela: coroa", com ", em conflito" no fim quando for o caso. As cores se chamam salmão, laranja, amarela, verde, turquesa, azul, anil, roxa, rosa e bege.
- A coroa é um ícone (`Crown` do lucide) com o texto acessível; o X é um ícone com texto.

**Fim:**

- "Resolvido em 2:14!" e "Tabuleiro 9×9 de sexta-feira" (construção: o tempo mostrado vem do `ms` da jogada, que nunca fica abaixo do mínimo da seção 4).
- O tabuleiro resolvido, só para ver.
- O percentil vem da casca ("Seu resultado foi melhor que o de N% das pessoas.").

**Textos:**

- Resumo no hub: "Ponha uma coroa por linha, coluna e cor, sem encostar."
- "Como jogar":
  1. "Ponha uma coroa em cada linha, em cada coluna e em cada região de cor."
  2. "Duas coroas não podem se encostar, nem na diagonal."
  3. "Toque uma vez para marcar X (casa sem coroa) e outra vez para pôr a coroa. Arraste para marcar vários X."
  4. "O tabuleiro cresce na semana: 7×7 na segunda, 10×10 no domingo. Seu tempo é comparado com o de quem jogou hoje."
- `textoDaAcao('resolveu')`: "Resolvido em 2:14!".
- `ehVitoria`: sempre verdadeiro (só existe fim com o tabuleiro resolvido).
- `rotuloDaFatia`: "até 15 s", "de 15 a 30 s", …, "de 1 a 1,5 min", …, "mais de 1 h".
- `creditos`: "Tabuleiro gerado por algoritmo para o dia, com uma única solução."

**Compartilhar** (`compartilhar.js`): uma linha, "👑 9×9 em 2:14".

**360 px:** grade quadrada com a largura útil (casas de 33,7 px no 10×10 a 48 px no 7×7, CR-15). A 360 px o conteúdo da página tem uns 317 px, e o 10×10 daria 31,7 px por casa; por isso, até 480 px de largura, a grade invade 10 px de cada margem e chega a 33,7 px por casa (construção); botões de pelo menos 44 px abaixo da grade; nada rola na horizontal. Sem animação com `prefers-reduced-motion`.

## 8. Tarefas

| Id | Agente | O quê | Pronto quando | Depende |
|---|---|---|---|---|
| T1 | `hdl:implementador` | `regras.js`, `tabuleiro.js` e `relogio.js`, com os testes | Seção 9.1 | — |
| T2 | `hdl:implementador` (servidor) | `resolvedor.js` e `deducao.js` com os testes de correção (seção 9.2) | Os dois concordam em 2.000 tabuleiros sorteados | — **Paralela** a T1 |
| T3 | `hdl:implementador` (servidor) | `gerador.js`, `jogo.js` e `api/_testes/coroas.test.mjs` (determinismo, tempo, valores congelados) | Seção 9.3 | T1 e T2 |
| T4 | `hdl:implementador` (cliente) | `Jogo.tsx`, `textos.js`, `compartilhar.js` com teste e `coroas.css` | Seção 7 em 360, 390 e 1280 px, com teclado e leitor de tela | T1. **Paralela** a T3 (usa um tabuleiro fixo de teste) |
| T5 | `hdl:implementador` (scripts) | `scripts/jogos/coroas/fila.mjs` (`--medir` e `--verificar`) e o teste | A saída não traz tabuleiro, só contagens e tempos | T3 |
| T6 | `hdl:implementador` | `meta.js` (resumo e `pronto: true`) junto com `REGRAS` e a definição | Teste de consistência verde | T3 e T4 |
| T7 | `hdl:redator` | README, `api.yaml`, `telas.md` e `adr-008-coroas.md` (algoritmo, versões e como criar a v2) | Sem tabuleiro real | T3. **Paralela** a T5 |
| T8 | `hdl:testador`, depois `hdl:revisor` e `hdl:seguranca` | Seção 13 da base, passos 6 e 7, e a revisão (determinismo, semente, plausibilidade, nada de tabuleiro em log) | Tudo verde | T1 a T7 |

## 9. Testes

1. **Regras e tela pura:**
   - solução válida aceita; recusa coluna repetida, coroas encostadas na diagonal, duas na mesma região, lista curta ou longa, coluna fora da grade, `ms` decimal, negativo, abaixo do mínimo ou acima de 24 h;
   - `fim.codigo` igual a `codigoDaFaixa(LIMITES_S, s)` nas bordas (15 s, 16 s, 3600 s, 3601 s);
   - `conflitos` acusa cada tipo (linha, coluna, região e encostadas, inclusive na diagonal);
   - ciclo do toque, arrasto que não mexe em coroa, desfazer;
   - o relógio para na página oculta e volta salvo;
   - o compartilhar não traz tabuleiro.
2. **Resolvedores:** em 2.000 tabuleiros sorteados de 5×5 a 8×8 (regiões aleatórias, válidos ou não), `contarSolucoes` bate com a força bruta sobre as permutações. Sempre que `deduzir` termina, a solução dele é a única de `contarSolucoes`; a dedução nunca elimina a casa da solução.
3. **Gerador** (semente de ensaio e sementes fixas de 32 bytes):
   - a mesma semente dá o mesmo tabuleiro em duas chamadas e em processos diferentes;
   - **valores congelados:** o SHA-256 do `regioes` de 8 sementes fixas (2 por tamanho) fica gravado no teste e não pode mudar enquanto a v1 valer;
   - dias diferentes dão tabuleiros diferentes, e real e ensaio também;
   - em 365 dias seguidos de ensaio: todo tabuleiro tem solução única pelos dois resolvedores, regiões ligadas, no máximo 1 região de 1 casa, n regiões, e o tamanho do dia da semana;
   - tempo: p99 de até 500 ms e máximo de 1,5 s;
   - versões: com uma v2 de teste com `desde` amanhã, o tabuleiro de hoje não muda;
   - `paraOAparelho` não traz `solucao`.
4. **Servidor:** definição válida; partida pelo handler em ensaio (legal dá 200; tempo abaixo do mínimo dá 400 com 0 comandos); sem chave em produção, `indisponivel`.
5. **Manual:** 10×10 em 360 px; arrasto no Android e no iOS; teclado; NVDA; tema escuro; "Mostrar letras".

## 10. Riscos e dúvidas

| Risco | Como reduzir |
|---|---|
| Geração lenta na instância fria (R12) | Meta e teste da seção 5.4; cache do dia; CDN; `--medir` |
| Tabuleiro bom no papel, chato de jogar (região de 1 casa, dedução trivial) | Filtros da etapa 2.4; a v2 pode subir a exigência, com `desde` no futuro |
| Tempo medido no aparelho engana o relógio | Trapaça aceita (base §12); plausibilidade só corta o impossível |
| Mudança no `criarAleatorio` da base mudaria os tabuleiros | Os valores congelados do teste quebram e acusam. O `aleatorio.js` é contrato da base (D-07) |
| Cores parecidas em tela ruim | Bordas grossas, letras e nome acessível (CR-14) |

**Dúvidas de produto, respondidas pelo dev em 2026-12-05:**

- **CR-Q1 (decidido: sim):** o relógio **pausa** com a aba oculta, e há o botão "Pausar", que cobre o tabuleiro. Ver CR-09.
- **CR-Q2 (decidido: sim):** **conflitos destacados na hora** (mesma linha, coluna, região ou encostadas). Ver CR-11.
- **CR-Q3 (decidido: sim, sem):** **sem "Desistir" e sem "Ver solução"** na v1. Quem não resolve fica sem resultado no dia. Ver CR-13.

**Observações da construção para a v2** (nada disso bloqueia o PR): a maior região ocupa em mediana de 27% a 31% do tabuleiro (até 64% em casos raros), e 70% a 85% dos dias têm uma região de 1 casa. Uma v2, com `desde` no futuro, pode limitar o tamanho da maior região ou exigir 0 regiões de 1 casa; o gerador já é rápido o bastante para isso.

**Decisões técnicas tomadas aqui** (registradas; o dev pode pedir mudança): tabela de tamanhos (CR-01); tempos mínimos (CR-07); faixas (CR-08); "Começar" antes do relógio (CR-09); casa de 32 px no 10×10, com a grade invadindo 10 px de cada margem em telas de até 480 px (CR-15).

## 11. Cabe no checklist da base (seção 13) sem tocar em arquivo comum

**Sim.** O PR cria e edita só arquivos de:

- `src/jogos/coroas/`;
- `api/_lib/jogos/coroas/`;
- `scripts/jogos/coroas/`;
- `docs/jogos/coroas/`;
- `docs/jogos/adr-008-coroas.md`;
- `api/_testes/coroas*.test.mjs`.

A construção cumpriu isso: nenhum arquivo comum mudou (nem `meta.js` do hub, que é da vaga do jogo).

O conteúdo `gerado`, as versões com `desde`, a semente de ensaio e o cache do dia já existem na base. Não usa dependência nova.

**Ajuste de base recomendado, sem bloquear:** o `GraficoComunidade` desenha uma linha por faixa. Com 17 faixas, quase todas vazias nos primeiros dias, a lista fica longa em 360 px. Ver a seção 12 da [Tarja Preta](../tarja-preta/PLANO.md#12-cabe-no-checklist-da-base-seção-13-sem-tocar-em-arquivo-comum), que tem o mesmo caso.

## 12. Versão

Sem bump (D-33). Entra na 1.17.0 (minor) do PR de release.
