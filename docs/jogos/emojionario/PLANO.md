# Plano — Emojionário

Planejamento de 2026-12-05 · branch `feature/jogo-emojionario`, a partir da base dos jogos diários (D-29) · produto `site-hdl` · **sem bump de versão** (D-33) · base: [../diario/PLANO.md](../diario/PLANO.md) e [ADR-003](../adr-003-motor-desafio-diario.md) · ADR reservada: `adr-005-emojionario.md` (o PR escreve a partir da seção 2).

Decisões deste jogo: **EM-01**, **EM-02** e assim por diante. **Sigilo (D-28):** este documento não traz emojis, respostas nem opções reais, nem exemplo que possa coincidir com eles.

## 1. Entendimento

Uma sequência de emojis conta um filme, uma novela brasileira, uma série, um ditado ou uma expressão. A pessoa escolhe entre 4 opções. Cada erro descarta a opção escolhida e libera uma pista, nesta ordem: (1) a categoria e (2) emojis extras. No 3º erro sobra uma opção só, e a partida acaba em derrota: não se ganha por eliminação, como no PA. No fim aparecem a resposta, os emojis e a explicação. A fila tem 30 dias, mais reservas.

## 2. Decisões

| # | Decisão | Origem | Por quê |
|---|---|---|---|
| EM-01 | O aparelho recebe `{ emojis, extra, categoria, opcoes: string[4], certa: 0..3, porque }`. A resposta vai como **índice `certa`** em `opcoes` (ordem do gerador), sem ofuscação | Arquiteto | A partida roda no aparelho (D-11). Ofuscar não protege nada, e quem abre as ferramentas do navegador vê a resposta de qualquer jeito (R5, aceito). O índice é a forma mínima |
| EM-02 | A jogada é `{ opcao: i }`, com `i` sendo o índice na ordem do gerador, nunca a posição na tela | Arquiteto | O registro fica igual em qualquer aparelho |
| EM-03 | Acerto encerra com o código `String(palpites)`. Erro descarta a opção: o 1º libera a categoria, o 2º os emojis extras, e o 3º encerra com `x`. Opção já descartada é recusada (`descartada`). `maxJogadas` = 3. Códigos: `['1', '2', '3', 'x']` | Dev + base §12 | — |
| EM-04 | **Ordem:** o gerador sorteia as opções com `ordenarComChave(chave, 'emojionario', 'opcoes:<dia>', opcoes)`. O aparelho embaralha de novo com `embaralhar(indices, lerSementeDoJogo('em'), numero)`, como o PA-D6 | Arquiteto | A ordem do gerador esconde a posição da resposta no CSV. A ordem por aparelho impede que "é a terceira" circule entre amigos |
| EM-05 | **Emojis compatíveis:** até o Emoji 12.1, sem bandeiras. A sequência com ZWJ gera só aviso. A conferência fica **no gancho**, e o `validarFila` confere só a forma | Base §12 (limitar a versão) + arquiteto | Android 10 e Windows 10 (1903 em diante) mostram o Emoji 12; o Windows nunca mostra bandeiras. As tabelas de Unicode ficam fora do servidor |
| EM-06 | O `porque` aparece **só no fim**, como "Por que esses emojis". Até 300 caracteres, revisado como texto público | Dev ("pode aparecer só no fim") | É a revelação prevista no esboço |
| EM-07 | Espaço simples entre emojis é mantido como separador de palavras; os demais espaços são aparados | Arquiteto | Respeita a intenção da curadoria |
| EM-08 | A entrada do gancho é um CSV com uma linha por dia. Reserva é a linha com `dia` vazio: é conferida e não entra na fila | Arquiteto | Usa o `lerCsv` que já existe e o padrão da base |
| EM-09 | A conferência contra o exemplo público usa o texto de cada opção (normalizado) e a sequência de emojis, na fila e nas reservas | Arquiteto | O exemplo não pode antecipar nenhuma resposta nem opção real |
| EM-10 | O compartilhar usa ❌ e ✅ (forma diferente, além da cor), mais uma linha de texto | Arquiteto | Acessível e sem spoiler |

## 3. Impacto

| Área | O que muda |
|---|---|
| Dados | Redis da base: `{prefixo}:em:r:{dia}:{sid}` e `{prefixo}:em:c:{dia}`, com os campos `1`, `2`, `3` e `x`. No aparelho: `hdl-jogos:em:partida`, `:historico`, `:como-jogar` e `:semente` (EM-04) |
| Contratos | Nenhum contrato comum muda. `conteudo` e `jogadas` vão em `docs/jogos/emojionario/api.yaml` |
| Segurança | Fila cifrada com o AAD `emojionario:fila:v1`. A resposta de hoje vai ao aparelho (R5). Log e terminal nunca mostram conteúdo |
| Outros produtos | Nenhum. A meta continua: até 4 comandos por partida |

## 4. Regras puras — `src/jogos/emojionario/regras.js`

Exporta `REGRAS` (`versao: 1`), `CATEGORIAS = ['filme', 'novela', 'serie', 'ditado', 'expressao']` e `ROTULO_CATEGORIA`: Filme, Novela, Série, Ditado popular e Expressão popular (EM-Q2). Usa só ES2020 e não importa nada de `api/`.

- **`estadoInicial()`**: `{ descartadas: [] }`. As pistas visíveis saem de `descartadas.length`: com pelo menos 1, a categoria; com pelo menos 2, os emojis extras.
- **`lerJogada(bruta)`**: objeto com `opcao` inteiro de 0 a 3. Devolve `{ opcao }`; qualquer outra coisa devolve `null`.
- **`aplicar(estado, { opcao }, conteudo)`**:

| Caso | Resultado |
|---|---|
| `opcao` está em `descartadas` | `{ ok: false, codigo: 'descartada' }` |
| `opcao === conteudo.certa` | `fim = { codigo: String(n), valor: n }`, com `n = descartadas.length + 1`; `ultimaAcao: 'acertou'` |
| Errou, e agora são 1 ou 2 descartadas | `ultimaAcao: 'pista:categoria'` ou `'pista:emojis'` |
| Errou, e agora são 3 descartadas | `fim = { codigo: 'x' }`, `ultimaAcao: 'perdeu'` |

- **`maxJogadas`**: 3.
- **O servidor recusa** (400 `resultado_invalido`):
  - `opcao` fora de 0 a 3 ou não inteira;
  - opção repetida;
  - jogada depois do fim;
  - mais de 3 jogadas;
  - registro sem fim.

## 5. Servidor — `api/_lib/jogos/emojionario/`

- **Dia na fila cifrada:** `{ dia, categoria, emojis, extra, opcoes: string[4], certa, porque }`.
- **`validar-fila.js`** exporta `validarFila(fila, { modo })` e `normalizar(texto)`, que tira acentos, maiúsculas e pontuação e junta os espaços. Ele confere só a forma:
  - `categoria` está em `CATEGORIAS`;
  - `emojis` tem de 1 a 128 unidades UTF-16 e `extra` de 1 a 64 (as sequências com ZWJ são longas), sem letra (`/\p{L}/u`) e sem espaço duplo;
  - `opcoes` são 4 textos de 1 a 60 caracteres, distintos depois de normalizar;
  - `certa` é inteiro de 0 a 3;
  - `porque` tem de 1 a 300 caracteres;
  - no modo `final`, pelo menos 30 dias.

  Não usa regex com a flag `v` nem `Intl.Segmenter`, porque o leitor do teste-guarda e o `tsc` usam ES2020.
- **`paraOAparelho(d)`**: `{ emojis, extra, categoria, opcoes: [...d.opcoes], certa, porque }`, como lista de campos permitidos, sem `dia`. Fica com menos de 1 KB.
- **`comunidade`**: `{ tipo: 'categorias', codigos: ['1', '2', '3', 'x'] }`.
- **`jogo.js`**: igual ao da Panelinhas (imports estáticos de `fila.gerada.js`, que nasce `null`, e de `fila.exemplo.js`; nada executa no topo).

## 6. Gancho da fila — `scripts/jogos/emojionario/fila.mjs`

| Coluna | Regra (erro, salvo quando diz aviso) |
|---|---|
| `id` | Inteiro ≥ 1, único |
| `dia` | Vazio (reserva) ou inteiro de 1 a 400, único |
| `categoria` | `filme`, `novela`, `serie`, `ditado` ou `expressao` |
| `emojis` | De 2 a 10 emojis (aviso acima de 8), separados no máximo por espaço simples |
| `emojis_extra` | De 1 a 6 emojis, com as mesmas regras. Repetir um emoji de `emojis` gera aviso |
| `resposta` | Igual (depois de aparar) a **exatamente uma** das 4 opções |
| `opcao_1` … `opcao_4` | De 1 a 60 caracteres (aviso acima de 41), distintas depois de normalizar |
| `porque` | De 1 a 300 caracteres (aviso acima de 200) |
| `revisado` | `sim` ou `nao`; o modo final exige `sim` |
| `nota` | Opcional, ignorada |

**Regra dos emojis (EM-05), só no gancho (Node 20 ou mais novo):**

1. Separar em grafemas com `Intl.Segmenter('pt', { granularity: 'grapheme' })`.
2. Acrescentar U+FE0F ao caractere com apresentação de texto quando ele vier sem o seletor.
3. Cada grafema que não é espaço precisa casar com `new RegExp('^\\p{RGI_Emoji}$', 'v')`, montada em tempo de execução.
4. Recusar:
   - bandeira, ou seja, indicador regional (U+1F1E6 a U+1F1FF) ou sequência de *tags* (U+E0020 a U+E007F);
   - ponto de código da lista fixa `EMOJI_NOVOS_DEMAIS`, com tudo do Emoji 13.0 em diante, tirada do `emoji-data.txt` do Unicode. Em resumo:
     - todo o bloco U+1FA70 a U+1FAFF, menos os do Emoji 12 (U+1FA70–1FA73, 1FA78–1FA7A, 1FA80–1FA82 e 1FA90–1FA95);
     - mais U+1F6D6–1F6D7, 1F6DC–1F6DF, 1F6FB–1F6FC, 1F7F0, 1F90C, 1F972, 1F977–1F979, 1F9A3–1F9A4, 1F9AB–1F9AD, 1F9CB–1F9CC e 26A7.
5. Sequência com ZWJ (U+200D) gera aviso: "conferir em Android antigo e no Windows 10".

As mensagens citam a posição, nunca o símbolo. Por exemplo: `linha 4, coluna emojis: o 3º símbolo é de uma versão de emoji nova demais`.

- **Entre linhas** (fila e reservas):
  - resposta repetida é erro;
  - sequência de emojis repetida é erro;
  - a mesma categoria em 3 dias seguidos gera aviso.
- **Modo final:** dias de 1 a N sem lacuna, com N ≥ 30. Reservas como na Panelinhas.
- **`montarDia(linha, { chave })`:** ordena as opções (EM-04), calcula `certa = opcoes.indexOf(resposta)` e grava `emojis` e `extra` já normalizados.
- **`itensDoDia(d)`:** `texto:<normalizado>` de cada opção (a resposta é uma delas) e `emojis:<sequência sem FE0F e sem espaço>`.
- **`relatorioDia(d)`:** categoria, emojis, extras, opções com a certa marcada e o `porque`. Isso só vai para o relatório.
- **`conferirPublicada`:** não tem.

Repetição com o exemplo: troque o item no exemplo antes do primeiro commit dele; depois disso, troque o dia real por uma reserva.

## 7. Fila de exemplo — `api/_lib/jogos/emojionario/fila.exemplo.js`

- **5 dias inventados**, um por categoria, já no formato da fila.
- Cada dia tem `certa` em posição diferente, extras e um `porque`, e as respostas são títulos e frases claramente fictícios.
- Para testar a tela, o exemplo precisa ter:
  - uma opção com 41 caracteres;
  - um dia com 10 emojis;
  - um com tom de pele;
  - um com *keycap*.

## 8. Telas — `src/jogos/emojionario/Jogo.tsx` sobre a `CascaDiaria`

`children` e `fim` devolvem componentes. O CSS fica em `emojionario.css`, com o prefixo `em-` e a fonte de emoji do sistema ("Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji").

**Tabuleiro:**

- **Os emojis**, grandes (de 40 a 48 px, quebrando a linha), sob um título "Emojis do dia" só para o leitor de tela. Nada de `aria-label` por cima: o leitor de tela lê o nome de cada emoji, que é o equivalente acessível do desafio.
- **Pistas:**
  - "Pista 1 · Categoria" mostra "Aparece depois do 1º erro" e, liberada, "É: <rótulo>".
  - "Pista 2 · Mais emojis" mostra "Aparece depois do 2º erro" e, liberada, os extras.
- **Opções:** 4 botões de largura total, na ordem do aparelho, com altura de pelo menos 48 px e quebra em 2 linhas. A opção descartada fica desabilitada e riscada, com ícone de X e o texto "descartada" para o leitor de tela.
- **Contador:** "Você tem N palpite(s)", com `N = 3 - descartadas`.
- **Avisos:**

| Caso | Aviso |
|---|---|
| `pista:categoria` | "Não é essa. Pista liberada: a categoria." |
| `pista:emojis` | "Não é essa. Pista liberada: mais emojis." |
| `acertou` | "Acertou!" |
| `perdeu` | "Não foi dessa vez." |

**Fim:**

- O título diz "Era: <resposta>".
- Depois vêm o resultado ("Acertou de primeira", "Acertou no Nº palpite" ou "Não acertou"), a categoria, os emojis com os extras e "Por que esses emojis" com o `porque`.

**Textos:**

- Resumo no hub: "Descubra o filme, a novela, a série ou o ditado escondido nos emojis."
- "Como jogar":
  1. "Os emojis contam um filme, uma novela, uma série, um ditado ou uma expressão."
  2. "Escolha entre 4 opções. Cada erro descarta a opção e libera uma pista: primeiro a categoria, depois mais emojis."
  3. "Se sobrar só uma opção, a partida acaba."
- `ehVitoria`: `codigo !== 'x'`.
- `rotuloDaFatia`: `1` "De primeira", `2` "No 2º palpite", `3` "No 3º palpite", `x` "Não acertou".
- `creditos`: "Os emojis aparecem com a fonte do seu aparelho; em aparelhos antigos, algum pode aparecer diferente."

**Compartilhar** (`compartilhar.js`): uma linha de texto ("Acertei de primeira", "Acertei no Nº palpite" ou "Não acertei") e uma linha com um ❌ por erro e ✅ no acerto. Não leva emojis do desafio nem opção.

**360 px e acessibilidade:** sem rolagem horizontal com 10 emojis ou com a opção de 41 caracteres. O foco vai para a primeira opção ainda ativa depois de um erro (só depois da primeira jogada). Os botões têm pelo menos 44 px.

## 9. Tarefas

| Id | Agente | O quê | Pronto quando | Depende |
|---|---|---|---|---|
| T1 | `hdl:implementador` | `regras.js` e `regras.test.mjs` | Seção 10.1 | — |
| T2 | `hdl:implementador` (servidor) | `validar-fila.js`, `jogo.js`, `fila.exemplo.js`, `fila.gerada.js` (`null`) e `api/_testes/emojionario.test.mjs` | Seção 10.3 | T1 |
| T3 | `hdl:implementador` (scripts) | `scripts/jogos/emojionario/fila.mjs` (a lista `EMOJI_NOVOS_DEMAIS` conferida com o `emoji-data.txt`) e `fila.test.mjs` | Seção 10.2 | `validar-fila.js` de T2 |
| T4 | `hdl:implementador` (cliente) | `Jogo.tsx`, `ordem.js` (ordem no aparelho, pura), `textos.js`, `compartilhar.js` com testes e `emojionario.css` | Seção 8 em 360 px, Android antigo e Windows 10 | T1 (em paralelo com T2 e T3) |
| T5 | Curadoria (2 revisores) | Converter `revisado.json` para o CSV; rodar `--rascunho` e depois o final. Item recusado pela regra dos emojis: trocar os emojis ou usar uma reserva | O terminal mostra só contagens; 30 dias | T3 |
| T6 | `hdl:implementador` | `meta.js` (resumo e `pronto: true`) junto com REGRAS e a definição | Teste de consistência verde | T2 e T4 |
| T7 | `hdl:redator` | README, `api.yaml`, `curadoria.md` (regra dos emojis e opções sem ambiguidade), `telas.md` e `adr-005-emojionario.md` | Sem conteúdo real | T4 |
| T8 | `hdl:testador`, depois `hdl:revisor` e `hdl:seguranca` | Seção 13 da base, passos 6 e 7, e a revisão | Tudo verde | T1 a T7 |

## 10. Testes

1. **Regras:**
   - **Todas** as partidas legais, enumeradas para cada `certa` de 0 a 3 (sequências de opções distintas até o acerto ou até 3 erros), são aceitas por `refazerPartida` com o código esperado.
   - São recusadas: opção repetida, jogada depois do fim, 4 jogadas, registro sem fim, `opcao` igual a 4, -1, 1.5 ou `'0'`, e o *getter* hostil.
   - A ordem no aparelho é estável para a mesma semente e o mesmo número, e é uma permutação de 0 a 3.
   - O compartilhar não contém nenhuma opção nem emoji do desafio.
2. **Gancho**, com CSV temporário e marcas:
   - nenhuma marca no terminal;
   - mensagens com linha, coluna e posição;
   - aceita emoji simples, tom de pele e *keycap*;
   - recusa bandeira, letra e um ponto de código do Emoji 13;
   - ZWJ gera aviso;
   - `certa` aponta para a resposta, e a ordem é determinística com a chave;
   - reservas e exemplo conferidos;
   - o modo final exige 30 dias e `revisado = sim`.
3. **Servidor:**
   - definição válida, com o mesmo `REGRAS`;
   - todo fim possível está nos `codigos`;
   - `paraOAparelho` traz exatamente as 6 chaves e fica abaixo de 100 KB com gzip;
   - o exemplo é válido e tem 5 dias;
   - partida pelo handler em ensaio: legal dá 200; ilegal dá 400 com 0 comandos.
4. **Manual:** os emojis do exemplo num Android 10 e no Windows 10, além dos passos da seção 13 da base.

## 11. Riscos e dúvidas

| Risco | Como reduzir |
|---|---|
| Emoji que não aparece em aparelho antigo | EM-05, crédito na tela, teste manual |
| A regra dos emojis recusar itens já curados | Os agentes trocam os emojis ou usam reservas; o relatório diz linha e posição |
| Opção ambígua (duas cabem) | Curadoria: os dois revisores conferem que só uma opção casa com os emojis e a categoria |
| Trapaça pelo `certa` no navegador | R5, aceito |

**Dúvidas de produto (respondidas pelo dev em 2026-12-05):**

- **EM-Q1:** os textos da seção 8 (resumo do hub, "Como jogar", rótulos e compartilhar com ❌ e ✅) estão **aprovados como estão**.
- **EM-Q2:** os rótulos de categoria são "Filme", "Novela", "Série", "Ditado popular" e "Expressão popular".

**Registro da construção:**

- Reserva não revisada (`revisado = nao`) no modo final gera só aviso; na fila, é erro.
- Item recusado pela regra dos emojis fica fora do CSV, e uma reserva que passa ocupa o dia (nada é reescrito).
- A fila de exemplo tem `formato: 'aberto'` e traz a fila dentro de `fila`, como o servidor aceita.

## 12. Cabe no checklist da base (seção 13) sem tocar em arquivo comum

**Sim.** O PR cria e edita só arquivos destas pastas:

- `src/jogos/emojionario/`;
- `api/_lib/jogos/emojionario/`;
- `scripts/jogos/emojionario/`;
- `docs/jogos/emojionario/`;
- `docs/jogos/adr-005-emojionario.md`;
- `api/_testes/emojionario.test.mjs`.

Ele só importa `CascaDiaria`, `embaralhar` e `lerSementeDoJogo` (`src/jogos/diario/embaralhar.js`), `ordenarComChave`, `executarFilaDiaria` e `lerCsv`. A sigla `em` já é de `JOGOS_DIARIOS`. Não usa dependência nova. No `textoDaAcao`, `ctx.estado` é o de antes da jogada; os avisos da seção 8 saem só de `ultimaAcao`.

## 13. Versão

Sem bump (D-33). Entra na 1.17.0 (minor) do PR de release.
