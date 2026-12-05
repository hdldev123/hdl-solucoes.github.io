# Plano — Quanto Custava?

Planejamento de 2026-12-05, atualizado no PR do jogo com as decisões do dev (QC-Q1, QC-Q2 e QC-Q3) · branch `feature/jogo-quanto-custava`, a partir da base dos jogos diários (D-29) · produto `site-hdl` · **sem bump de versão** (D-33) · base: [../diario/PLANO.md](../diario/PLANO.md) e [ADR-003](../adr-003-motor-desafio-diario.md) · ADR reservada: `adr-006-quanto-custava.md` (o PR escreve a partir da seção 2).

Decisões deste jogo: **QC-01**, **QC-02** e assim por diante. **Sigilo (D-28):** este documento não traz item, ano, preço nem fonte reais. Os valores abaixo são só formatos de exemplo.

## 1. Entendimento

O jogo mostra um item e um período (o enunciado). A pessoa chuta o preço em reais. Depois de cada chute, o jogo diz "mais caro" ou "mais barato". São 6 chutes, e acerta quem chegar a 5% do valor. No fim aparecem o valor, uma explicação curta e a fonte, com link oficial. A fila tem 30 dias, mais reservas. No fim aparece também o valor corrigido pela inflação (IPCA/IBGE).

## 2. Decisões

| # | Decisão | Origem | Por quê |
|---|---|---|---|
| QC-01 | O aparelho recebe `{ enunciado, preco, explicacao, fonte, url, corrigidoCentavos, refCorrecao }`, com `preco` e `corrigidoCentavos` inteiros em centavos e `refCorrecao` no formato `AAAA-MM`. Item, unidade, local, período e ano vão **dentro do enunciado** (curadoria). `como`, `confianca`, `conferido_em` e `revisado` ficam no CSV e no relatório, fora da fila | Dev ("só o necessário") + arquiteto | É o mínimo para jogar e revelar |
| QC-02 | A jogada é `{ centavos: n }`, inteiro de 1 a 999.999.999 (até R$ 9.999.999,99) | Base §12 + arquiteto | O teto é fixo e não revela o preço |
| QC-03 | **Acerto:** `20 × \|chute − preço\| ≤ preço`, ou seja, até 5% inclusive, só com inteiros. Fora disso, `mais_caro` (o chute ficou abaixo do preço) ou `mais_barato` | Dev (5%) + arquiteto (inteiros) | Sem erro de ponto flutuante, igual no aparelho e no servidor |
| QC-04 | Chute repetido é recusado (`repetido`) e não gasta chute | Arquiteto | Protege a pessoa de um toque duplo |
| QC-05 | `maxJogadas` = 6. Códigos `['1', '2', '3', '4', '5', '6', 'x']`, comunidade em `categorias` | Dev + base §12 | — |
| QC-06 | O jogo mostra a faixa que as dicas já deram ("entre R$ X e R$ Y", "acima de R$ X") | Dev (QC-Q2: sim) | Não traz informação nova, só organiza as dicas |
| QC-07 | **Fonte:** `url` só `https://`, conferida no gancho e no `validarFila`. O aparelho só a põe no `href` se ela começar com `https://`, com `target="_blank"` e `rel="noopener noreferrer"` | Arquiteto (segurança) | Defesa em profundidade contra `javascript:` |
| QC-08 | `--verificar` confere os links dos dias que faltam (rede, 10 s por link). A mensagem traz só o número do dia e o código HTTP | Arquiteto | Link oficial sai do ar em 30 dias |
| QC-09 | **Preço mínimo de R$ 0,20.** Abaixo disso, 5% fica menor que 1 centavo e só o valor exato acertaria | Arquiteto (preserva a regra do dev) | A curadoria troca a unidade (por exemplo, por quilo) ou usa uma reserva |
| QC-10 | O valor digitado é lido por `lerReais(texto)`, que aceita `1234`, `1234,5`, `1.234,56` e `1234.56`. Um ponto seguido de 1 ou 2 dígitos no fim vale como vírgula decimal | Arquiteto | Teclados de celular mudam o separador |
| QC-11 | A entrada do gancho é um CSV com uma linha por dia. Reserva é a linha com `dia` vazio | Arquiteto | O padrão dos outros jogos |
| QC-13 | **Valor corrigido pela inflação.** O gancho calcula `corrigido = preço × índice(mês de referência) ÷ índice(período do item)` com o IPCA número-índice do IBGE (SIDRA, tabela 1737, variável 2266) e grava `corrigidoCentavos` e `refCorrecao` dentro do dia cifrado. O servidor e o aparelho não fazem conta de inflação. Período "média anual" usa a média dos 12 índices do ano; período de mês usa o mês. O mês de referência é o último da série na hora de gerar | Dev (QC-Q1: sim) + arquiteto | Dado oficial, conta feita uma vez, no gancho |
| QC-14 | A série fica em `scripts/jogos/quanto-custava/ipca.json` (dado público versionado, com fonte, URL, data da coleta e último mês). `--atualizar-ipca` só busca a série; não imprime conteúdo da fila | Arquiteto | Atualizar o IPCA é um passo separado de gerar a fila |
| QC-15 | O valor corrigido não conta como mudança de dia já publicado (`formaDoDia` só olha enunciado, preço, explicação, fonte e link) | Arquiteto | Atualizar a série não pede `--forcar` |
| QC-12 | O compartilhar usa ⬆️ (mais caro), ⬇️ (mais barato) e ✅, mais uma linha de texto | Arquiteto | Sem spoiler: as setas não dizem o preço |

## 3. Impacto

| Área | O que muda |
|---|---|
| Dados | Redis da base: `{prefixo}:qc:r:{dia}:{sid}` e `{prefixo}:qc:c:{dia}`, com os campos `1` a `6` e `x`. No aparelho: `hdl-jogos:qc:partida`, `:historico` e `:como-jogar` |
| Contratos | Nenhum contrato comum muda. `conteudo` e `jogadas` vão em `docs/jogos/quanto-custava/api.yaml` |
| Segurança | Fila cifrada com o AAD `quanto-custava:fila:v1`. O link externo é conferido (QC-07). `--verificar` acessa a rede só na máquina de quem gera |
| Outros produtos | Nenhum. A meta continua: até 4 comandos por partida |

## 4. Regras puras — `src/jogos/quanto-custava/regras.js`

Exporta `REGRAS` (`versao: 1`), `MAX_CHUTES = 6`, `LIMITE_CENTAVOS = 999999999` e a função pura `dicaDoChute(centavos, preco)`, que devolve `'acertou'`, `'mais_caro'` ou `'mais_barato'` e é usada nas regras, na lista de chutes e na faixa. Usa só ES2020.

- **`estadoInicial()`**: `{ chutes: [] }`.
- **`lerJogada(bruta)`**: objeto com `centavos` inteiro seguro de 1 a `LIMITE_CENTAVOS`. Devolve `{ centavos }`; qualquer outra coisa devolve `null`.
- **`aplicar(estado, { centavos }, conteudo)`**:

| Caso | Resultado |
|---|---|
| `centavos` já está em `chutes` | `{ ok: false, codigo: 'repetido' }` |
| A dica é `acertou` | `fim = { codigo: String(n), valor: n }`, com `n` igual ao número de chutes; `ultimaAcao: 'acertou'` |
| Errou e ainda tem chute | `ultimaAcao: 'mais_caro'` ou `'mais_barato'` |
| Errou o 6º | A mesma `ultimaAcao`, com `fim = { codigo: 'x' }` |

- **`maxJogadas`**: 6.
- **O servidor recusa** (400 `resultado_invalido`):
  - `centavos` não inteiro, menor que 1 ou acima do teto;
  - chute repetido;
  - jogada depois do fim;
  - mais de 6 jogadas;
  - registro sem fim.

## 5. Servidor — `api/_lib/jogos/quanto-custava/`

- **Dia na fila cifrada:** `{ dia, enunciado, preco, explicacao, fonte, url, corrigidoCentavos, refCorrecao }`.
- **`validar-fila.js`** exporta `validarFila(fila, { modo })` e `normalizar(texto)`. Ele confere só a forma:
  - `enunciado` de 10 a 200 caracteres;
  - `preco` inteiro de 20 a 900.000.000;
  - `explicacao` de 1 a 500 caracteres;
  - `fonte` de 1 a 160 caracteres;
  - `corrigidoCentavos` inteiro de 1 a 100.000.000.000 e `refCorrecao` no formato `AAAA-MM`;
  - `url` começa com `https://`, tem até 300 caracteres, o `new URL` aceita e não traz usuário nem senha;
  - no modo `final`, pelo menos 30 dias.
- **`paraOAparelho(d)`**: os 7 campos do dia (sem o `dia`), como lista de campos permitidos. Fica com cerca de 1 KB no pior caso.
- **`comunidade`**: `{ tipo: 'categorias', codigos: ['1', '2', '3', '4', '5', '6', 'x'] }`.
- **`jogo.js`**: como nos outros jogos (`fila.gerada.js` nasce `null`).

## 6. Gancho da fila — `scripts/jogos/quanto-custava/fila.mjs`

| Coluna | Regra (erro, salvo quando diz aviso) |
|---|---|
| `id` | Inteiro ≥ 1, único |
| `dia` | Vazio (reserva) ou inteiro de 1 a 400, único |
| `item`, `unidade`, `local`, `periodo` | De 1 a 120 caracteres cada (servem para a repetição e para o relatório) |
| `periodo_ipca` | `AAAA` (média anual) ou `AAAA-MM` (um mês); recusa `1994` e meses antes de `1994-07`, porque a moeda ainda não era o real. O ano precisa ser o da coluna `ano`, a série precisa ter o índice (os 12 meses, no caso do ano) e o período precisa ser anterior ao último mês da série. Coluna acrescentada por QC-13: a curadoria diz como o preço da época se compara ao índice (valor em vigor o ano todo, média anual: `AAAA`; preço de um mês, de um dia útil de dezembro: `AAAA-MM`) |
| `ano` | Inteiro de 1994 até o ano atual. 1994 gera aviso: conferir que é de 1º/7/1994 em diante (real) |
| `preco` | `^\d{1,7}\.\d{2}$` (ponto decimal, 2 casas), de 0.20 a 9000000.00 (QC-09). A conversão para centavos é por texto, nunca por `float` |
| `fonte` | De 1 a 160 caracteres (ficou em 160 porque as fontes oficiais têm nome longo) |
| `url` | Como no `validarFila`. Host fora de `.gov.br`, `.leg.br`, `.jus.br`, `.mp.br`, `.def.br` e `.org.br` gera aviso: conferir se é a fonte oficial |
| `como` | De 1 a 500 caracteres: como o preço foi obtido (só relatório) |
| `confianca` | `alta`, `media` ou `baixa`; o modo final recusa `baixa` |
| `conferido_em` | AAAA-MM-DD válido, até hoje. Com mais de 180 dias, aviso |
| `enunciado` | De 10 a 200 caracteres. **Erro** se trouxer `R$` ou o próprio preço (como `12,34` ou `12.34`). Aviso se não trouxer o `ano` |
| `explicacao_fim` | De 1 a 500 caracteres (aviso acima de 300) |
| `revisado` | `sim` ou `nao`; o modo final exige `sim` |
| `nota` | Opcional, ignorada |

- **Entre linhas** (fila e reservas):
  - enunciado repetido (normalizado) é erro;
  - o mesmo `item`, `local` e `ano` é erro;
  - o mesmo `item` em 7 dias seguidos gera aviso.
- **Modo final:** dias de 1 a N sem lacuna, com N ≥ 30. Reservas como nos outros jogos.
- **Mensagens:** citam linha e coluna, nunca o valor. Por exemplo: `linha 5, coluna enunciado: o enunciado não pode trazer o preço`.
- **`montarDia(linha)`:** `{ dia, enunciado, preco: <centavos>, explicacao, fonte, url, corrigidoCentavos, refCorrecao }`. Não há ordem a sortear.
- **`itensDoDia(d)`:** `enunciado:<normalizado>`. As reservas são comparadas do mesmo jeito em `validarLinhas`.
- **`relatorioDia(d)`:** enunciado, preço formatado e corrigido, fonte, link e explicação. Isso só vai para o relatório.
- **`conferirPublicada(fila, { hoje, inicio })`** (QC-08):
  - faz `HEAD` em cada link dos dias de hoje em diante e, se o servidor recusar, `GET`;
  - usa um `User-Agent` genérico, sem identificar a HDL, e `fetch` injetável nos testes;
  - devolve `dia N: o link da fonte respondeu 404` ou `dia N: o link da fonte não respondeu`.

## 7. Fila de exemplo — `api/_lib/jogos/quanto-custava/fila.exemplo.js`

- **3 dias inventados**, com itens claramente fictícios, `fonte: 'Exemplo inventado (ensaio)'`, `url` igual ao link do próprio jogo e valores corrigidos também inventados.
- Os preços cobrem a formatação: um abaixo de R$ 1,00, um com centavos e um acima de R$ 1.000,00.

## 8. Telas — `src/jogos/quanto-custava/Jogo.tsx` sobre a `CascaDiaria`

`children` e `fim` devolvem componentes. O CSS fica em `quanto-custava.css`, com o prefixo `qc-`. As funções puras ficam em `valor.js`: `lerReais(texto) → centavos | null` e `formatarReais(centavos)`, com `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`.

**Tabuleiro:**

- O enunciado, como `h2` grande.
- Formulário com o rótulo visível "Seu chute", o prefixo "R$" e um campo de texto com `inputmode="decimal"`, `enterkeyhint="send"`, `autocomplete="off"` e fonte de pelo menos 16 px (evita o zoom do iOS). Ao lado, o botão "Chutar". Erros ficam abaixo do campo, ligados por `aria-describedby` e `aria-invalid`:

| Caso | Mensagem |
|---|---|
| Valor ilegível | "Digite um valor em reais, como 1.234,56." |
| Acima do teto | "O valor máximo é R$ 9.999.999,99." |
| `repetido` | "Você já chutou esse valor." |

- A faixa: "O preço está entre R$ X e R$ Y", "acima de R$ X" ou "abaixo de R$ Y" (QC-06).
- A lista dos chutes (`<ol>`): "R$ 1.234,56 · Mais caro", com o ícone ⬆ ou ⬇ `aria-hidden` (o texto é o sinal).
- "Chutes restantes: N de 6".
- Aviso a cada chute (`anunciar`): "R$ X: mais caro.", "R$ X: mais barato." ou "Acertou!". O componente monta a frase com o valor que acabou de enviar.

**Fim:**

- O resultado: "Acertou no Nº chute!" ou "Não foi dessa vez.".
- "Custava R$ X", grande.
- "Seu chute mais perto ficou N% acima" (ou abaixo); "a menos de 1%" quando for o caso.
- "Corrigido pela inflação (IPCA/IBGE), seria cerca de R$ X em <mês de ano>.", com o link "Tabela do IPCA no IBGE" (`https://sidra.ibge.gov.br/tabela/1737`, abre em nova aba).
- A explicação.
- "Fonte: <nome>", como link para a `url` (QC-07), com ícone de link externo e o texto "abre em nova aba" para o leitor de tela.

**Textos:**

- Resumo no hub: "Chute o preço de coisas do dia a dia em outros anos."
- "Como jogar":
  1. "Chute quanto o item custava, em reais, na época indicada."
  2. "Depois de cada chute, dizemos se o preço era mais caro ou mais barato."
  3. "Você tem 6 chutes. Acerta quem chegar a 5% do preço."
  4. "O preço é o da época; no fim mostramos quanto seria hoje."
- `ehVitoria`: `codigo !== 'x'`.
- `rotuloDaFatia`: `1` "1 chute", de `2` a `6` "N chutes", `x` "Não acertou".
- Textos de apoio (não estavam no texto aprovado; curtos e neutros): erro genérico do chute, "Não deu para registrar o chute."; chute igual ao preço, "Você chutou o preço exato."; chute a menos de 1% do preço, "Seu chute mais perto ficou a menos de 1% acima do preço." (ou abaixo); anúncio do acerto, "Acertou!".
- `creditos`: "Preços da época, em reais, de fontes públicas citadas no fim de cada desafio. Valores corrigidos pelo IPCA, do IBGE."

**Compartilhar** (`compartilhar.js`): uma linha de texto ("Acertei no Nº chute" ou "Não acertei em 6 chutes") e uma linha de setas, com ✅ no acerto. Não leva preço, enunciado nem valor chutado.

**360 px e acessibilidade:**

- O campo e o botão ficam em coluna quando não cabem lado a lado, e os botões têm pelo menos 44 px.
- Valores longos (R$ 9.999.999,99) não podem causar rolagem horizontal.
- O foco volta ao campo depois de cada chute, só depois da primeira jogada.

## 9. Tarefas

| Id | Agente | O quê | Pronto quando | Depende |
|---|---|---|---|---|
| T1 | `hdl:implementador` | `regras.js`, `valor.js` e os testes deles | Seção 10.1 | — |
| T2 | `hdl:implementador` (servidor) | `validar-fila.js`, `jogo.js`, `fila.exemplo.js`, `fila.gerada.js` (`null`) e `api/_testes/quanto-custava.test.mjs` | Seção 10.3 | T1 |
| T3 | `hdl:implementador` (scripts) | `scripts/jogos/quanto-custava/fila.mjs` (com `conferirPublicada`), `ipca.mjs`, `ipca.json` (`--atualizar-ipca`) e os testes | Seção 10.2 | `validar-fila.js` de T2 |
| T4 | `hdl:implementador` (cliente) | `Jogo.tsx`, `textos.js`, `compartilhar.js` com teste e `quanto-custava.css` | Seção 8 em 360, 390 e 1280 px | T1 (em paralelo com T2 e T3) |
| T5 | Curadoria (2 revisores) | Converter `revisado.json` para o CSV; rodar `--rascunho` e depois o final | O terminal mostra só contagens; 30 dias | T3 |
| T6 | `hdl:implementador` | `meta.js` (resumo e `pronto: true`) junto com REGRAS e a definição | Teste de consistência verde | T2 e T4 |
| T7 | `hdl:redator` | README, `api.yaml`, `curadoria.md` (fontes, recorte, item sem marca, preço mínimo), `telas.md` e `adr-006-quanto-custava.md` | Sem conteúdo real | T4 |
| T8 | `hdl:testador`, depois `hdl:revisor` e `hdl:seguranca` | Seção 13 da base, passos 6 e 7, e a revisão (QC-07 em especial) | Tudo verde | T1 a T7 |

## 10. Testes

1. **Regras e valor:**
   - **Borda dos 5%:** com o preço `p`, os chutes `p ± floor(p / 20)` acertam e `p ± (floor(p / 20) + 1)` não acertam;
   - o preço mínimo de 20 centavos aceita só de 19 a 21;
   - dica `mais_caro` e `mais_barato`, repetido recusado, derrota no 6º;
   - 300 partidas legais sorteadas com semente fixa são aceitas por `refazerPartida` com o mesmo fim;
   - recusa jogada depois do fim, 7 jogadas, registro sem fim, `centavos` igual a 0, acima do teto, 1.5 ou `'100'`, e o *getter* hostil;
   - `lerReais` com as formas da QC-10, vazio, letras, negativo e mais de 2 casas; `formatarReais` com espaço inseparável normalizado no teste;
   - o compartilhar não contém o preço nem nenhum chute formatado.
2. **Gancho**, com CSV temporário e marcas:
   - nenhuma marca no terminal;
   - `preco` convertido sem `float` (`0.29` vira 29);
   - enunciado com `R$` ou com o preço é recusado;
   - `http://` é recusado;
   - `confianca = baixa` é recusada no modo final;
   - `conferido_em` no futuro é recusado;
   - reservas e exemplo conferidos;
   - `conferirPublicada` com `fetch` falso: a saída traz só o número do dia e o código HTTP, nunca a URL.
3. **Servidor:**
   - definição válida, com o mesmo `REGRAS`;
   - todo fim possível está nos `codigos`;
   - `paraOAparelho` traz exatamente as 7 chaves e fica abaixo de 100 KB com gzip;
   - o exemplo é válido;
   - partida pelo handler em ensaio: legal dá 200; ilegal dá 400 com 0 comandos.
4. **Manual:** teclado numérico do Android e do iOS (vírgula e ponto), 360 px e o link da fonte abrindo em nova aba.

## 11. Riscos e dúvidas

| Risco | Como reduzir |
|---|---|
| Preço que varia por cidade e mês | O recorte vai no enunciado (local e período), conferido pelos revisores |
| Inflação confunde quem joga | O "Como jogar" diz que o preço é o da época; o fim mostra o valor corrigido pelo IPCA e a explicação dá o contexto |
| Série do IPCA velha | O mês de referência é o último da série; o `--atualizar-ipca` renova a série antes de gerar uma fila nova, e `ipca.json` guarda a data da coleta |
| Link oficial que sai do ar | QC-08 no `--verificar` semanal |
| Pesquisar o preço na internet | Trapaça aceita (base §12) |

**Dúvidas de produto, respondidas pelo dev:**

- **QC-Q1:** mostrar no fim o valor corrigido pela inflação? **Sim** (IPCA/IBGE). Desenho em QC-13 a QC-15.
- **QC-Q2:** mostrar a faixa "entre R$ X e R$ Y" durante o jogo? **Sim** (QC-06).
- **QC-Q3:** textos da seção 8? **Aprovados**, com os ajustes de QC-Q1.

## 12. Cabe no checklist da base (seção 13) sem tocar em arquivo comum

**Sim.** O PR cria e edita só arquivos destas pastas:

- `src/jogos/quanto-custava/`;
- `api/_lib/jogos/quanto-custava/`;
- `scripts/jogos/quanto-custava/`;
- `docs/jogos/quanto-custava/`;
- `docs/jogos/adr-006-quanto-custava.md`;
- `api/_testes/quanto-custava.test.mjs`.

O `conferirPublicada` já está previsto no `JogoDiarioFila`. Não usa dependência nova: `fetch` e `Intl` são nativos. No `textoDaAcao`, `ctx.estado` já é o de depois da jogada (correção da base no commit d24a2d5); por isso o anúncio sai do `textoDaAcao`, com o último chute.

## 13. Versão

Sem bump (D-33). Entra na 1.17.0 (minor) do PR de release.

## 14. Divergências do plano original, registradas no PR

- Limites de texto do CSV e da fila: `fonte` até 160 caracteres e `item`, `unidade`, `local` e `periodo` até 120. As fontes oficiais têm nome longo e o limite de 100 recusaria mais da metade dos itens revisados.
- Coluna `periodo_ipca` no CSV (QC-13).
- O `relatorioDia` recebe o dia montado, não a linha do CSV (é o que a base entrega); por isso o relatório do gancho não repete `como`, `confianca` nem `conferido_em`, que ficam só no CSV.
