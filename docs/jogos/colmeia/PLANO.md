# Plano — Colmeia

Planejamento de 2026-12-06 · branch `feature/jogo-colmeia`, a partir da `staging` com a 1.17.0 (D-29) · produto `site-hdl` · **sem bump de versão** (D-33) · base: [../diario/PLANO.md](../diario/PLANO.md) e [ADR-003](../adr-003-motor-desafio-diario.md) · ADR reservada: `adr-010-colmeia.md` (o PR escreve a partir das seções 2 a 4).

Decisões deste jogo: **CM-01**, **CM-02** e assim por diante. Dúvidas para o dev: **CM-Q1** a **CM-Q4** (seção 12).

**Sigilo (D-28):** não há fila. As letras e as palavras de cada dia saem da semente secreta do dia. O dicionário é público (fica no repositório), mas ele não revela nenhum dia: sem a chave, ninguém sabe quais 7 letras caem em qual data. Nenhum documento, teste, relatório de agente ou saída de script traz letras ou palavras de um dia real. Os testes usam só a semente de ensaio, que é pública. Este plano não traz exemplo de palavra.

## 1. Entendimento

A tela mostra 7 letras numa colmeia de hexágonos, uma delas no centro. A pessoa forma palavras de 4 letras ou mais usando só essas letras, sempre com a do centro; pode repetir letra. Só valem formas de dicionário (substantivo e adjetivo no masculino singular, verbo no infinitivo), sem nomes próprios, e acento não conta (é = e). Cada palavra dá pontos; a que usa as 7 letras é um **pangrama** e vale mais. A pontuação sobe por níveis. As letras e a lista do dia saem de um gerador versionado, a partir da semente secreta do dia (derivada de `JOGOS_CHAVE_FILAS`), e de um dicionário montado por script a partir de fontes com licença livre. A partida roda no aparelho; o servidor refaz a partida e guarda só o resultado final. Regra nova do dev: o jogo **estreia no dia em que chegar à `main`** (seção 4).

## 2. Dados e licença

### 2.1 Fontes escolhidas (conferidas em 2026-12-05 e 2026-12-06)

| Fonte | O que dá | Licença | Versão fixada | Endereço |
|---|---|---|---|---|
| **PortiLexicon-UD** (NILC/C4AI-USP; Lopes, Duran, Fernandes e Pardo, LREC 2022) | Léxico do português do Brasil no modelo Universal Dependencies: forma, **lema** e traços, um arquivo por classe (`NOUN.tsv`, `ADJ.tsv`, `VERB.tsv`). Não tem classe de nome próprio (PROPN). Marca estrangeirismos (`Foreign=Yes`) | **MIT**, "Copyright (c) 2023 Lucelene Lopes" (arquivo `LICENSE` do repositório) | commit `315e063da1f89c89e2097c6e72428ebefb9ab1d1` (2024-11-16) | https://github.com/LuceleneL/PortiLexicon-UD |
| **Vocabulário do NILC-Embeddings** (Hartmann et al., STIL 2017), arquivo `vocab.txt` do modelo word2vec skip-gram 300 | Ordem de frequência de 929.606 palavras num corpus de 1,39 bilhão de palavras (17 corpora do Brasil e de Portugal). Em minúsculas, com acento, números trocados por `0` | **CC BY 4.0** (metadado `license: cc-by-4.0` e texto do cartão do modelo) | revisão `6a0c2e7204cf769c46bc37d1f7dd0ad824602ff2` | https://huggingface.co/nilc-nlp/word2vec-skip-gram-300d |
| **`contemPalavrao`** de `api/_lib/moderacao.js` | Primeira camada da lista de bloqueio (palavrões, xingamentos e ofensas, com raízes) | Código do próprio site | o da `staging` | arquivo comum; o script só **importa**, não edita |

O léxico dá a forma de dicionário e a classe; o vocabulário do NILC dá a frequência. Só as palavras saem do léxico. A ordem do NILC é usada como filtro e não vai para o arquivo gerado.

### 2.2 Alternativas descartadas

| Fonte | Licença | Por que não |
|---|---|---|
| VERO (Hunspell pt-BR do LibreOffice) | LGPLv3 e MPL (README_pt_BR.txt do repositório do LibreOffice) | Não diz a classe da palavra. Tirar lemas de radical mais afixos pediria heurística, e nomes próprios só se separam pela maiúscula |
| Wikcionário (por exemplo, a extração do kaikki.org) | CC BY-SA 4.0 e GFDL | Tem classe e marcas úteis (vulgar, ofensivo), mas é compartilha-igual e muito maior para baixar. Fica como reserva se o léxico do NILC tiver buracos |
| Listas do IME-USP (`br-utf8.txt`, base do br.ispell) | CC BY (página de 2026-12-06) | Projeto parado em 2003: grafia anterior ao Acordo, formas flexionadas misturadas e nenhuma classe |
| MorphoBr (LR-POR) | Apache 2.0 | Serviria, mas o repositório tem cerca de 560 MB e o formato pede mais trabalho de conversão. O PortiLexicon-UD dá o mesmo com 80 MB |
| Frequências do wordfreq | dados CC BY-SA 4.0 | Compartilha-igual e biblioteca em Python; a ordem do NILC (CC BY 4.0) já basta |

### 2.3 O que as licenças pedem e onde o PR cumpre

| Licença | Pede | Onde |
|---|---|---|
| MIT (PortiLexicon-UD) | O aviso de copyright e de permissão em toda cópia ou parte substancial | No cabeçalho de `dicionario.gerado.js` (o dicionário fica no servidor e no repositório), em `docs/jogos/colmeia/README.md` e nos créditos da tela |
| CC BY 4.0 (NILC) | Crédito, link da licença e aviso de mudança | Créditos da tela e README: "frequência das palavras pelo vocabulário do NILC-Embeddings (Hartmann et al., 2017), CC BY 4.0, usado só para escolher palavras comuns" |

Não há compartilha-igual nem obrigação de abrir o código. O aparelho recebe só a lista do dia (dezenas de palavras), com o crédito na tela. Publicar o dicionário inteiro no repositório público é permitido pelas duas licenças.

**Ponto de atenção (para o dev, CM-Q4):** o PortiLexicon-UD foi feito a partir do Unitex-PB, que saiu sob a LGPLLR. O Unitex-PB também é do NILC, e os autores publicaram o léxico novo sob MIT. O plano segue a licença declarada no repositório.

### 2.4 Como o dicionário é montado (script, seção 8)

1. Lê `NOUN.tsv`, `ADJ.tsv` e `VERB.tsv` e junta os **lemas** (coluna 2). Descarta linhas com `Foreign=Yes`.
2. **Frequência do lema** = a melhor posição, no `vocab.txt` do NILC, entre todas as formas desse lema. Assim um verbo vale pela forma mais usada, e não só pelo infinitivo.
3. Mantém o lema que:
   - só tem letras minúsculas do português (sem hífen, apóstrofo, dígito nem maiúscula);
   - não tem grafia anterior ao Acordo de 1990: trema; acento no ditongo aberto de paroxítona (`éi` e `ói` seguidos de letra); `ôo`; `êem`; e a lista curta dos acentos diferenciais que caíram;
   - tem 4 letras ou mais na chave (passo 4);
   - não usa k, w nem y;
   - usa no máximo 7 letras distintas;
   - tem frequência até a posição **40.000** (CM-02); particípio que só aparece como adjetivo precisa ficar até a posição 24.000;
   - não está bloqueado: `contemPalavrao(lema).bloqueado`, `bloqueio.mjs` do jogo (seção 8) e o que os 2 revisores marcarem.
4. **Chave** = NFD, sem marcas (`\p{M}`), minúsculas. Ou seja: acento e cedilha não contam (é = e, ç = c). Lemas com a mesma chave viram uma entrada só, e a forma mostrada é a mais frequente e, no empate, a de menos diacríticos. (Mudou na revisão do dicionário, em 2026-12-13: com "menos diacríticos primeiro", palavras comuns apareciam sem o acento por dividirem a chave com uma rara. A grafia anterior ao Acordo já sai por filtro antes.)
5. Soma `acrescimos.mjs` (formas de dicionário que o léxico guarda de outro jeito, como substantivos usados só no plural), cada uma com justificativa.
6. Marca como **pangrama escolhível** a palavra com exatamente 7 letras distintas e frequência até a posição 20.000.
7. Grava `api/_lib/jogos/colmeia/dicionario.gerado.js` (formato na seção 7.1). O terminal mostra só contagens por filtro.

### 2.5 Medidas do protótipo (2026-12-05, dados reais, no scratchpad do arquiteto)

| Medida | Valor |
|---|---|
| Lemas do léxico, sem estrangeirismo | 76.290 (adjetivo 35.518, substantivo 33.234, verbo 14.367) |
| Descartes por forma | 48 por caractere, 66 por grafia antiga, 288 curtos, 290 com k, w ou y |
| Chaves com frequência até 40.000 | 14.368 |
| Com até 7 letras distintas (o dicionário) | **10.557** |
| Pangramas / pangramas escolhíveis | 2.944 / 1.771 |
| Tamanho do módulo (só as palavras) | **86 KB**, cerca de 31 KB em gzip |
| Primeira carga no Node 24 (ler, normalizar e montar as máscaras) | 9,5 ms |
| Geração de um dia (365 sementes) | mediana 0,06 ms, p99 0,55 ms, máximo 0,97 ms; no máximo 11 tentativas |
| Palavras por dia (com o filtro de 20 a 70) | mediana 43, p10 24, p90 61; 365 de 365 dias aceitos |
| Pontuação máxima do dia | mediana ~208 |
| Sem o filtro de 20 a 70 | 49% dos sorteios cabem na faixa |

Outros cortes medidos: 25.000 dá 7.795 palavras e mediana de 40 por dia; 60.000 dá 13.361 e mediana de 45, com mais palavras raras. A estimativa da base (§12: "0,5 a 2 MB, carregado por `import()`") fica superada: são 86 KB.

### 2.6 O que vai ao aparelho e o risco aceito

O aparelho recebe só o dia: as 7 letras, a central e a **lista do dia em claro**, com menos de 1 KB. O dicionário inteiro nunca vai ao aparelho. Quem abrir a resposta da API vê as palavras de hoje: é o risco R5 da base, aceito pelo dev. A lista em claro também serve para a revelação no fim (as palavras que faltaram). Dias futuros nunca saem do servidor.

## 3. Decisões

| # | Decisão | Origem | Por quê |
|---|---|---|---|
| CM-01 | **Fontes:** PortiLexicon-UD (MIT) para as palavras e a classe; ordem do `vocab.txt` do NILC (CC BY 4.0) para a frequência; versões fixadas (seção 2.1) | Dev ("licença livre") + arquiteto | Lema e classe prontos, sem nome próprio, licenças sem compartilha-igual |
| CM-02 | **Corte de frequência 40.000** (forma mais usada do lema); pangrama escolhível até 20.000 | Arquiteto (medido, seção 2.5) | Cerca de 43 palavras por dia, quase todas conhecidas. O pangrama do dia é sempre uma palavra comum |
| CM-03 | **Chave sem acento e sem cedilha** (NFD sem marcas): é = e e ç = c. As 7 letras aparecem sem acento | Dev ("acento não conta") + arquiteto (cedilha) | A cedilha é sinal diacrítico. Com ela, a letra ç teria de entrar na colmeia como letra própria |
| CM-04 | **Sem k, w e y**, nem nas letras nem nas palavras | Arquiteto | Quase só aparecem em estrangeirismos |
| CM-05 | **Dicionário no servidor por `import` estático** de `dicionario.gerado.js` (86 KB), lido e preparado na primeira geração e guardado em memória. Nada de `import()`: o `gerar` da base é síncrono (`conteudo.js` usa o retorno direto) | Arquiteto (medido) | Custa uns 10 ms uma vez por instância. Não pede ajuste de base |
| CM-06 | **Gerador v1** (seção 7.2): pangrama escolhível sorteado, letra central sorteada entre as 7, aceita o dia com **20 a 70 palavras**; até 300 tentativas | Base §12 + arquiteto | 365 de 365 dias aceitos em no máximo 11 tentativas |
| CM-07 | **Versão = dicionário + algoritmo.** Mudar qualquer um dos dois muda tabuleiros; vira `gerarV2` com `desde` num dia futuro. Ajustes de lista na v2 entram como remoções e acréscimos sobre o texto da v1, no mesmo arquivo | Base D-07 + arquiteto | Uma correção nunca muda o dia de hoje nem um dia já jogado. O SHA-256 do dicionário v1 fica congelado num teste |
| CM-08 | **O aparelho recebe `{ letras, centro, palavras }`**: as 7 letras em ordem alfabética, a central e as palavras do dia na forma mostrada (com acento), em ordem da chave | Arquiteto | As regras calculam chaves e pontos a partir disso; menos de 1 KB |
| CM-09 | **Pontos:** 1 ponto pela palavra de 4 letras; da 5ª em diante, 1 por letra; pangrama, mais 7. Letras contadas na chave | Arquiteto (padrão do gênero) | Regra curta, explicada em uma linha no "Como jogar" |
| CM-10 | **Níveis pelo percentual da pontuação máxima do dia**, com o valor `floor(100 × pontos ÷ máximo)`: Começando (0), Bom começo (2), Avançando (5), Bom (8), Firme (15), Muito bom (25), Ótimo (40), Incrível (50), Genial (70), Rainha (100) | Dev ("níveis por pontuação") + arquiteto (nomes e cortes) | O máximo muda a cada dia; o percentual compara dias diferentes. Os nomes podem mudar sem mexer nas regras, só no texto |
| CM-11 | **Jogada** = índice da palavra na lista do dia (inteiro) ou `{ "encerrar": true }`. Tentativa inválida (curta, letra fora, sem a central, fora da lista, repetida) não é jogada: o aparelho a avalia com a função pura `avaliarTentativa` e mostra a mensagem | Arquiteto | Registro pequeno (até 71 inteiros, menos de 300 bytes) e servidor sem texto livre |
| CM-12 | **Fim:** ao achar a última palavra (Rainha, fim automático) ou com "Encerrar o dia", que exige pelo menos 1 palavra e é **definitivo** (a base recusa jogada depois do fim). Encerramento automático da partida de ontem: CM-Q2 | Base §12 ("jogo sem fim natural") + arquiteto | A casca só mostra comunidade e compartilhar depois do fim |
| CM-13 | **`maxJogadas` = 71** (até 70 palavras e o encerramento) | Arquiteto | Teto de palavras do gerador (CM-06) mais 1 |
| CM-14 | **Comunidade em faixas do percentual** (`melhorMenor: false`), com os limites `[1, 4, 7, 14, 24, 39, 49, 69, 99]`: 10 faixas, uma por nível. `fim = { codigo: codigoDaFaixa(LIMITES, valor), valor }` | Arquiteto | Cada faixa é um nível; o gráfico vira "quantas pessoas chegaram a cada nível" e o percentil interpola dentro da faixa |
| CM-15 | **Estreia própria:** ver seção 4 e CM-Q1 | Dev (regra nova de 2026-12-06) | — |
| CM-16 | **Compartilhar** sem letras e sem palavras: nível, percentual, número de palavras e de pangramas, e uma barra de 10 casas | Arquiteto | As letras do dia já entregariam o desafio a quem não jogou |
| CM-17 | **Curadoria = revisão do dicionário inteiro** (público) por 2 agentes, não dos dias. A saída é `bloqueio.mjs` e `acrescimos.mjs`, versionados | Base D-28 + arquiteto | Os dias continuam secretos; o que precisa de olho humano é a lista |

## 4. Estreia própria (regra nova do dev: "cada jogo estreia no dia em que chegar à `main`")

**O que a base faz hoje com um jogo gerado.** `ESTREIA_DIARIOS` já é `2026-12-06`. Para jogo gerado, o motor decide o modo sem início próprio (`resolverConteudo` em `motor.js` passa `inicioDoModulo: null`, e `inicioDoModulo(def)` em `conteudo.js` devolve `null` para quem não tem fila). Então:

- em produção, a Colmeia entra no ar no deploy da `main` que a trouxer (o hub já mostra jogo pronto depois da estreia conjunta), mas o número conta de 06/12: se ela chegar à `main` em 20/12, estreia como **#15**;
- na `staging` (prévia), já é modo real: com a chave na Preview, mostra o tabuleiro real do dia desde o merge na `staging`, sem ensaio;
- na prévia da branch do jogo (sem chave, DEV3), responde "Indisponível"; o ensaio só funciona na máquina do dev **sem** a chave no `.env.local`.

**Sem ajuste de base não dá** para o jogo gerado ter número próprio nem ensaio antes da estreia. Há duas saídas (CM-Q1):

**(a) Recomendada: ajuste pequeno da base, em PR próprio de correção para a `staging` (D-29), antes do PR da Colmeia.** O jogo gerado ganha um início opcional, como o `inicio` do módulo de fila:

| Arquivo comum | Mudança exata |
|---|---|
| `api/_lib/jogos/diario/definicao.js` | Tipo `ConteudoGerado` ganha `inicio?: string \| null` (AAAA-MM-DD, dia de Brasília). `validarDefinicao` aceita `undefined`, `null` ou dia válido, e recusa o resto com a mensagem `conteudo.inicio deve ser null ou AAAA-MM-DD` |
| `api/_lib/jogos/diario/conteudo.js` | `inicioDoModulo(def)` passa a ser exportada e, para `tipo: 'gerado'`, devolve `def.conteudo.inicio` quando for dia válido (senão `null`). Na segunda chamada de `modoDoDia` dentro de `conteudoDoDia`, o início passa a ser `def.conteudo.tipo === 'fila' ? filaReal.inicio : inicioDoModulo(def)` (hoje é sempre `filaReal.inicio`, que é `null` no jogo gerado) |
| `api/_lib/jogos/diario/motor.js` | Em `resolverConteudo`, `modoDoDia({ …, inicioDoModulo: inicioDoModulo(def), … })` no lugar de `inicioDoModulo: null` (a chave do cache em memória continua `slug:modo:dia`) |
| `api/_testes/diario-conteudo.test.mjs` e `api/_testes/diario-motor.test.mjs` | Casos novos: gerado com início no futuro dá `antes` em produção e ensaio (semente de ensaio, selo) na prévia e na máquina do dev, **mesmo com a chave**; no dia do início dá real com número 1; gerado sem `inicio` (Coroas) continua igual |
| `docs/jogos/diario/PLANO.md` (D-08, nova linha D-34) e `docs/jogos/README.md` ("Estreia conjunta e modo ensaio" e item 5 do checklist) | Registrar a regra "cada jogo novo estreia no dia em que chega à `main`" e o `inicio` dos dois tipos de conteúdo |

Com o ajuste, o fluxo da Colmeia fica:

1. O PR do jogo grava `inicio: '2099-01-01'` em `api/_lib/jogos/colmeia/jogo.js`, um marcador de "ainda sem estreia". Na prévia da branch e na `staging`, a Colmeia fica em **ensaio** (semente pública, selo "Ensaio"), mesmo com a chave. Ninguém vê tabuleiro real antes da estreia.
2. O PR de release (`staging` → `main`) troca o marcador pela data do merge (dia de Brasília). O número é **#1 no dia da `main`**.
3. Se a release atrasar, basta trocar a data no mesmo PR. Antes do início não há dia publicado, então nada se perde. Depois do início, a data não muda mais.

O hub continua igual (`visibilidade.js` olha só a estreia conjunta). Se o merge acontecer antes da data gravada, a produção mostra o cartão e a tela "Estreia em DD/MM" até o dia, um efeito pequeno e aceitável. Recomenda-se fazer o merge de manhã, para o #1 ter o dia inteiro.

**(b) Sem ajuste de base.** A Colmeia estreia no dia do merge na `main`, mas com o número contado de 06/12, e a `staging` mostra o tabuleiro real do dia desde o merge nela. Os tabuleiros de dias em que o jogo ainda não estava na produção nunca vão ao ar, então o dev não estraga nenhum dia de produção ao testar a `staging`. Mesmo assim, ele vê conteúdo real antes da estreia.

O campo `inicio` em `jogo.js` é inofensivo na base atual (`validarDefinicao` ignora campo a mais). Por isso o PR da Colmeia pode trazê-lo mesmo que o ajuste chegue depois, desde que o ajuste entre na `staging` **antes** do PR de release.

## 5. Impacto

| Área | O que muda |
|---|---|
| Dados | Redis da base: `{prefixo}:cm:r:{dia}:{sid}` e `{prefixo}:cm:c:{dia}`, com até 10 campos (`0` a `9`). No aparelho: `hdl-jogos:cm:partida`, `:historico`, `:como-jogar` e, se a CM-Q2 for aprovada, `hdl-jogos:cm:dia` (o conteúdo do dia, menos de 1 KB, para encerrar a partida de ontem) |
| Contratos | Nenhum contrato comum muda com a opção (b) da CM-Q1. Com a (a), o tipo `ConteudoGerado` ganha `inicio` (seção 4), em PR de base. `conteudo` e `jogadas` vão em `docs/jogos/colmeia/api.yaml` |
| Segurança | Semente real só com `JOGOS_CHAVE_FILAS` (rótulo `hdl-jogos:semente:colmeia:<real\|ensaio>:v1`). Nada de letras nem palavras em log. A lista de hoje é pública por decisão do dev (R5) |
| Servidor | +86 KB na função única (import estático), carga de ~10 ms na primeira geração da instância; geração de um dia abaixo de 1 ms |
| Licença | Avisos MIT e CC BY 4.0 (seção 2.3) |
| Outros produtos | Nenhum. A meta continua: até 4 comandos do Redis por partida |

## 6. Regras puras — `src/jogos/colmeia/`

### 6.1 `letras.js` (puro, ES2020; usado pelas regras, pelo gerador, pelo script e pela tela)

- `chaveDe(texto)`: NFD, sem `\p{M}`, minúsculas, sem espaços nas pontas.
- `mascaraDe(chave)`: 26 bits, um por letra.
- `pontosDe(chave, mascaraDoDia)`: CM-09.
- `LETRAS_PROIBIDAS = 'kwy'`.

### 6.2 `regras.js`

Exporta `REGRAS` (`versao: 1`), `MAX_PALAVRAS = 70`, `LIMITES`, `NIVEIS` (nome e percentual mínimo), `nivelDe(valor)`, `indiceDoConteudo(conteudo)` (num `WeakMap`: chaves, pontos de cada palavra, máximo, pangramas e mapa chave → índice) e `avaliarTentativa(texto, conteudo, estado)`. Importa `codigoDaFaixa` de `../diario/comunidade.js`.

- **Conteúdo válido:** `letras` com 7 letras distintas de a a z, fora `kwy`, em ordem; `centro` dentro de `letras`; `palavras` com 1 a 70 textos de chaves distintas, cada uma com 4 letras ou mais, só com letras do dia, com a central, e pelo menos 1 pangrama. Conteúdo inválido faz `lerJogada` devolver `null`.
- **`estadoInicial()`**: `{ achadas: [] }`.
- **`lerJogada(bruta, conteudo)`**: inteiro de 0 a `palavras.length − 1` vira `{ i }`; objeto exatamente `{ encerrar: true }` vira `{ encerrar: true }`; o resto devolve `null`.
- **`aplicar(estado, jogada, conteudo)`**:

| Caso | Resultado |
|---|---|
| `i` já está em `achadas` | `{ ok: false, codigo: 'repetida' }` |
| `encerrar` sem nenhuma palavra | `{ ok: false, codigo: 'vazia' }` |
| `encerrar` | `fim = { codigo: codigoDaFaixa(LIMITES, v), valor: v }`, com `v = floor(100 × pontos ÷ máximo)`; `ultimaAcao: 'encerrou'` |
| `i` nova e era a última que faltava | `fim` com `valor: 100` (Rainha); `ultimaAcao: 'rainha'` |
| `i` nova | `ultimaAcao: 'pangrama'` ou `'achou'` |

- **`avaliarTentativa`** (só na tela, nunca nas regras do servidor): devolve `{ i }` ou um destes códigos, nesta ordem: `curta` (menos de 4 letras), `letra_fora`, `sem_centro`, `nao_esta` (as letras servem, mas a palavra não está na lista de hoje) e `repetida`.
- **`maxJogadas`**: 71.
- **O servidor recusa** (400 `resultado_invalido`): índice fora da lista ou repetido, encerramento sem palavra, jogada depois do fim, mais de 71 jogadas e registro sem fim.

## 7. Gerador e servidor — `api/_lib/jogos/colmeia/`

### 7.1 `dicionario.gerado.js` (escrito só pelo script)

```js
// Gerado por npm run jogos:fila -- colmeia --atualizar-dicionario. Não edite à mão.
// Palavras: PortiLexicon-UD (Lopes et al., 2022), licença MIT — Copyright (c) 2023 Lucelene Lopes. <texto MIT completo>
// Frequência (só para filtrar): vocabulário do NILC-Embeddings (Hartmann et al., 2017), CC BY 4.0.
// Fontes fixadas: <commit do PortiLexicon-UD>, <revisão do modelo>, SHA-256 dos arquivos baixados.
export const DICIONARIO_V1 = Object.freeze({ versao: 1, total: <n>, sha256: '<do texto>', texto: '<uma palavra por linha>' });
```

Cada linha é a forma mostrada; um `*` no começo marca o pangrama escolhível. As linhas seguem a ordem da chave.

### 7.2 `gerador.js` — `gerarV1(semente, { dia })`

1. Na primeira chamada, monta e guarda em memória: chave, forma mostrada, máscara e a lista de pangramas escolhíveis.
2. `a = criarAleatorio(semente)` (da base).
3. Até 300 tentativas:
   1. `p` = pangrama escolhível em `a.inteiro(n)`;
   2. `centro` = uma das 7 letras de `p`, por `a.inteiro(7)`;
   3. `validas` = palavras com máscara contida na de `p` e com a central, em ordem de chave;
   4. aceita se houver de 20 a 70 palavras.
4. Devolve `{ versao: 1, letras, centro, palavras }`. Se esgotar as tentativas, lança erro, e o motor responde `indisponivel` (nunca aconteceu em 365 dias de ensaio).
5. Determinismo: nada de `Math.random`, relógio, `localeCompare` ou ordem de chaves de objeto. Ordenação por comparação simples de textos.

### 7.3 `jogo.js`

```js
export default {
  slug: 'colmeia',
  regras: REGRAS,
  conteudo: { tipo: 'gerado', inicio: '2099-01-01' /* CM-Q1 (a); o PR de release troca pela data da main */, versoes: [{ desde: null, gerar: gerarV1 }] },
  paraOAparelho: (d) => ({ letras: d.letras, centro: d.centro, palavras: d.palavras }),
  comunidade: { tipo: 'faixas', limites: LIMITES, melhorMenor: false },
};
```

Não executa nada no topo do módulo além de montar o objeto. O dicionário é preparado dentro de `gerarV1`. Sem `limiteCorpo`: o registro tem menos de 300 bytes.

### 7.4 Ensaio

Sem fila nem exemplo. O ensaio usa a semente de ensaio da base, com `ensaio.conteudo: 'gerado'` e `filaReal: 'nao_se_aplica'`. Com a CM-Q1 (a), ele vale até o início do jogo em qualquer ambiente fora da produção.

## 8. Script e curadoria — `scripts/jogos/colmeia/`

`fila.mjs` exporta `executar(argv, deps)` (pelo despachante `npm run jogos:fila -- colmeia`). Não há fila; sem opção, mostra o uso e sai com 1.

| Opção | O que faz | O que aparece no terminal |
|---|---|---|
| `--atualizar-dicionario` | Baixa as fontes fixadas para `fontes/` (fora do git): `NOUN.tsv`, `ADJ.tsv` e `VERB.tsv` do PortiLexicon-UD (~80 MB) e o `vocab.txt` do NILC (9,2 MB). Usa `User-Agent` genérico, tempo limite de 120 s por arquivo, só `https` e teto de 150 MB. Monta o dicionário (seção 2.4) e grava `dicionario.gerado.js`. Recusa trocar o v1 depois que ele foi publicado (SHA-256 diferente do congelado no teste): aí se cria a v2 (CM-07) | Contagens por filtro e o total |
| `--sem-baixar` | Junto com a de cima: usa o que já está em `fontes/` | — |
| `--revisao` | Grava `dados/revisao.csv` (forma, classe, posição de frequência, pangrama) para os 2 revisores | Só o caminho e o total |
| `--medir` | Gera 365 dias com a semente de ensaio | Tempos e contagens (palavras, pontos, tentativas) |
| `--verificar` | Gera os próximos 30 dias com a **semente real** (precisa da chave) | Só "30 dias ok", as faixas de contagem e o maior tempo; nunca letras nem palavras |

- **`bloqueio.mjs`** (versionado): chaves bloqueadas, além de `contemPalavrao`. Começa com ofensas, termos sexuais, preconceito e temas pesados.
- **`acrescimos.mjs`** (versionado): `{ forma, motivo }`.
- **Curadoria** (`docs/jogos/colmeia/curadoria.md`): 2 agentes leem o dicionário inteiro (cerca de 10,5 mil palavras, em blocos) e marcam:
  - ofensivo ou vulgar; sexual; preconceito; tema pesado (violência, doença grave, morte);
  - nome próprio, sigla ou abreviação que escapou;
  - palavra só de Portugal, arcaica ou rara demais;
  - grafia antiga, estrangeirismo e forma flexionada que escapou.
  
  A marcação de um revisor só entra com a concordância do outro. Como o dicionário é público, revisar não revela nenhum dia.

## 9. Telas — `src/jogos/colmeia/Jogo.tsx` sobre a `CascaDiaria`

CSS em `colmeia.css`, com o prefixo `cm-`. Peças puras em `letras.js`, `regras.js` e `tela.js` (embaralhar a ordem das 6 letras de fora, montar a palavra digitada, formatar pontos).

**Tabuleiro:**

- Colmeia de 7 hexágonos. A central tem outra cor **e** borda dupla e o rótulo acessível "letra central". Cada hexágono é um `<button>` com `aria-label` "Letra E" (ou "Letra central A") e pelo menos 64 px a 360 px.
- Acima, a palavra sendo montada (`aria-live="off"`; o leitor de tela ouve a letra pelo botão).
- Botões "Apagar", "Embaralhar" (só muda a ordem na tela; sem animação com `prefers-reduced-motion`) e "Enviar", com 44 px ou mais.
- Teclado físico: letras, Backspace, Enter e Espaço (embaralha). Letra fora da colmeia é ignorada, com o aviso "Use só as letras da colmeia".
- Barra de progresso com o nível atual, os pontos ("38 pontos") e a marca do próximo nível ("faltam 12 para Muito bom"), com texto além da cor.
- "Palavras achadas: N" e a lista em ordem alfabética, recolhida a 360 px ("Ver as N palavras").
- Botão "Encerrar o dia", que aparece depois da 1ª palavra e abre a confirmação: "Encerrar a partida de hoje? Você não vai poder achar mais palavras hoje, e sua pontuação vai para a comunidade." Botões "Encerrar" e "Continuar jogando".

**Mensagens** (status com `aria-live="polite"`):

| Código | Texto |
|---|---|
| `curta` | "Use pelo menos 4 letras." |
| `letra_fora` | "Use só as letras da colmeia." |
| `sem_centro` | "Use a letra central (X)." |
| `nao_esta` | "Essa palavra não está na lista de hoje." |
| `repetida` | "Você já achou essa palavra." |
| achou | "Boa! +N pontos." |
| pangrama | "Pangrama! +N pontos." |
| novo nível | "Você chegou ao nível <Nível>." |

**Fim** (`fim(ctx)`):

- "Nível <Nível>" e "N de M pontos (P%)".
- "Você achou N de M palavras" e "Pangramas: n de m".
- A lista do dia, com marca de achada ("✓ achou") e o resto ("não achou"); pangrama com ★ e a palavra "pangrama" no texto.

**Textos:**

- Resumo no hub: "Forme palavras com as 7 letras da colmeia, sempre com a do centro."
- "Como jogar":
  1. "Forme palavras de 4 letras ou mais com as letras da colmeia. A letra do centro entra em todas, e as letras podem se repetir."
  2. "Valem palavras de dicionário: substantivo e adjetivo no masculino singular e verbo no infinitivo. Nomes próprios não valem."
  3. "Acento e cedilha não contam: digite sem eles, se quiser."
  4. "Palavra de 4 letras vale 1 ponto; maior, 1 por letra. O pangrama usa as 7 letras e vale 7 a mais."
  5. "Quando quiser, encerre o dia para ver como foi a comunidade."
- `textoDaAcao`: as mensagens de "achou", "pangrama", "encerrou" e "rainha".
- `ehVitoria`: CM-Q2 e CM-Q3 (recomendado: todo fim, que sempre tem pelo menos 1 palavra).
- `rotuloDaFatia`: os nomes dos níveis.
- `creditos`: "Palavras do PortiLexicon-UD (NILC/C4AI-USP, licença MIT). Palavras comuns escolhidas pela frequência do NILC-Embeddings (CC BY 4.0). Letras e lista geradas por algoritmo para o dia." Com links para as duas licenças.

**Compartilhar** (`compartilhar.js`): "Nível Ótimo · 45%", "28 palavras · 1 pangrama ★" e a barra "🟨🟨🟨🟨🟨🟨🟨⬜⬜⬜" (uma casa por nível alcançado). Sem letras e sem palavras.

**360 px:** colmeia com uns 220 px de largura; botões em uma linha; a lista recolhida; nada rola na horizontal.

**Encerrar a partida de ontem** (só se a CM-Q2 for aprovada): `src/jogos/colmeia/fechar-ontem.js`, chamado no `Jogo.tsx` antes de montar a casca e de novo na virada.

1. Lê `hdl-jogos:cm:dia`, que guarda o dia, o número e o conteúdo.
2. Lê a partida de ontem com `lerPartida(sigla, ontem, REGRAS.versao)` (exportada por `partida-local.js`).
3. Se ela não terminou e tem pelo menos 1 palavra, acrescenta `{ encerrar: true }`, refaz com `reproduzirPartida` e grava com `gravarPartida`, com envio `pendente`.
4. Registra o dia na sequência com `registrarResultado` e `gravarHistorico` (de `sequencia.js`).

A casca, sem mudança nenhuma, move essa partida para os pendentes (`rotacionarPartida`) e a envia na abertura (`reenviarPendenteAnterior`, só se o aparelho já passou pelo Turnstile). Usa só funções exportadas pela base, sem editar arquivo comum.

## 10. Tarefas

| Id | Agente | O quê | Pronto quando | Depende |
|---|---|---|---|---|
| T0 | `hdl:implementador` (servidor), PR de base próprio | Ajuste da seção 4, opção (a) | Testes novos e antigos verdes; Coroas igual | CM-Q1 = (a). **Paralela** a T1 e T2 |
| T1 | `hdl:implementador` | `letras.js` e `regras.js` com os testes | Seção 11.1 | — |
| T2 | `hdl:implementador` (scripts) | `fila.mjs` com `--atualizar-dicionario`, `--sem-baixar` e `--revisao`; `bloqueio.mjs` e `acrescimos.mjs` iniciais; gerar `dicionario.gerado.js` | Seção 11.2; o terminal mostra só contagens | T1 (`chaveDe`). **Paralela** a T3 e T4 |
| T3 | `hdl:implementador` (servidor) | `gerador.js`, `jogo.js` e `api/_testes/colmeia.test.mjs` | Seção 11.3 | T1; usa o dicionário de T2 (pode começar com um de teste) |
| T4 | `hdl:implementador` (cliente) | `Jogo.tsx`, `tela.js`, `textos.js`, `compartilhar.js`, `colmeia.css` e, com a CM-Q2, `fechar-ontem.js` com teste | Seção 9 em 360, 390 e 1280 px, teclado e leitor de tela | T1. **Paralela** a T3 |
| T5 | Curadoria (quem orquestra, mais 2 revisores) | Revisão do dicionário (`--revisao`), `bloqueio.mjs` e `acrescimos.mjs`; gerar o dicionário final | Dicionário final com os 2 de acordo | T2 |
| T6 | `hdl:implementador` (scripts) | `--medir` e `--verificar` | A saída não traz letra nem palavra | T3 e T5 |
| T7 | `hdl:implementador` | `meta.js` (resumo e `pronto: true`) junto com `REGRAS` e a definição | Teste de consistência verde | T3 e T4 |
| T8 | `hdl:redator` | README, `api.yaml`, `curadoria.md`, `telas.md` e `adr-010-colmeia.md` (fontes, licenças, algoritmo, versões, estreia própria) | Sem conteúdo de dia | T3. **Paralela** a T5 |
| T9 | `hdl:testador`, depois `hdl:revisor` e `hdl:seguranca` | Seção 13 da base, passos 6 e 7, e a revisão (determinismo, semente, licença, nada de dia em log) | Tudo verde | T1 a T8 |

## 11. Testes

1. **Regras** (`src/jogos/colmeia/regras.test.mjs`):
   - chave sem acento e sem cedilha; máscara; pontos de 4 letras, 5 ou mais e pangrama;
   - `avaliarTentativa` com cada código, na ordem da seção 6.2;
   - repetida recusada; encerrar sem palavra recusado; Rainha automática; percentual e faixa nas bordas (1/4/7/…/99/100) e `nivelDe` igual à faixa;
   - 300 partidas legais sorteadas (semente fixa) aceitas por `refazerPartida` com o mesmo fim; recusa índice fora, jogada depois do fim, 72 jogadas e registro sem fim;
   - conteúdo inválido faz `lerJogada` devolver `null`.
2. **Script**, com arquivos falsos pequenos: cada filtro da seção 2.4 (grafia antiga, k/w/y, mais de 7 letras, frequência, particípio, bloqueio, colisão de chave), `acrescimos`, recusa de trocar o v1 publicado e nenhuma palavra no terminal.
3. **Gerador** (semente de ensaio e sementes fixas de 32 bytes):
   - a mesma semente dá o mesmo dia em duas chamadas e em processos diferentes;
   - **valores congelados:** SHA-256 do texto do dicionário v1 e do dia gerado para 8 sementes fixas;
   - 365 dias de ensaio: de 20 a 70 palavras, todas com a central e só as letras do dia, pelo menos 1 pangrama, nada bloqueado;
   - tempo: p99 até 50 ms e máximo até 200 ms, contando a primeira carga;
   - versões: com uma v2 de teste com `desde` amanhã, o dia de hoje não muda;
   - `paraOAparelho` traz só `letras`, `centro` e `palavras`.
4. **Servidor:** definição válida, com o mesmo `REGRAS`; todo fim possível cai nas faixas; partida pelo handler em ensaio (legal dá 200; índice repetido dá 400 com 0 comandos); sem chave em produção, `indisponivel`. Com a CM-Q1 (a): início no futuro dá "sem desafio" em produção e ensaio na prévia; no dia do início, #1.
5. **Cliente:** compartilhar sem letras e sem palavras; com a CM-Q2, `fechar-ontem` com o armazenamento falso da base (encerra só a partida de ontem sem fim e com palavra, marca pendente, registra na sequência e não mexe na de hoje).
6. **Manual:** 360 px, teclado do Android e do iOS (sem autocorreção atrapalhando), NVDA, tema escuro.

## 12. Riscos e dúvidas

| Risco | Como reduzir |
|---|---|
| Palavra conhecida que o jogo não aceita (corte de frequência ou buraco do léxico) | Corte em 40.000 pela forma mais usada do lema; `acrescimos.mjs`; a mensagem diz "não está na lista de hoje", e não "não existe" |
| Palavra ofensiva, de Portugal ou estranha na lista | 3 camadas (seção 2.4) e 2 revisores sobre a lista inteira. Se escapar num dia publicado: `JOGOS_PAUSADOS` e correção na v2 com `desde` futuro |
| Grafia antiga | Filtro por regra, colisão de chave que prefere a forma sem acento antigo, e revisão |
| Mudança no `criarAleatorio` da base mudaria os dias | Valores congelados do teste quebram e avisam |
| Quem não encerra fica sem resultado | CM-Q2 |
| Trapaça vendo a lista na resposta da API | Risco aceito (R5) |
| Licença de origem do léxico (Unitex-PB) | CM-Q4 |

**Dúvidas para o dev** (opção recomendada primeiro):

- **CM-Q1 — Estreia própria do jogo gerado.**
  - (a) Ajuste pequeno da base, em PR próprio antes da release (seção 4): a Colmeia ganha `inicio`, estreia como **#1** no dia da `main` e fica em ensaio na `staging` até lá.
  - (b) Sem ajuste: estreia no dia da `main`, mas com o número contado de 06/12 (por exemplo, #15), e a `staging` mostra o tabuleiro real do dia antes da estreia.
- **CM-Q2 — Quando a partida acaba.**
  - (a) Botão "Encerrar o dia", definitivo, e encerramento automático da partida de ontem na próxima abertura: conta na comunidade e na sequência, se o aparelho já passou pelo Turnstile alguma vez.
  - (b) Só o botão: quem não encerra até a meia-noite fica sem resultado e perde a sequência.
- **CM-Q3 — O que conta como vitória** (sequência e percentil).
  - (a) Toda partida encerrada, que sempre tem pelo menos 1 palavra: a sequência vira "dias jogados", e todo mundo vê o próprio percentil.
  - (b) Só a partir do nível Genial (70%).
- **CM-Q4 — Licenças.**
  - (a) Usar o PortiLexicon-UD (MIT) e a frequência do NILC (CC BY 4.0), com os avisos da seção 2.3. O léxico vem do Unitex-PB (LGPLLR), também do NILC, e foi publicado por eles sob MIT.
  - (b) Trocar pelo Wikcionário (CC BY-SA 4.0), com mais trabalho e compartilha-igual na lista.

**Decisões técnicas tomadas aqui** (registradas; o dev pode pedir mudança): cedilha não conta (CM-03); sem k, w e y (CM-04); corte de 40.000 e faixa de 20 a 70 palavras (CM-02, CM-06); nomes e cortes dos níveis (CM-10); jogada por índice (CM-11); lista do dia em claro (seção 2.6); dicionário por import estático (CM-05).

## 13. Cabe no checklist da base sem tocar em arquivo comum

**Sim.** O PR do jogo cria e edita só os arquivos abaixo, nas duas opções da CM-Q1. A opção (a) pede, além dele, um PR de base separado:

- `src/jogos/colmeia/`;
- `api/_lib/jogos/colmeia/`;
- `scripts/jogos/colmeia/`;
- `docs/jogos/colmeia/`;
- `docs/jogos/adr-010-colmeia.md`;
- `api/_testes/colmeia*.test.mjs`.

Só **importa** `api/_lib/moderacao.js` (no script) e funções exportadas de `src/jogos/diario/` (na tela). Não usa dependência nova: `fetch`, `zlib`, `crypto` e `normalize` são nativos.

**Ajustes de base:**

1. **Para a CM-Q1 (a):** o ajuste da seção 4 (`definicao.js`, `conteudo.js`, `motor.js`, testes e documentação), em PR próprio para a `staging` **antes** do PR de release da Colmeia.
2. **Documentação** (vale também para o Termômetro): o item 5 do checklist do README ("sem `inicio`") e a seção "Estreia conjunta e modo ensaio" passam a dizer que cada jogo novo estreia no dia em que chega à `main`. A estimativa da §12 da base para o dicionário (0,5 a 2 MB por `import()`) fica superada pelas medidas da seção 2.5. Pode ir no mesmo PR de base ou no PR de release.
3. **Não precisa:** `gerar` assíncrono (o dicionário cabe em import estático) nem gancho de encerramento automático na casca (a CM-Q2 se resolve na pasta do jogo).

## 14. Versão

Sem bump nos PRs de jogo (D-33). O jogo entra numa versão **minor** (1.18.0 ou a seguinte) no PR de release que o leva à `main`. Esse PR também troca o `inicio: '2099-01-01'` pela data do merge.

## Fontes

- PortiLexicon-UD, repositório e licença MIT: https://github.com/LuceleneL/PortiLexicon-UD · artigo: https://aclanthology.org/2022.lrec-1.715
- NILC-Embeddings, word2vec skip-gram 300d (CC BY 4.0): https://huggingface.co/nilc-nlp/word2vec-skip-gram-300d · artigo: https://aclanthology.org/W17-6615/
- VERO, licença no repositório do LibreOffice: https://github.com/LibreOffice/dictionaries/blob/master/pt_BR/README_pt_BR.txt
- MorphoBr (Apache 2.0): https://github.com/LR-POR/MorphoBr
- Listas do IME-USP: https://users.ime.usp.br/~pf/dicios/
- CC BY 4.0, texto legal: https://creativecommons.org/licenses/by/4.0/legalcode
