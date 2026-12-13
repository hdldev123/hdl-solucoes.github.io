# Plano — 5 dicas no Tarja Preta

Planejamento de 2026-12-13 · branch `feature/tarja-preta-dicas`, a partir da `origin/staging` (versão 1.19.0) · produto `site-hdl` · **sem bump neste PR**; o PR de release faz a **1.20.0 (minor)** · base: [PLANO.md](PLANO.md) (TP-01 a TP-16), [ADR-009](../adr-009-tarja-preta.md), [base dos jogos diários](../diario/PLANO.md) · registro da decisão: seção nova "Dicas" na ADR-009 (tarefa T5).

Decisões desta demanda: **TPD-01**, **TPD-02** e assim por diante. Dúvidas para o dev: **TPD-Q1** e **TPD-Q2** (seção 12). **Sigilo (D-28):** este documento não traz artigo, título, trecho nem dica real. Os exemplos são genéricos ou usam a fila de exemplo inventada.

## 1. Entendimento

A pessoa pode pedir até 5 dicas sobre o artigo do dia, uma por vez e sempre na ordem (da mais vaga à mais específica). Cada dica soma 5 palpites à contagem que define a faixa na comunidade, e as dicas usadas aparecem no fim e no compartilhar. As 5 frases de cada dia são escritas pela curadoria (agentes) e conferidas por dois revisores, sem o dev ver. Só os dias que ainda não foram ao ar ganham dicas; hoje e os dias passados continuam sem dica e sem botão. O jogo está no ar desde 2026-12-06, então a mudança precisa manter válidas as partidas e os dias já publicados.

## 2. Decisões

| # | Decisão | Origem | Por quê |
|---|---|---|---|
| TPD-01 | **Campo opcional `dicas` no dia da fila:** lista de exatamente 5 textos, na ordem de abertura. Dia sem o campo = dia sem dicas. O campo vai ao aparelho junto com o resto do dia | Dev (pistas escritas por dia) + arquiteto | Segue a D-11 (o dia inteiro vai ao aparelho) e o risco R5 já aceito: o título de hoje também já está no conteúdo. Sem rota nova nem Redis |
| TPD-02 | **Jogada `{ "dica": true }`** (objeto com essa chave só, como a desistência). Abre sempre a próxima dica (a de número `dicas + 1`). O estado passa a ser `{ palpites: string[], dicas: number }` | Dev (uma por vez, quando pede) + arquiteto | Registro curto (13 bytes) e sem índice para conferir: a ordem é implícita |
| TPD-03 | **Contagem = palpites + 5 × dicas.** A vitória vale a contagem. **O teto de 400 vale para a contagem**, e a dica só é aceita se depois dela sobrar pelo menos 1 palpite (contagem atual ≤ 394). Prova na seção 4.3 | Dev (5 palpites por dica) + arquiteto | Nenhum vencedor passa de 400, então ninguém que revelou cai na faixa "Não revelou" (401). As faixas, o `VALOR_NAO_REVELOU` e a comunidade não mudam |
| TPD-04 | **Recusas da dica:** `sem_dicas` (o dia não tem dicas), `dicas_acabaram` (as 5 já abertas) e `dica_sem_saldo` (contagem acima de 394). No servidor, qualquer uma vira 400 `resultado_invalido`, sem tocar o Redis | Arquiteto | Regra de negócio no servidor: a tela esconde o botão, mas quem decide é `aplicar` |
| TPD-05 | **`REGRAS.versao` continua 1** e `maxJogadas` continua 400. A regra nova aceita todo registro antigo com o mesmo fim e só acrescenta uma jogada | Arquiteto | Subir a versão faria o `lerPartida` descartar a partida de quem está jogando no dia do deploy. Seção 4.4 |
| TPD-06 | **Corpo do POST no pior caso não muda:** 12.895 bytes (400 palpites de 24 letras e token de 2.048). Com 5 dicas e 375 palpites, 12.290 bytes. Sem `limiteCorpo` próprio | Arquiteto (medido) | Uma dica ocupa 14 bytes no registro e tira 5 palpites do teto: cada dica diminui o pior corpo |
| TPD-07 | **Forma da dica**, conferida pelo `validarFila` (servidor e gancho): texto NFC, sem espaço nas pontas nem espaço duplo, **de 10 a 100 caracteres**, uma linha, só letras latinas (com acento), algarismos, espaço e a pontuação `. , ; : ! ? ( ) ' " “ ” ‘ ’ « » - – — / % ° º ª $ € + &`; sem nada que pareça link; as 5 diferentes entre si; **nenhuma palavra do título** (forma normalizada da TP-02, fora das palavras comuns) | Dev (sem dizer o título) + arquiteto | Frase curta cabe em 3 linhas a 360 px. Sem `<`, `>`, emoji nem link por construção. A tela mostra a dica como texto do React, sem HTML |
| TPD-08 | **Avisos só do gancho** (não bloqueiam): palavra parecida com uma do título (plural, derivada, parte dela) e dica que copia 4 ou mais palavras seguidas do trecho | Arquiteto | Casos de julgamento: os dois revisores decidem |
| TPD-09 | **`DICAS_DESDE`** (`AAAA-MM-DD` ou `null`), constante exportada por `scripts/jogos/tarja-preta/fila.mjs`. Dia da fila com data anterior a ela sai **sem** dicas, mesmo que o CSV tenha; dia com data igual ou posterior sai **com** as 5 dicas, e o modo final as exige. `null` = nenhuma dica entra. O PR que gera a fila com dicas grava a data (seção 7) | Arquiteto | A regra "só dias que ainda não foram ao ar" fica no git, sem conteúdo, e vale igual em toda geração futura. A proteção de dia publicado da base (`fila-base.mjs`) cobre o resto |
| TPD-10 | **CSV com 6 colunas novas, todas opcionais no cabeçalho:** `dica1` a `dica5` e `dicas_revisadas` (`sim` ou `nao`). As 5 dicas vêm todas ou nenhuma | Dev (dois revisores) + arquiteto | O CSV de hoje continua lido sem mudança. `revisado` continua sendo do trecho; as dicas têm a própria marca de revisão |
| TPD-11 | **`--conferir`**: opção nova do gancho que valida o CSV inteiro (dias e reservas), grava o relatório com as dicas e mostra só contagens, **sem a chave** e sem gravar a fila. Aceita `--rascunho` e `--dicas-desde=AAAA-MM-DD` (só para simular) | Arquiteto | A curadoria escreve e revisa sem tocar no segredo. A geração com a chave acontece uma vez, no release |
| TPD-12 | **`--verificar` informa os dias com dicas** ("Dicas: do dia N (DD/MM) ao dia M"), sem conteúdo, e acusa dia futuro sem dica quando `DICAS_DESDE` está definida | Arquiteto | Conferência antes do merge na `main` |
| TPD-13 | **Bloco de dicas na tela**, entre o último palpite e o título: "Dicas: n de 5", a lista das abertas e o botão "Pedir dica (+5 palpites)". **Sem confirmação** (TPD-Q1). Dia sem dicas: o bloco não aparece | Dev + arquiteto | O custo fica escrito no botão, como no Termômetro, que também não confirma a dica |
| TPD-14 | **Fim e compartilhar:** "Você revelou o título em 47 palpites, com 2 dicas!", a linha "Dicas usadas: 2 de 5 (+10 palpites)." e a lista das dicas abertas; no compartilhar, "Revelei o título em 47 palpites, com 2 dicas". **Sem dica usada, os textos ficam como hoje.** As dicas não abertas não aparecem | Dev ("as dicas usadas aparecem no fim e no compartilhar") | Leitura literal do pedido; o compartilhar não leva texto de dica (sem spoiler) |
| TPD-15 | **A linha de situação mostra a contagem:** "Palpites: 47 de 400 (37 + 10 das dicas)". Sem dica, fica "Palpites: 37 de 400". O aviso "Restam N palpites" usa a contagem | Arquiteto | Quem usa dica vê por que a conta subiu e quanto falta para o teto |
| TPD-16 | **Vencer com dicas é vitória** para a sequência e para o percentil (`ehVitoria` não muda) | Dev (a dica só custa palpites) | — |
| TPD-17 | **Fila de exemplo** ganha dicas inventadas em 2 dos 3 dias (os dias 1 e 3: título com acento e título com palavra comum); o dia 2, de título com número, fica sem dicas | Arquiteto | O ensaio local mostra os dois casos, com e sem botão |

## 3. Impacto

| Área | O que muda |
|---|---|
| Dados (fila) | Cada dia futuro ganha `dicas` (5 textos). A fila cifrada cresce cerca de 0,5 KB por dia em JSON (até 1 KB no máximo), em base64 algo como 20 a 40 KB no total: o `fila.gerada.js` vai de cerca de 83 KB para algo entre 100 e 125 KB, e o pacote da função cresce o mesmo |
| Dados (CSV, fora do git) | Colunas `dica1` a `dica5` e `dicas_revisadas` em `scripts/jogos/tarja-preta/dados/fila.csv` |
| Dados (aparelho) | `hdl-jogos:tp:partida` passa a ter itens `{ "dica": true }` nas jogadas (no máximo 5, 65 bytes). Formato da partida (`FORMATO_PARTIDA`) e versão das regras não mudam |
| Contratos | `conteudo` do desafio ganha o campo opcional `dicas`; `jogadas` aceita `{ "dica": true }`. Documentado em `docs/jogos/tarja-preta/api.yaml` (versão 1.1.0). Nenhum contrato comum muda (`contrato.js`, `diario/api.yaml`, `RegrasJogoDiario`, `JogoDiarioFila`) |
| Segurança | Dica renderizada como texto (sem `dangerouslySetInnerHTML`); forma restrita no `validarFila` (TPD-07); `lerJogada` aceita só `{ dica: true }` exato; o servidor recusa dica impossível (TPD-04). As jogadas continuam fora de log e do Redis |
| Sigilo | A dica de hoje fica visível no aparelho, como o título de hoje (R5, aceito). Dias futuros, só cifrados. Mensagens do gancho e do `validarFila` citam linha, coluna ou dia, nunca o texto |
| Tamanho do desafio | O `GET desafio` cresce até cerca de 0,6 KB bruto (5 × 100 caracteres), algumas centenas de bytes com gzip. Continua bem abaixo dos 100 KB da D-32 |
| Corpo do POST | Pior caso igual ao de hoje: 12.895 bytes, abaixo dos 16.384 (TPD-06) |
| Orçamento do Redis | **Nenhum comando novo.** A dica roda no aparelho; o `POST resultado` continua com 3 comandos (2 se repetido) e a distribuição continua com 15 campos |
| Vercel | Invocações iguais; banda do desafio cresce menos de 1 KB por partida |
| Outros produtos | Nenhum. Rotas, CMS, Caderno e os outros jogos não leem nada disto |
| Dependências | Nenhuma nova (`Lightbulb` já vem do `lucide-react`, usado no Termômetro) |

## 4. Regras puras — `src/jogos/tarja-preta/regras.js`

### 4.1 O que muda no arquivo

- Constantes novas: `MAX_DICAS = 5`, `CUSTO_DICA = 5` e `MAX_CONTAGEM_PARA_DICA = MAX_PALPITES - CUSTO_DICA - 1` (394).
- Tipos: `ConteudoTarjaPreta` ganha `dicas?: string[]`; `EstadoTarjaPreta` vira `{ palpites: string[], dicas: number }`.
- Funções exportadas novas, usadas pela tela e pelas regras (uma fonte só):
  - `dicasDoConteudo(conteudo)`: a lista se for um array de exatamente 5 textos; senão `[]`.
  - `contagem(estado)`: `estado.palpites.length + CUSTO_DICA * (estado.dicas ?? 0)`.
  - `motivoSemDica(estado, conteudo)`: `null` (pode pedir), `'sem_dicas'`, `'dicas_acabaram'` ou `'dica_sem_saldo'`.
- `estadoInicial()`: `{ palpites: [], dicas: 0 }`.
- `lerJogada(bruta)`: além do que já aceita, objeto com exatamente `{ dica: true }` vira `{ dica: true }`. Recusa `{ dica: false }`, `{ dica: 1 }`, `{ dica: 'true' }` e `{ dica: true, x: 1 }`.
- `resumoDaPartida` e `indiceDoConteudo` não mudam.

### 4.2 `aplicar`

| Caso | Resultado |
|---|---|
| `desistir` | Como hoje: `fim` 401 na faixa `14`, `ultimaAcao: 'desistiu'` (o estado copiado leva `dicas`) |
| `dica` e `motivoSemDica` não é `null` | `{ ok: false, codigo: <motivo> }` |
| `dica` | `{ ok: true, estado: { palpites, dicas: dicas + 1 }, fim: null, ultimaAcao: 'dica' }` |
| Palavra comum ou repetida | Como hoje (`comum`, `repetido`), sem contar |
| Revela a última palavra do título | `fim = { codigo: codigoDaFaixa(LIMITES, c), valor: c }`, com `c = contagem(novo)`; `ultimaAcao: 'titulo'` |
| `contagem(novo) >= 400` sem vitória | `fim` 401; `ultimaAcao: 'limite'` |
| Outros | `achou` ou `nao_achou`, como hoje |

A vitória é conferida antes do teto, como hoje: quem revela o título exatamente na contagem 400 vence com `valor` 400.

### 4.3 Nenhum vencedor cai na faixa "Não revelou"

1. **Invariante:** enquanto a partida não terminou, a contagem é no máximo 399. Começa em 0. A dica só entra com contagem ≤ 394, então termina em ≤ 399. O palpite soma 1; se chegar a 400, a partida termina ali (vitória ou teto).
2. **Vitória:** só um palpite revela o título, e ele leva a contagem a `c ≤ 400`. `codigoDaFaixa(LIMITES, c)` com `c ≤ 400` é no máximo `'13'` ("de 301 a 400"). O código `'14'` só sai com `valor` 401, que só a desistência e o teto produzem.
3. **`maxJogadas`:** com `p` palpites e `d` dicas, `p + 5d ≤ 400`, então `p + d ≤ 400 − 4d`. Com a desistência no fim, `p + 5d ≤ 399` e `p + d + 1 ≤ 400 − 4d`. O máximo de jogadas é 400, só com `d = 0`: `maxJogadas` fica 400.
4. **Corpo:** com `d` dicas, o pior corpo é `31 + 27 × (400 − 5d) + 14d − 1 + 2.065 = 12.895 − 121d` bytes. Medido: 12.895 (sem dica), 12.886 (399 palpites e desistência), 12.290 (375 palpites e 5 dicas).

Com 5 dicas sobram 375 palpites até o teto. Uma partida típica do gênero fica bem abaixo de 200, então o efeito é desprezível.

### 4.4 Versão das regras, partida em andamento e aparelho com o JS antigo

- **Registro sem dica dá o mesmo resultado nas duas regras.** Sem `{ dica: true }`, `dicas` fica 0 e a contagem é o número de palpites: a vitória vale `n`, o teto dispara no 400º palpite, e `lerJogada` aceita as mesmas strings e a mesma desistência. A regra nova só **aceita mais** (a jogada de dica), e nada que a antiga aceitava muda de fim. Por isso `REGRAS.versao` fica 1.
- **Partida em andamento no deploy:** o `lerPartida` lê a partida (versão 1), e o `usePartidaLocal` a refaz com as regras novas e chega ao mesmo `fim.codigo`, então ninguém perde a partida. Além disso, o dia do deploy não tem dicas (seção 7), então o conteúdo desse dia não muda.
- **Envio pendente de ontem:** o servidor refaz com o mesmo conteúdo e as regras novas; registro sem dica dá o mesmo fim.
- **Aparelho com o JS antigo recebendo um dia com dicas:** o campo `dicas` é ignorado (o código antigo não o lê), o bloco não aparece, a pessoa joga sem dica, e o registro (sem dica) é aceito pelo servidor novo com o mesmo fim. Na próxima carga da página, o JS novo entra (os arquivos têm hash; a página não tem service worker).
- **Aparelho com o JS novo recebendo um dia sem dicas** (passado, hoje no deploy ou resposta antiga em cache): `dicasDoConteudo` devolve `[]`, o bloco não aparece, e o servidor recusa `{ dica: true }` com `sem_dicas`.
- **O que não é compatível:** voltar a produção para a 1.19.0 depois que alguém usou dica no dia. As regras antigas não leem `{ dica: true }`: a partida no aparelho é descartada e o envio é recusado. Ver riscos (seção 11).

## 5. Servidor — `api/_lib/jogos/tarja-preta/`

- **`validar-fila.js`:**
  - constantes `MIN_CARACTERES_DICA = 10` e `MAX_CARACTERES_DICA = 100` (pontos de código, depois de NFC);
  - `conferirDicas(dicas, titulo)` exportada, usada pelo `validarFila` e pelo gancho, devolve mensagens sem conteúdo;
  - no `validarFila`, para cada dia: sem `dicas` está bem; com `dicas`, aplica a TPD-07. As palavras da dica saem de `dividir` e `normalizar` (de `src/jogos/tarja-preta/texto.js`), e as do título fora de `COMUNS` não podem aparecer;
  - mensagens no formato de hoje: `dia 12: dicas deve ser uma lista de 5 textos`, `dia 12: dica 3 deve ter de 10 a 100 caracteres, numa linha, só com letras, números, espaço e pontuação comum`, `dia 12: dica 3 parece um link`, `dia 12: dica 4 repete a dica 1`, `dia 12: dica 2 tem palavra do título`. Nunca o texto da dica;
  - link: o texto normalizado não pode ter `http:`, `https:`, `://`, `www.` nem `palavra.com|net|org|br|gov|edu|io|info|tv|me|app|dev|pt`.
- **`paraOAparelho(d)`**: as 5 chaves de hoje e, só se o dia tiver `dicas`, uma 6ª: `dicas: [...d.dicas]` (cópia, no fim do objeto).
- **`jogo.js`** não muda (mesmas `REGRAS`, `LIMITES` e comunidade).
- **`fila.exemplo.js`**: dicas inventadas nos dias 1 e 3 (TPD-17), com a regra da TPD-07 (nenhuma palavra do título; no dia 3, a palavra comum do título pode aparecer). O número do título está no dia 2, que fica sem dicas; o teste desse caso monta as dicas por conta própria. O dia 2 fica sem `dicas`. O comentário do topo diz isso.
- **O servidor recusa** (400 `resultado_invalido`, 0 comandos): dica em dia sem dicas, 6ª dica, dica com contagem acima de 394 e qualquer forma diferente de `{ "dica": true }`.

## 6. Gancho e curadoria — `scripts/jogos/tarja-preta/`

### 6.1 CSV (`csv.mjs`)

| Coluna | Regra (erro, salvo quando diz aviso) |
|---|---|
| `dica1` a `dica5` | Opcionais. Lidas com NFC e `trim`. Cada uma: de 10 a 100 caracteres, uma linha, só os caracteres da TPD-07, sem espaço duplo e sem link. As 5 preenchidas ou as 5 vazias. Duas iguais (normalizadas) é erro |
| `dicas_revisadas` | Vazio, `sim` ou `nao` |

- `COLUNAS` e `COLUNAS_OPCIONAIS` ganham as 6 colunas; o CSV de hoje, sem elas, continua lido.
- `LinhaTarjaPreta` ganha `dicas: string[] | null` e `dicasRevisadas: boolean`.
- Mensagens no formato de hoje, sem o valor: `linha 7, coluna dica3: esperado de 10 a 100 caracteres numa linha só`, `linha 7, coluna dica3: caractere fora do permitido (sem emoji, HTML nem link)`, `linha 7, coluna dica3: parece um link; tire o endereço`, `linha 7, colunas dica1 a dica5: preencha as 5 dicas ou nenhuma`, `linha 7, coluna dica4: igual à dica1`.

### 6.2 Regras entre colunas e por dia (`csv.mjs` e `fila.mjs`)

- `criarJogo({ artigos, hoje, dicasDesde })` repassa ao `validarLinhas` o `inicio` que a base já entrega no `ctx` e a `dicasDesde` (padrão: `DICAS_DESDE`; nos testes, `deps.dicasDesde`). `DICAS_DESDE` fora do formato `AAAA-MM-DD` ou `null` encerra com código 1.
- A data de cada dia é `somarDias(inicio, dia - 1)`. A linha **leva dicas** quando `dicasDesde !== null`, a data é `>= dicasDesde` e as 5 dicas estão preenchidas.
- **Modo final:** dia com data `>= dicasDesde` sem as 5 dicas é erro (`linha 7, colunas dica1 a dica5: o dia vai ao ar a partir de DICAS_DESDE e precisa das 5 dicas`), e com `dicas_revisadas` diferente de `sim` também (`linha 7, coluna dicas_revisadas: o modo final exige "sim" nos dias com dicas`). Em `--rascunho`, as duas viram aviso.
- **Dia antes de `DICAS_DESDE` com dicas no CSV:** aviso `linha 7: o dia vai ao ar antes de DICAS_DESDE; as dicas desta linha não entram na fila`. As dicas dessa linha continuam conferidas (toda dica escrita no CSV é conferida).
- **Reservas:** sem as 5 dicas ou com `dicas_revisadas` diferente de `sim` dá aviso (`reserva: …`), como já acontece com o trecho delas.
- **`montarDia`:** depois de montar o título, roda `conferirDicas` em toda linha com dicas no CSV (erro: `linha 7, coluna dica2: tem palavra do título; reescreva sem ela`) e os avisos da TPD-08 (`linha 7, coluna dica5: palavra parecida com uma do título; confira` e `linha 7, coluna dica2: copia 4 ou mais palavras seguidas do trecho`). Regra da palavra parecida: palavras normalizadas com 4 letras ou mais em que uma contém a outra, ou que começam pelas mesmas 5 letras. Só põe `dicas` no dia quando a linha leva dicas, e **no fim do objeto**: o dia sem dicas sai idêntico ao de hoje (mesmo JSON, mesma ordem de chaves), e é isso que a proteção de dia publicado compara.
- **`relatorioDoDia`:** acrescenta "Dica 1: …" a "Dica 5: …" e a situação ("entram na fila" ou "não entram: antes de DICAS_DESDE"). Um mapa dentro do `criarJogo` guarda as dicas de cada linha para o relatório mostrar também as que não entram. Só vai para o arquivo.
- **`conferirPublicada`** (gancho da base para o `--verificar`): registra "Dicas: do dia N (DD/MM) ao dia M" ou "Dicas: nenhum dia" e devolve como problema o dia futuro, com data `>= DICAS_DESDE`, sem dicas.
- A proteção da base (`diasPublicadosAlterados`, `formaDoDia` padrão) **não muda**: dia já publicado que ganhasse ou perdesse dicas seria recusado sem `--forcar`.

### 6.3 `--conferir` (sem chave)

`npm run jogos:fila -- tarja-preta --conferir [--rascunho] [--dicas-desde=AAAA-MM-DD]`, tratado no `executar` antes de `executarFilaDiaria`, como o `--buscar`:

- lê o CSV, o `artigos.json` e o `inicio` do módulo (sem decifrar, como o `--buscar`);
- roda `lerLinhasFila`, `validarLinhas`, `montarDia` (dias e reservas) e `validarFila`, com a `DICAS_DESDE` ou a data simulada;
- grava `dados/relatorio.md` com `montarRelatorio` (exportada pela base) e uma seção "Reservas" com as mesmas linhas por reserva;
- o terminal mostra só contagens (dias, reservas, dicas que entram, erros e avisos) e o caminho do relatório; sai com 1 se houver erro;
- não lê a chave e não grava a fila. `--dicas-desde` fora do `--conferir` é recusado.

### 6.4 Critério de escrita (vai para `curadoria.md`)

1. **5 frases curtas** sobre o artigo do dia, em português, de 10 a 100 caracteres, uma linha cada, com ponto final.
2. **Da mais vaga à mais específica.** Escada sugerida: 1, a grande área ("É um tema de <área>."); 2, época ou região ampla; 3, uma característica marcante; 4, um fato conhecido; 5, quase entrega, sem dizer o título.
3. **Nunca** usar palavra do título (o gancho recusa a forma exata, sem acento e sem maiúscula), nem plural, derivada, gentílico, sigla ou tradução dela (o gancho avisa o que consegue; os revisores decidem o resto), nem a palavra-chave que entrega a resposta sozinha.
4. **Cultura geral:** ajuda quem não é especialista. Sem número ou dado que só especialista sabe. Neutra, sem opinião, com os mesmos temas proibidos da curadoria (política partidária atual, tragédia recente etc.).
5. **Fiel ao artigo:** os fatos batem com a revisão congelada em `artigos.json` e não contradizem o trecho.
6. **Não copia o trecho:** frase do trecho na dica abre palavras tapadas de graça (o gancho avisa cópia de 4 palavras seguidas).
7. Sem link, HTML, emoji, aspas de citação longa ou nome de fonte.
8. **Quais linhas:** todo dia que ainda não foi ao ar no momento da curadoria e todas as reservas. As linhas que ficarem antes de `DICAS_DESDE` são ignoradas com aviso (custo pequeno, e evita escrever de novo se o release atrasar).
9. **Dois revisores**, independentes, leem no relatório o título, o trecho e as 5 dicas de cada linha e conferem os itens 1 a 7. Relatam ao orquestrador só "linha N, coluna dicaK: <motivo em categoria>" (sem texto). Com os dois de acordo, a linha recebe `dicas_revisadas=sim`.
10. **Revisão nova do artigo** (`--buscar --atualizar` com `mudouRevisao`): ao refazer o `revid_revisado`, os revisores releem também as dicas.

## 7. Publicação: como as dicas entram no ar sem mudar dia publicado

Garantias:

1. **No momento da geração:** a proteção da base compara a fila nova com o módulo que está no arquivo e recusa mudança em dia com data até hoje. Como dia sem dicas sai idêntico, só os dias futuros mudam.
2. **Entre a geração e o merge na `main`:** `DICAS_DESDE` é o **dia seguinte ao merge**. O dia do deploy, portanto, não tem dicas, e nenhum dia que já foi ao ar em produção ganha dicas.
3. **Dia futuro sem dica** (por exemplo, uma fila futura gerada com `DICAS_DESDE = null`): o bloco não aparece e a dica é recusada. Nada quebra.

Procedimento (o dev, ou um agente na máquina do dev com o "sim" dele, porque usa a chave):

1. Escolher o dia D do merge `staging → main`.
2. No dia D, na branch do release: trazer o módulo publicado (`git checkout origin/main -- api/_lib/jogos/tarja-preta/fila.gerada.js`, para a proteção comparar com o que está em produção), gravar `DICAS_DESDE = '<D + 1>'` em `scripts/jogos/tarja-preta/fila.mjs`, rodar `npm run jogos:fila -- tarja-preta` (final, com a chave) e `npm run jogos:fila -- tarja-preta --verificar` (deve dizer "Dicas: do dia N (D + 1) ao dia 30").
3. Commit sem conteúdo (por exemplo, `chore(tarja-preta): dicas a partir de DD/MM`), bump 1.20.0, PR para a `staging` e `staging → main`, tudo no dia D.
4. **Se o merge na `main` não sair no dia D:** antes de mesclar no dia D', repetir o passo 2 com `DICAS_DESDE = D' + 1`.

Se mesmo assim um dia que já estava no ar ganhar dicas no meio do dia (merge depois da meia-noite), ninguém perde a partida (seção 4.4): só quem jogar depois do deploy pode usar dica nesse dia. A ordem das ações segue a TPD-Q2 (opção 1).

## 8. Telas e textos — `Jogo.tsx`, `textos.js`, `compartilhar.js`, `tarja-preta.css`

### 8.1 Tabuleiro

Ordem: situação, "Restam…", último palpite, **bloco de dicas**, título e texto, crédito, campo de palpite, "Seus palpites", desistir.

- **Bloco de dicas** (`section.tp-dicas`, `aria-labelledby` para o título dele), só quando `dicasDoConteudo(conteudo).length > 0`:
  - título `h2.tp-dicas-titulo`, em tamanho de texto: "Dicas: 2 de 5";
  - `ol.tp-dicas-lista` com as dicas abertas, na ordem (só aparece com 1 ou mais);
  - botão `button ddo-botao-secundario` com o ícone `Lightbulb`: "Pedir dica (+5 palpites)", com pelo menos 44 px de altura;
  - no lugar do botão, quando não dá mais: "Você já abriu as 5 dicas." ou "Restam menos de 6 palpites: não cabe outra dica." (pelo `motivoSemDica`);
  - sem confirmação (TPD-13 e TPD-Q1);
  - falha rara de `jogar` (corrida entre abas): "Não deu para abrir a dica." no próprio bloco, com `role="alert"`.
- **Foco:** depois de abrir, o foco fica no botão. Se o botão sumir (5ª dica ou sem saldo), o foco vai para a última dica (`tabIndex={-1}`).
- **Leitor de tela:** `textoDaAcao('dica')` devolve "Dica 3 de 5: <texto da dica>", lido pela região `aria-live="polite"` da casca. A lista não tem `aria-live` própria, para não ler duas vezes. A linha de situação (`role="status"`) continua lida depois de cada jogada.
- **Situação:** "Palpites: 47 de 400 (37 + 10 das dicas)" (TPD-15). "Restam N palpites" a partir da contagem 380.
- **360 px:** o bloco ocupa a largura toda, texto de 16 px com `overflow-wrap: anywhere`, lista numerada com recuo pequeno; com as 5 abertas, cerca de 15 linhas acima do título (a pessoa escolheu abri-las). Nada rola na horizontal. Sem animação na dica nova.

### 8.2 Revelação

- Título: "Você revelou o título em 47 palpites, com 2 dicas!" (com 1, "com 1 dica"; sem dica, como hoje). Usa `fim.valor`, e não mais `estado.palpites.length`.
- "Não foi dessa vez." com "Os 400 palpites acabaram." quando `contagem(estado) >= 400`, senão "Você desistiu.".
- Com dicas usadas, depois do texto e antes de "Ler o artigo na Wikipédia": "Dicas usadas: 2 de 5 (+10 palpites)." e a lista das abertas.

### 8.3 Textos novos ou alterados (`textos.js`)

| Chave | Texto |
|---|---|
| `comoJogar` (item novo, o 5º) | "Nos dias com dicas, você pode pedir até 5, uma por vez, da mais vaga à mais específica. Cada dica soma 5 palpites à sua contagem." |
| `tabuleiro.palpites(contagem, dicas)` | "Palpites: 37 de 400" ou "Palpites: 47 de 400 (37 + 10 das dicas)" |
| `tabuleiro.dicasTitulo(n)` | "Dicas: 2 de 5" |
| `tabuleiro.pedirDica` | "Pedir dica (+5 palpites)" |
| `tabuleiro.dicasAcabaram` | "Você já abriu as 5 dicas." |
| `tabuleiro.dicaSemSaldo` | "Restam menos de 6 palpites: não cabe outra dica." |
| `avisos.dica(k, texto)` | "Dica 3 de 5: <texto>" |
| `erros.dica` | "Não deu para abrir a dica." |
| `fim.venceu(n, dicas)` | "Você revelou o título em 47 palpites, com 2 dicas!" |
| `fim.dicasUsadas(d)` | "Dicas usadas: 2 de 5 (+10 palpites)." |
| `compartilhar.venceu(n, dicas)` | "Revelei o título em 47 palpites, com 2 dicas" |
| `compartilhar.perdeu(dicas)` | "Não revelei o título (usei 2 dicas)" ou, sem dica, "Não revelei o título" |

O compartilhar conta as dicas pelas jogadas (`{ dica: true }`) e nunca leva o texto de uma dica. O resumo do hub (`meta.js`) não muda.

## 9. Testes

1. **Regras** (`src/jogos/tarja-preta/regras.test.mjs`):
   - `REGRAS.versao === 1`, `maxJogadas === 400`, `MAX_DICAS === 5`, `CUSTO_DICA === 5`, `estadoInicial()` com `dicas: 0`;
   - `lerJogada` aceita `{ dica: true }` e recusa as variações da seção 4.1;
   - dica soma 5 na contagem, não mexe nos palpites, `ultimaAcao: 'dica'`, abre sempre a próxima;
   - `sem_dicas` (conteúdo sem dicas, com 4 ou 6 dicas, com item que não é texto), `dicas_acabaram` (6ª) e `dica_sem_saldo` (contagem 395); com contagem 394 a dica entra (399), e o palpite seguinte encerra: vitória com 400 (faixa `13`) ou teto com 401;
   - vitória com dicas: `valor` = palpites + 5 × dicas, na faixa certa;
   - **propriedade, semente fixa:** 2.000 partidas sorteadas com dicas, palpites e desistência: todo vencedor tem `valor ≤ 400` e código diferente de `14`, nenhum registro passa de 400 jogadas, e `refazerPartida` dá o mesmo fim;
   - **compatibilidade:** uma cópia congelada da regra da 1.19.0 (`lerJogada` e `aplicar`, dentro do arquivo de teste) e a regra nova dão o mesmo fim e os mesmos palpites em 1.000 registros sorteados sem dica, inclusive com 400 palpites; os testes atuais continuam verdes;
   - **partida salva antes do deploy:** `gravarPartida` e `lerPartida` (com `armazenamento-falso.mjs`) de uma partida de versão 1 sem dica, refeita com `reproduzirPartida` sobre um conteúdo com dicas, dá o mesmo fim;
   - corpo no pior caso: o teste atual (400 palpites e token de 2.048, abaixo de 13 KB) e um novo com 375 palpites e 5 dicas (12.290 bytes).
2. **Compartilhar e textos** (`compartilhar.test.mjs`): sem dica, as linhas de hoje; com 1 e 2 dicas, singular e plural, na vitória e na derrota; nenhuma palavra do título, do texto nem das dicas no texto.
3. **Servidor** (`api/_testes/tarja-preta.test.mjs`):
   - `validarFila`: dia sem `dicas` passa; 4, 6, item que não é texto, 9 e 101 caracteres, quebra de linha, `<b>`, emoji, `https://`, `www.`, domínio, espaço duplo, dicas iguais e palavra do título (com acento e maiúscula diferentes) são recusados; palavra comum do título na dica passa; as mensagens começam por `dia N:` e não trazem o texto;
   - `paraOAparelho`: 5 chaves sem dicas, 6 com (`dicas` no fim, cópia); com 5 dicas de 100 caracteres continua abaixo de 3 KB com gzip no exemplo e abaixo de 100 KB no gigante;
   - o exemplo tem dias com e sem dicas e passa no `validarFila`;
   - pelo handler, em ensaio: `GET desafio` de dia com dicas traz `dicas`, de dia sem dicas não; vitória com 2 dicas dá 200 com `valor` certo; `{ dica: true }` em dia sem dicas, 6 dicas e dica com contagem 395 dão 400 `resultado_invalido` com 0 comandos; 375 palpites de 24 letras e 5 dicas com token de 2.048 dão 200;
   - o log do servidor não traz texto de dica.
4. **Gancho** (`scripts/jogos/tarja-preta/fila.test.mjs`, CSV temporário e conteúdo inventado):
   - CSV sem as colunas novas continua lido; cada erro de célula de dica cita linha e coluna e nunca o valor;
   - `DICAS_DESDE = null`: nenhuma dica na fila; com data: dias antes dela sem dicas (com aviso se o CSV tiver), dias a partir dela com dicas; modo final exige as 5 e `dicas_revisadas=sim`; `--rascunho` só avisa;
   - palavra do título na dica é erro; palavra parecida e cópia de 4 palavras do trecho são aviso; reserva sem dicas é aviso;
   - **dia publicado:** fila gerada sem dicas e regenerada com `DICAS_DESDE` amanhã passa na proteção da base; com `DICAS_DESDE` hoje ou antes, é recusada ("dia(s) já publicado(s) mudaram"); dia sem dicas sai com o mesmo JSON de antes;
   - `--conferir` sem chave grava o relatório (dias, reservas e dicas) e o terminal não traz nenhum texto de dica, título nem trecho; não grava a fila;
   - `--verificar` registra o intervalo dos dias com dicas sem conteúdo e acusa dia futuro sem dica.
5. **Suíte inteira:** `npm run lint`, `npx tsc -p tsconfig.app.json --noEmit`, `npm test` e `npm run build`.
6. **Manual** (`vercel dev` sem a chave, que serve o exemplo em ensaio; mudar a data do sistema ou o `deps` do teste para cair num dia com e num sem dicas): 360, 390 e 1280 px; abrir as 5 dicas; botão some e o foco vai para a última; partida começada antes (localStorage de uma partida de versão 1) é retomada; NVDA e TalkBack leem "Dica 3 de 5: …"; temas claro e escuro. Na staging (fila real), só a partir de `DICAS_DESDE`.

## 10. Tarefas

| Id | Agente | O quê (arquivos) | Pronto quando | Depende |
|---|---|---|---|---|
| T1 | `hdl:implementador` | Regras: `src/jogos/tarja-preta/regras.js` e `regras.test.mjs` (seção 4 e testes 9.1) | Testes 9.1 verdes; `versao` 1 e `maxJogadas` 400; testes de hoje sem mudança de expectativa, salvo o `estadoInicial` | — |
| T2 | `hdl:implementador` (servidor) | `api/_lib/jogos/tarja-preta/validar-fila.js` (`conferirDicas`, `validarFila`, `paraOAparelho`), `fila.exemplo.js` (dicas inventadas) e `api/_testes/tarja-preta.test.mjs` | Testes 9.3 verdes | T1 (constantes) |
| T3 | `hdl:implementador` (scripts) | `scripts/jogos/tarja-preta/csv.mjs`, `fila.mjs` (`DICAS_DESDE = null`, colunas, `validarLinhas`, `montarDia`, relatório, `--conferir`, `conferirPublicada`) e `fila.test.mjs` | Testes 9.4 verdes; nenhum arquivo fora de `scripts/jogos/tarja-preta/` | `conferirDicas` de T2 |
| T4 | `hdl:implementador` (cliente) | `src/jogos/tarja-preta/Jogo.tsx`, `textos.js`, `compartilhar.js`, `compartilhar.test.mjs` e `tarja-preta.css` (seção 8) | Testes 9.2 verdes; tela da seção 8 em 360, 390 e 1280 px; `tsc` e `lint` limpos | T1. **Paralela** a T2 e T3. Sem confirmação (TPD-Q1) |
| T5 | `hdl:redator` | `docs/jogos/tarja-preta/README.md` (status, comandos, `--conferir`, seção 7), `api.yaml` (1.1.0: `dicas` e `{ dica: true }`), `curadoria.md` (colunas, `DICAS_DESDE`, critério 6.4, revisores), `telas.md` (seção 8), `PLANO.md` (seção 15 que aponta para este plano) e `docs/jogos/adr-009-tarja-preta.md` (seção "Dicas (2026-12-13)" com TPD-03, TPD-05, TPD-07 e TPD-09) | Sem conteúdo real; links conferidos | Rascunho em paralelo; final depois de T1 a T4 |
| T6 | Curadoria: quem orquestra escreve, mais 2 revisores | Preencher `dica1` a `dica5` (e `dicas_revisadas=nao`) nos dias que ainda não foram ao ar e nas reservas, em `scripts/jogos/tarja-preta/dados/fila.csv` da worktree; rodar `--conferir --dicas-desde=<amanhã>`; revisão dupla (6.4); marcar `sim` | `--conferir` com 0 erro e 0 aviso de dica; os relatórios dos agentes só com contagens e números de linha; o CSV final copiado para `scripts/jogos/tarja-preta/dados/` da pasta principal (conferindo antes que o de lá não mudou) e o dev avisado de atualizar a cópia fora do repositório | T3. **Paralela** a T4 e T5 |
| T7 | `hdl:testador` | Testes 9.5 e 9.6; partida antiga retomada; corpo e `GET desafio` medidos | Tudo verde, com os números anotados no PR | T1 a T4 |
| T8 | `hdl:revisor`, depois `hdl:seguranca` | Revisão do diff: regras no servidor, recusa das dicas impossíveis, renderização como texto, nada de dica em log, mensagens sem valor. Segurança também roda um script local que conta quantas dicas do CSV aparecem no `git diff` e nos commits da branch (só a contagem; precisa dar 0) | Aprovado, com a contagem 0 | T7 (e T6 para a conferência do diff) |
| T9 | Dev (PR de release) | Seção 7: `DICAS_DESDE`, fila final com a chave, `--verificar`, bump `1.20.0` em `package.json` e `package-lock.json`, PRs para a `staging` e para a `main` no mesmo dia | `--verificar` com "Dicas: do dia N (D + 1) …" e 0 problema | T6, T8 e a TPD-Q2 (opção 1) |

Paralelo: T2 e T4 depois de T1; T3 depois de T2; T5 (rascunho) e T6 junto com T4. Nenhum agente faz push, merge nem deploy.

## 11. Riscos

| Risco | Impacto | Como reduzir |
|---|---|---|
| O merge na `main` atrasa e um dia que já foi ao ar ganha dicas | Só quem jogar depois do deploy pode usar dica nesse dia; ninguém perde partida | `DICAS_DESDE` = dia seguinte ao merge, regra de gerar de novo se atrasar (seção 7) e o `--verificar` antes do merge |
| Voltar a produção para a 1.19.0 num dia em que alguém usou dica | A partida dessa pessoa é descartada no aparelho e o envio é recusado | Não voltar versão em dia com dicas. Se for preciso, preferir `JOGOS_PAUSADOS=tarja-preta` até o dia seguinte |
| A dica entrega o título (sinônimo, tradução, gentílico) | Partida trivial | Erro na forma exata, aviso na parecida, critério 6.4 e dois revisores |
| A dica tem fato errado ou contradiz o trecho | Credibilidade | Revisores conferem na revisão congelada em `artigos.json` |
| Dica vaza em PR, commit, saída de script ou relatório de agente | Spoiler para o dev e o público | Mensagens sem valor, testes do terminal, contagem de segurança no diff (T8) |
| `validarFila` mais rígido derruba o jogo inteiro se a fila tiver uma dica ruim | Jogo indisponível | O gancho roda o mesmo `validarFila` antes de gravar; `--verificar` no release; testes |
| CSV com as dicas fica só na worktree e se perde | Não dá para estender a fila mantendo as dicas dos dias publicados | Cópia para a pasta principal e para o backup do dev (T6) |
| "Como jogar" fala de dicas em dia sem dica (transição) | Pequena confusão | Texto "Nos dias com dicas…"; o bloco não aparece sem dicas |
| Comunidade mistura quem usou e quem não usou dica | Faixas com perfis diferentes | É a regra do dev (a dica só custa palpites) |
| Partida aberta em duas abas, uma com o JS antigo | A última aba a gravar vence | Comportamento que já existe; sem ação |

## 12. Dúvidas para o dev

Só as que mudam o que será construído. A recomendada vem primeiro; o plano segue com ela até a resposta.

**TPD-Q1. Confirmação antes de abrir a dica**
1. **Sem confirmação (recomendada):** o botão já diz "+5 palpites", como no Termômetro, e fica longe do campo de palpite.
2. Confirmação a cada dica ("Abrir a dica 3 soma 5 palpites", com "Abrir a dica" e "Cancelar"), como no "Desistir".
3. Confirmação só na primeira dica do dia.

**TPD-Q2. Quando a fila com as dicas é gerada**
1. **No PR de release 1.20.0, no dia do merge na `main`, com `DICAS_DESDE` no dia seguinte (recomendada):** o PR desta branch leva só código, documentos e exemplo, com `DICAS_DESDE = null`, e não muda nada em produção sozinho. Não há risco de o merge atrasar depois de a data ser gravada.
2. Neste PR, com `DICAS_DESDE` no dia seguinte ao merge previsto. O release fica mais simples, mas, se o merge atrasar, é preciso gerar de novo antes.

**Respostas do dev (2026-12-13)**
- **TPD-Q1:** sem confirmação.
- **TPD-Q2:** opção 1. A fila com dicas é gerada só no PR de release 1.20.0, com `DICAS_DESDE` no dia seguinte ao merge; este PR vai com `DICAS_DESDE = null`.

**Decisões técnicas tomadas aqui** (o dev pode pedir mudança): teto de 400 na contagem, com dica só até 394 (TPD-03); `versao` continua 1 (TPD-05); forma e tamanho da dica (TPD-07); `DICAS_DESDE` (TPD-09); `--conferir` sem chave (TPD-11); textos da seção 8.3; só as dicas usadas no fim e nada no compartilhar quando não houve dica (TPD-14).

## 13. Cabe só nas pastas do Tarja Preta

**Sim.** O PR desta branch cria e edita só:

- `src/jogos/tarja-preta/` (`regras.js`, `Jogo.tsx`, `textos.js`, `compartilhar.js`, `tarja-preta.css` e testes);
- `api/_lib/jogos/tarja-preta/` (`validar-fila.js`, `fila.exemplo.js`);
- `scripts/jogos/tarja-preta/` (`csv.mjs`, `fila.mjs`, `fila.test.mjs`);
- `api/_testes/tarja-preta.test.mjs`;
- `docs/jogos/tarja-preta/` e `docs/jogos/adr-009-tarja-preta.md`.

A casca (`CascaDiaria`, `usePartidaLocal`, `refazerPartida`, `lerPartida`), o motor, a definição e a base das filas não mudam: `textoDaAcao`, `ehVitoria`, `conferirPublicada` e o `ctx.inicio` do `validarLinhas` já existem. O `comoJogar` da casca é estático, então o item novo vale para todos os dias ("Nos dias com dicas…"). O único arquivo comum é o do release (T9): `package.json` e `package-lock.json` com a 1.20.0, como em todo PR de release; `fila.gerada.js` e `DICAS_DESDE` são do jogo.

## 14. Versão

**Minor (1.20.0)** no PR de release: funcionalidade nova, compatível com as partidas e os registros de hoje. Este PR vai sem bump.
