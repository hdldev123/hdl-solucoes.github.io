# Plano — Termômetro

Planejamento de 2026-12-06 · branch `feature/jogo-termometro`, a partir da `staging` com a 1.17.0 (D-29) · produto `site-hdl` · **sem bump de versão** (D-33) · base: [../diario/PLANO.md](../diario/PLANO.md) e [ADR-003](../adr-003-motor-desafio-diario.md) · ADR reservada: `adr-011-termometro.md` (o PR escreve a partir das seções 2 a 4).

Decisões deste jogo: **TM-01**, **TM-02** e assim por diante. Dúvidas para o dev: **TM-Q1** a **TM-Q4** (seção 12).

**Sigilo (D-28):** a fila não guarda a palavra secreta em texto nem cifrada: guarda só a posição de cada palavra do vocabulário em relação à secreta, cifrada. A palavra do dia é a que está na posição 1. Nenhum documento, teste, relatório de agente ou saída de script traz palavra secreta, vizinhos de uma palavra secreta ou item da fila. Este plano não traz exemplo de palavra. As conferências de qualidade do arquiteto usaram palavras de teste e não estão registradas aqui.

## 1. Entendimento

Há uma palavra secreta por dia, um substantivo comum do dia a dia, a mesma para todo mundo. A pessoa digita palpites, e cada palpite mostra a **posição de proximidade de sentido** dele em relação à secreta, numa lista de todas as palavras do jogo: 1 é a própria secreta, 2 é a mais próxima, e assim por diante. A proximidade é **calculada antes, fora do site**, com um modelo aberto de vetores de palavras em português; não há IA por partida. A fila tem 30 dias com curadoria de agentes e 2 revisores. A partida tem muitos palpites e roda no aparelho; o servidor refaz a partida com as regras puras a partir de um registro de até 16 KB. Regra nova do dev: o jogo **estreia no dia em que chegar à `main`** (seção 4).

## 2. Dados e licença

### 2.1 Modelo de vetores escolhido (conferido em 2026-12-05)

| Item | Valor |
|---|---|
| Modelo | **NILC-Embeddings, word2vec skip-gram, 300 dimensões** (Hartmann et al., "Portuguese Word Embeddings: Evaluating on Word Analogies and Natural Language Tasks", STIL 2017) |
| Licença | **CC BY 4.0** (metadado `license: cc-by-4.0` e texto do cartão do modelo). Vale igual para os modelos GloVe, fastText e wang2vec do NILC |
| Onde | https://huggingface.co/nilc-nlp/word2vec-skip-gram-300d, revisão fixada `6a0c2e7204cf769c46bc37d1f7dd0ad824602ff2` |
| Arquivos | `embeddings.safetensors` com 1.115.527.296 bytes (matriz F32 de 929.606 × 300, cabeçalho de 88 bytes) e `vocab.txt` com 9,2 MB, uma palavra por linha, alinhado às linhas da matriz |
| Corpus | 1,39 bilhão de palavras de 17 corpora, do Brasil e de Portugal: LX-Corpus (714 M, quase todo de Portugal), Wikipédia (219 M), Google News (160 M), legendas (130 M), G1 (105 M) e outros |
| Vocabulário do modelo | Em minúsculas, com acento, números trocados por `0`, **em ordem de frequência** (conferido nas primeiras linhas) |
| Download só do que o jogo usa | A Hugging Face aceita requisição parcial (`Range`). As 100.000 palavras mais frequentes são as primeiras 120 MB depois do cabeçalho: **um pedido só**. As primeiras 60.000 linhas (72 MB) baixaram em 4 s na máquina do arquiteto |

Lista de lemas (substantivo, adjetivo e verbo na forma de dicionário): **PortiLexicon-UD** (NILC/C4AI-USP, **MIT**, "Copyright (c) 2023 Lucelene Lopes"), commit `315e063da1f89c89e2097c6e72428ebefb9ab1d1`: https://github.com/LuceleneL/PortiLexicon-UD. É a mesma fonte da Colmeia.

### 2.2 Alternativas descartadas

| Modelo | Licença | Por que não |
|---|---|---|
| fastText Common Crawl (`cc.pt.300`, Facebook) | CC BY-SA 3.0 | Boa cobertura do português do Brasil, mas é **compartilha-igual**. Se o ranking for considerado adaptação dos vetores, a CC BY-SA não deixa distribuí-lo sob medida tecnológica de proteção, e a fila cifrada num repositório público seria isso (seção 2.3). São 2 milhões de palavras, com o `.vec.gz` de mais de 1 GB |
| fastText Wikipédia (`wiki.pt`) | CC BY-SA 3.0 | O mesmo problema, com corpus menor |
| ConceptNet Numberbatch | CC BY-SA 4.0 | O mesmo problema |
| Modelos de frases multilíngues (Apache ou MIT) | livres | Não são vetores de palavras (o dev decidiu por vetores de palavras) e pediriam Python e PyTorch na geração |
| GloVe, fastText e wang2vec do NILC | CC BY 4.0 | Servem igual. A escolha entre eles e o word2vec é a tarefa T6 (comparação pelos agentes, com palavras que nunca serão secretas). Trocar é mudar uma constante, porque o `vocab.txt` é praticamente o mesmo |

### 2.3 Por que a CC BY 4.0 serve com a fila cifrada

- A fila do jogo vai **cifrada** para o repositório público (D-06). O ranking de cada dia é calculado a partir dos vetores, ou seja, é material adaptado.
- **CC BY 4.0:** a proibição de medida tecnológica (seção 2(a)(5)(B)) vale para o material licenciado, os vetores, que o site não redistribui. Para material adaptado, a licença só pede que a licença de quem adapta não impeça os outros de cumprir a CC BY (seção 3(a)(4)). Cifrar o ranking não fere isso.
- **CC BY-SA 4.0** (seção 3(b)(3)) e **CC BY-SA 3.0** (seção 4(b)) proíbem medida tecnológica sobre o material adaptado. Por isso o fastText fica de fora.

### 2.4 O que as licenças pedem e onde o PR cumpre

| Licença | Pede | Onde |
|---|---|---|
| CC BY 4.0 (NILC) | Crédito, link da licença e aviso de mudança | Créditos da tela: "Proximidade calculada pela HDL com os vetores word2vec do NILC-Embeddings (Hartmann et al., 2017), licença CC BY 4.0. Mudança: as posições foram calculadas a partir dos vetores." O mesmo texto vai no README e no cabeçalho do módulo do vocabulário |
| MIT (PortiLexicon-UD) | O aviso de copyright e de permissão em cópias ou partes substanciais | O vocabulário vai ao aparelho (é parte substancial da lista). O aviso MIT completo vai numa **constante exportada** do módulo (`LICENCAS`), que o minificador não apaga, e aparece em "Créditos e licenças" na tela. Também vai no README |

**Ponto de atenção (para o dev, TM-Q3):** o corpus do NILC inclui textos com direitos (notícias, legendas, livros), e o NILC publicou os vetores sob CC BY 4.0. O PortiLexicon-UD vem do Unitex-PB (LGPLLR), também do NILC, e foi publicado sob MIT. O plano segue as licenças declaradas.

### 2.5 Vocabulário (quais palavras o jogo conhece)

**Regra (TM-02):** lema de substantivo, adjetivo ou verbo do PortiLexicon-UD que cumpre tudo isto:

- sem `Foreign=Yes` e sem grafia anterior ao Acordo (a mesma regra da Colmeia);
- só letras (hífen não entra; nos cortes medidos não havia nenhum);
- forma mais usada do lema até a posição **40.000** no `vocab.txt`;
- **o próprio lema** entre as **100.000** primeiras linhas do modelo, para ter um vetor bem treinado e caber no download parcial;
- não bloqueado: `contemPalavrao` de `api/_lib/moderacao.js` e `scripts/jogos/termometro/bloqueio.mjs`. Palavra bloqueada nunca aparece na lista de mais próximas.

**Medidas** (2026-12-05 e 2026-12-06, dados reais):

| Corte | Palavras |
|---|---|
| Forma até 20.000 | 8.885 (substantivo 5.970, adjetivo 2.917, verbo 1.740; uma palavra pode ter mais de uma classe) |
| Forma até 40.000, sem corte de linha | 14.468 |
| Forma até 40.000, lema nas 60.000 primeiras linhas | 13.249 |
| **Forma até 40.000, lema nas 100.000 primeiras linhas (escolhido)** | **13.707** |
| Forma até 60.000 | 18.721 |
| Chaves sem acento com mais de uma palavra (forma até 40.000) | 34 |

O módulo do vocabulário tem cerca de 120 KB bruto, 41 KB em gzip e **35 KB em brotli** (medido com 13.249; com 13.707 fica uns 4% maior). Ele vai no pedaço JS do jogo e é guardado por 1 ano (D-31). O id de cada palavra é a posição dela no vocabulário.

### 2.6 Ranking do dia

- **Cálculo:** similaridade do cosseno entre o vetor da secreta e o de cada palavra do vocabulário (vetores normalizados), em ordem decrescente; empate pelo menor id. A posição 1 é sempre a secreta, como conferido nos 30 rankings de teste.
- **Formato (TM-04):** a posição de cada id (de 1 a N), em `Uint16` little-endian, em base64. Com N = 13.707, são 27,4 KB de bytes e 36,5 KB de texto.

| Forma do ranking | Bruto por dia | brotli por dia | Fila de 30 dias cifrada | Medido com |
|---|---|---|---|---|
| **Completo: posição exata de toda palavra (escolhido)** | 34,5 KB | **25,4 KB** | ~1,4 MB | N = 13.249 |
| Exata até 1.000, faixa aproximada de 1 byte depois | 19,9 KB | 14,8 KB | ~0,8 MB | N = 13.249 |
| Só as 1.000 primeiras ("frio" depois) | 2,6 KB | 2,0 KB | ~0,1 MB | N = 13.249 |
| Só as 5.000 primeiras | 13,0 KB | 9,6 KB | ~0,5 MB | N = 13.249 |

- O completo cumpre a decisão do dev ("cada palpite mostra a posição") e cabe com folga na D-32 (até 100 KB comprimidos).
- O custo é o histórico do git: cada geração da fila de 30 dias acrescenta ~1,4 MB (o repositório tem ~6 MB). Ver a TM-Q4.
- **Tempo de geração (fora do site):** 7,9 ms por dia no Node 24 (13 mil × 300), ou 0,24 s para 30 dias. O que pesa é o download: ~210 MB uma vez (80 MB do PortiLexicon-UD, 9 MB do `vocab.txt` e 120 MB de vetores), de 10 s a alguns minutos, conforme a conexão.
- **No servidor:** o módulo cifrado de ~1,4 MB entra no import estático da função única. Medido: +3 ms na carga de um módulo de 1,8 MB. Decifrar e conferir a fila custa alguns ms, uma vez por instância.

### 2.7 Onde fica cada dado e como o aparelho consulta

| Dado | Onde | Quem vê |
|---|---|---|
| Vetores (1,1 GB; o jogo usa 120 MB) | Só em `scripts/jogos/termometro/fontes/`, fora do git, na máquina de quem gera | Ninguém além de quem gera |
| Vocabulário (palavra ↔ id) | `src/jogos/termometro/vocabulario.v1.gerado.js`, público, carregado por `import()` literal no pedaço do jogo | Público (não revela nenhum dia) |
| Ranking de cada dia | Fila cifrada `api/_lib/jogos/termometro/fila.gerada.js` (AAD `termometro:fila:v1`) | Só o servidor; o de **hoje** vai no `GET desafio` |

O aparelho recebe o ranking **inteiro de hoje** e acha a posição de um palpite sem pedir nada ao servidor: digitado → id (pelo vocabulário) → `posicao[id]`. Quem abrir a resposta da API pode achar o id na posição 1 e a palavra no vocabulário: é o risco R5 da base, aceito pelo dev. A palavra não aparece como texto em nenhuma resposta. Dias futuros nunca saem do servidor.

## 3. Decisões

| # | Decisão | Origem | Por quê |
|---|---|---|---|
| TM-01 | **Modelo:** NILC word2vec skip-gram 300 (CC BY 4.0), revisão fixada. A T6 confirma ou troca por outro modelo do NILC | Dev ("modelo aberto") + arquiteto | Licença sem compartilha-igual (seção 2.3); vizinhos coerentes no protótipo |
| TM-02 | **Vocabulário v1** com a regra da seção 2.5 (~13,7 mil palavras), congelado: mudar exige um `vocabulario.v2.gerado.js`, e cada dia da fila diz qual vocabulário usa | Base §12 + arquiteto | O ranking aponta para ids; trocar a lista embaralharia os ids dos dias já gerados |
| TM-03 | **Texto do vocabulário** em ordem de chave sem acento e, dentro da mesma chave, da palavra mais frequente para a menos frequente | Arquiteto | Comprime bem e resolve as 34 chaves repetidas sem dado extra (vale a primeira) |
| TM-04 | **Ranking completo** do dia, como posição por id em `Uint16` e base64 (seção 2.6). TM-Q4 | Dev ("posição de cada palpite") + arquiteto | Posição exata para qualquer palpite, com 25 KB por dia |
| TM-05 | **Dia da fila** = `{ dia, vocab: 1, ranking }`, **sem a palavra**. `paraOAparelho(d)` = `{ vocab, total, ranking }` | Arquiteto | A palavra sai do ranking, e só o servidor tem o ranking de dias futuros |
| TM-06 | **Palpite → id** (no aparelho, função pura `buscar`, fora das regras): forma exata com acento; senão a chave sem acento (a primeira da TM-03); senão a redução de plural e de feminino (seção 9.2); senão "Não conheço essa palavra." | Arquiteto | Acento não atrapalha, e plural e feminino comuns funcionam sem tabela de flexões |
| TM-07 | **Jogadas** = inteiros: id ≥ 0 é palpite, `-1` é dica e `-2` é desistir | Arquiteto | Registro pequeno e previsível |
| TM-08 | **Dicas:** TM-Q1. Recomendado: até 3 por dia, e cada uma conta como palpite. A dica dá a primeira palavra ainda não tentada a partir da posição `max(2, floor(ref ÷ 2))`, em que `ref` é a menor posição já vista, limitada a 1.000 (sem palpite, 1.000). Nunca dá a secreta | Arquiteto (regra) + dev (se existe) | É determinística: o servidor refaz igual |
| TM-09 | **Desistir:** TM-Q2. Recomendado: sim, com confirmação; conta como "Não acertou" | Arquiteto + dev | Sem isso, quem trava não vê a palavra nem a comunidade |
| TM-10 | **Até 1.000 palpites** (com as dicas). O milésimo sem acerto encerra como "Não acertou". `maxJogadas` = 1.001 (com a desistência) | Arquiteto | Pior caso do corpo: 34 bytes de envelope + 1.000 × 6 ("13706,") + 2.065 do Turnstile ≈ **8,1 KB**, metade dos 16 KB da base |
| TM-11 | **Comunidade em faixas do número de palpites** (`melhorMenor: true`), com os limites `[5, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 300, 500, 1000]`: 15 faixas. Vitória: `valor` = palpites. "Não acertou": `valor = 1001`, que cai na última faixa, sozinho | Base §12 + arquiteto | Mesmo desenho da Tarja Preta (TP-09) |
| TM-12 | **Temperatura** pela posição: 1 Acertou; 2 a 10 Fervendo; 11 a 100 Muito quente; 101 a 500 Quente; 501 a 2.000 Morno; 2.001 a 5.000 Frio; acima de 5.000 Gelado. Cor, texto e largura da barra (escala logarítmica) juntos | Arquiteto | Cor nunca é o único sinal |
| TM-13 | **Revelação:** a palavra do dia, "As 10 palavras mais próximas" e "Ver as 100 mais próximas" (recolhido), tiradas do ranking e do vocabulário | Arquiteto | É a graça do gênero; não custa dado a mais |
| TM-14 | **Estreia própria:** `inicio` do módulo da fila (seção 4). O gancho grava um marcador e o `--estreia=` grava a data | Dev (regra nova) + base D-08 | Funciona sem mudar a base |
| TM-15 | **Curadoria:** substantivo do dia a dia, com frequência até a posição 10.000, tema de uma lista fixa, 2 revisores que leem os 30 vizinhos no relatório (seção 8.3) | Dev ("substantivos conhecidos, fila de 30 dias com curadoria") + arquiteto | O que faz um dia ruim é a secreta ter vizinhos estranhos; o relatório mostra isso aos revisores |
| TM-16 | **Compartilhar** sem palavras: o resultado e a contagem de palpites por temperatura | Arquiteto | Sem spoiler |

## 4. Estreia própria (regra nova do dev: "cada jogo estreia no dia em que chegar à `main`")

**A base já dá conta, sem mudança.** `modoDoDia` usa `inicio = inicioDoModulo ?? ESTREIA_DIARIOS`, e o `inicio` do módulo da fila "vale só para este jogo e vence a estreia conjunta" (D-08). O `fila-base.mjs` preserva o `inicio` do módulo existente quando gera de novo, e o comentário do módulo gerado permite editá-lo. Com `inicio` no futuro:

| Ambiente | Antes do `inicio` | A partir do `inicio` |
|---|---|---|
| Produção | "Sem desafio" (`antes_do_inicio`, "Estreia em DD/MM") | Fila real; **#1 no dia do `inicio`** |
| Prévia (`staging` e branch do jogo) | **Ensaio** com a fila de exemplo, selo e a situação da fila real (`ok`, `sem_chave`…) | Fila real |
| Máquina do dev | Ensaio | Real com a chave; exemplo sem ela |

**Fluxo (TM-14):**

1. O gancho do jogo (`scripts/jogos/termometro/fila.mjs`), depois que `executarFilaDiaria` grava o módulo, troca `inicio: null` pelo marcador `'2099-01-01'` (ainda sem estreia). Ele só mexe no arquivo do próprio jogo e não mexe num `inicio` que já seja uma data. Assim a `staging` fica em ensaio, e ninguém vê dia real antes da estreia.
2. **O PR de release** (`staging` → `main`) roda `npm run jogos:fila -- termometro --estreia=AAAA-MM-DD` com a data do merge, no dia de Brasília. A opção:
   - é tratada pelo gancho antes de `executarFilaDiaria` (como o `--atualizar-municipios` do Rumo Certo) e não precisa da chave;
   - só aceita data de hoje em diante;
   - só troca um `inicio` que seja `null`, o marcador ou uma data ainda não chegada (nenhum dia publicado);
   - mostra só a data e o número de dias.
3. Se a release atrasar, roda-se de novo com a data nova. Depois do início, a data não muda mais; a proteção de dia publicado da base passa a valer.
4. Se o merge acontecer antes da data gravada, a produção mostra o cartão no hub (`visibilidade.js` só olha a estreia conjunta) e a tela "Estreia em DD/MM" até o dia, um efeito pequeno. Recomenda-se fazer o merge de manhã.

**Nunca deixar `inicio: null` depois de 06/12.** Com `null`, vale a estreia conjunta, e isso causa três problemas:

- a produção começaria no dia N da fila, pulando dias, com o número #N;
- a `staging` serviria dias reais;
- o `fila-base` trataria os dias 1 a N como publicados.

Um teste do jogo recusa módulo real com `inicio: null` (seção 11).

**Enquanto `fila.gerada.js` for `null`** (antes de o dev gerar a fila real), não há `inicio`, e a prévia fica em modo real sem fila: o jogo responde "Indisponível" na `staging`, sem expor nada. Por isso a fila real deve ser gerada **na branch do jogo, antes do merge na `staging`**: assim a `staging` mostra o ensaio com `filaReal: ok`.

**Ajuste de base opcional (não bloqueia):** aceitar `--inicio=` em `lerArgs` de `fila-base.mjs` para os jogos diários, com a mesma proteção do Primeiro Acorde. O `--estreia=` do gancho já resolve dentro da pasta do jogo.

## 5. Impacto

| Área | O que muda |
|---|---|
| Dados | Redis da base: `{prefixo}:tm:r:{dia}:{sid}` e `{prefixo}:tm:c:{dia}`, com até 15 campos (`0` a `14`). No aparelho: `hdl-jogos:tm:partida` (até 1.001 inteiros, menos de 7 KB), `:historico` e `:como-jogar` |
| Contratos | Nenhum contrato comum muda. `conteudo` e `jogadas` vão em `docs/jogos/termometro/api.yaml` |
| Segurança | Fila cifrada (AAD `termometro:fila:v1`), sem a palavra. O ranking de hoje é público (R5). Nada de jogada nem de posição em log. O script acessa a rede só na máquina de quem gera, com URLs fixas |
| Pacote | Um pedaço JS novo com o vocabulário (~36 KB em brotli), baixado só por quem abre o Termômetro e guardado por 1 ano. O `GET desafio` tem ~25 KB em brotli |
| Repositório | ~1,4 MB por geração da fila de 30 dias (TM-Q4); `fila.exemplo.js` aberto com ~110 KB; vocabulário com ~125 KB |
| Licença | Avisos CC BY 4.0 e MIT (seção 2.4) |
| Outros produtos | Nenhum. A meta continua: até 4 comandos do Redis por partida |

## 6. Regras puras — `src/jogos/termometro/regras.js`

Exporta `REGRAS` (`versao: 1`), `MAX_PALPITES = 1000`, `MAX_DICAS = 3` (TM-Q1), `VALOR_NAO_ACERTOU = 1001`, `LIMITES`, `TEMPERATURAS` e `indiceDoConteudo(conteudo)`. O índice fica guardado num `Map` pelo texto do ranking, com até 3 entradas: `posicao` (id → posição), `ordem` (posição → id) e o id secreto.

- O servidor monta `paraOAparelho` a cada envio, então o índice não pode ser guardado pelo objeto; guardar pelo texto evita decodificar o ranking de novo.
- Importa `VOCABULARIOS` de `vocabulario-info.gerado.js` (total e SHA-256 de cada versão, poucos bytes) e `codigoDaFaixa` de `../diario/comunidade.js`. **Nunca** importa o vocabulário. Usa só ES2020 e `atob` (global no Node 16+ e nos navegadores).

**Conteúdo válido:** `vocab` em `VOCABULARIOS`; `total` igual ao da versão; `ranking` decodifica em `total` posições que formam uma permutação de 1 a `total`. Conteúdo inválido faz `lerJogada` devolver `null`.

- **`estadoInicial()`**: `{ ids: [], dicas: 0 }`.
- **`lerJogada(bruta, conteudo)`**: inteiro de 0 a `total − 1` vira `{ id }`; `-1` vira `{ dica: true }`; `-2` vira `{ desistir: true }`; o resto devolve `null`.
- **`aplicar(estado, jogada, conteudo)`**:

| Caso | Resultado |
|---|---|
| `id` já tentado | `{ ok: false, codigo: 'repetido' }` |
| `id` da secreta | `fim = { codigo: codigoDaFaixa(LIMITES, n), valor: n }`, com `n` = palpites contando este; `ultimaAcao: 'acertou'` |
| Outro `id` | `ultimaAcao: 'palpite'`; no milésimo, `fim` com `valor: 1001` e `ultimaAcao: 'limite'` |
| `dica` com 3 dicas já usadas, ou sem posição livre entre 2 e `ref − 1` | `{ ok: false, codigo: 'sem_dica' }` |
| `dica` | Acrescenta o id da TM-08 a `ids`; `dicas + 1`; `ultimaAcao: 'dica'` (o milésimo também encerra) |
| `desistir` | `fim` com `valor: 1001`; `ultimaAcao: 'desistiu'` |

- **`maxJogadas`**: 1.001.
- **O servidor recusa** (400 `resultado_invalido`): id fora da faixa, repetido, quarta dica, dica impossível, jogada depois do fim, mais de 1.001 jogadas e registro sem fim. Refazer 1.000 jogadas custa menos de 1 ms, com o índice pronto.

Sem dicas (TM-Q1 b), `-1` passa a ser ilegível e `MAX_DICAS` sai.

## 7. Servidor — `api/_lib/jogos/termometro/`

- **`validar-fila.js`** exporta `validarFila(fila, { modo })` e `paraOAparelho`. Confere:
  - cada dia tem exatamente `dia`, `vocab` e `ranking`; o `vocab` é conhecido;
  - o ranking decodifica em permutação;
  - nenhum id secreto repetido na fila;
  - no modo `final`, pelo menos 30 dias.
  
  As mensagens citam só o número do dia ("dia 7: ranking inválido").
- **`jogo.js`**: `{ slug: 'termometro', regras: REGRAS, conteudo: { tipo: 'fila', gerada, exemplo, validarFila }, paraOAparelho, comunidade: { tipo: 'faixas', limites: LIMITES, melhorMenor: true } }`, como nos jogos anteriores. Sem `limiteCorpo` (TM-10). Não importa o vocabulário (teste do grafo de imports).
- **`fila.exemplo.js`**: aberto, 3 dias com palavras públicas, gerado pelo script (seção 8.4).
- **`fila.gerada.js`**: nasce `export default null`; o dev o gera cifrado na branch (seção 4).

## 8. Script, fila e curadoria — `scripts/jogos/termometro/`

### 8.1 Opções do gancho `fila.mjs` (tratadas antes de `executarFilaDiaria`)

| Opção | O que faz | Terminal |
|---|---|---|
| `--atualizar-vocabulario` | Baixa para `fontes/` (fora do git), com `User-Agent` genérico, só `https`, tempo limite e teto de tamanho: `NOUN.tsv`, `ADJ.tsv` e `VERB.tsv` do PortiLexicon-UD no commit fixado; o `vocab.txt` e o cabeçalho do `embeddings.safetensors` na revisão fixada (confere F32 e 929.606 × 300); e as 100.000 primeiras linhas da matriz num pedido `Range`. Monta o vocabulário (seção 2.5) e grava `src/jogos/termometro/vocabulario.v1.gerado.js`, `vocabulario-info.gerado.js` e `fontes/vetores.v1.bin` (vetores normalizados na ordem dos ids, ~16 MB). Recusa trocar o v1 publicado (SHA-256 diferente): aí nasce o v2 | Contagens e SHA-256 |
| `--sem-baixar` | Usa o que já está em `fontes/` | — |
| `--exemplo` | Gera `api/_lib/jogos/termometro/fila.exemplo.js` (aberto) a partir de `dados/fila.exemplo.csv` (versionado, passa pelo `.gitignore` como `*.exemplo.*`) | Contagem |
| `--estreia=AAAA-MM-DD` | Seção 4 | Data e número de dias |
| `--comparar` | Para a T6: grava em `dados/comparacao.md` os 20 vizinhos de 30 palavras de teste, que nunca poderão ser secretas, em cada modelo do NILC baixado | Só o caminho |
| (as da base) | `--rascunho`, `--csv=`, `--saida=`, `--relatorio=`, `--forcar` e `--verificar` | Só contagens |

Depois de `executarFilaDiaria`, o gancho aplica o marcador do `inicio` (seção 4, passo 1).

### 8.2 `dados/fila.csv` (fora do git)

| Coluna | Regra (erro, salvo quando diz aviso) |
|---|---|
| `id` | Inteiro ≥ 1, único |
| `dia` | Vazio (reserva) ou inteiro de 1 a 400, único |
| `palavra` | Existe no vocabulário v1 na forma exata; é substantivo no PortiLexicon-UD; frequência até a posição 10.000; fora do bloqueio; não repete |
| `tema` | Um de: comida, casa, natureza, animais, corpo, profissões, objetos, lugares, transporte, esporte e lazer, tempo e clima, roupas, escola e trabalho, música e arte. O mesmo tema em 2 dias seguidos é erro; mais de 5 vezes em 30 dias é aviso |
| `revisado` | `sim` ou `nao`; o modo final exige `sim` |
| `nota` | Opcional; justifica um aviso |

- **`montarDia(linha)`** (assíncrono): carrega `fontes/vetores.v1.bin` uma vez, calcula o ranking e devolve `{ dia, vocab: 1, ranking }`.
- **Avisos** (só no relatório):
  - "vizinhos fracos": similaridade da posição 2 abaixo de 0,40;
  - "fácil por derivação": 3 ou mais dos 10 vizinhos começam com as mesmas 5 letras da chave da secreta;
  - "pouco comum": frequência acima da posição 5.000.
- **`itensDoDia(d)`**: `segredo:v1:<id>`. **`formaDoDia(d)`**: `{ vocab, ranking }`.
- **`relatorioDia`** (só no arquivo): palavra, tema, os 30 vizinhos com similaridade e os avisos.
- As mensagens citam linha e coluna, nunca o valor.

### 8.3 Curadoria (`docs/jogos/termometro/curadoria.md`)

- **Critério da secreta:** substantivo que crianças e adultos usam no dia a dia, de preferência concreto. Sem tema sensível (doença, morte, violência, política, religião, sexo, drogas), sem marca e sem palavra de Portugal.
- **Revisão:** um agente monta 30 dias e reservas. Dois revisores leem o relatório: cada um aprova a palavra e os vizinhos de cada dia (vizinhos estranhos, ofensivos ou de Portugal demais reprovam o dia). Só `revisado = sim` com os dois de acordo.
- Ninguém relata conteúdo ao dev. A geração com a chave é feita pelo dev, ou por agente na máquina dele, com saída só de contagens.

### 8.4 Fila de exemplo

3 dias com palavras públicas e comuns, escolhidas pelo PR, que o gancho grava em `dados/fila.exemplo.csv`. A base recusa essas palavras na fila real (`itensDoDia`). O exemplo usa o mesmo vocabulário v1.

## 9. Telas — `src/jogos/termometro/Jogo.tsx` sobre a `CascaDiaria`

CSS em `termometro.css`, com o prefixo `tm-`. Peças puras: `busca.js` (índice do vocabulário e `buscar`), `temperatura.js` e `compartilhar.js`.

### 9.1 Estados e tela

| Estado | O que aparece |
|---|---|
| Carregando o vocabulário (em paralelo com o desafio) | "Carregando as palavras…" (`role="status"`) |
| Falha ao carregar | "Não deu para carregar a lista de palavras." e "Tentar de novo" |
| Versão do vocabulário desconhecida | "Atualize a página para jogar o desafio de hoje." |
| Jogando | Campo, último palpite em destaque, lista e contadores |

- **Campo** com rótulo visível "Seu palpite", `autocomplete="off"`, `autocapitalize="none"`, `spellcheck="false"`, `enterkeyhint="send"` e fonte de 16 px ou mais. Botão "Chutar". Os erros ficam abaixo do campo, com `aria-describedby`.
- **Último palpite** em destaque: palavra, "posição 123", rótulo de temperatura e barra.
- **Lista** (`<ol>`) dos palpites em ordem de posição, a melhor primeiro. Mostra os 50 melhores e "Mostrar todos (N)". O nome acessível de cada linha é "<palavra>, posição 123, quente".
- **Contadores:** "Palpites: N" e "Dicas: d de 3".
- Botões "Dica" e "Desistir", com 44 px ou mais. A desistência pede confirmação: "Desistir e ver a palavra? O dia conta como não acertado." com "Desistir" e "Continuar".

**Mensagens:**

| Caso | Texto |
|---|---|
| Fora do vocabulário | "Não conheço essa palavra. Tente o singular, o masculino ou o verbo no infinitivo." |
| `repetido` | "Você já tentou essa palavra: posição N." |
| Palpite reduzido (plural ou feminino) | "Contou como <lema>." |
| `sem_dica` | "Não há mais dica para hoje." |
| Palpite aceito (`textoDaAcao`) | "<palavra>: posição 123, quente." |

### 9.2 Redução de plural e de feminino (`busca.js`, sobre a chave sem acento, nesta ordem)

- **Plural:** `-oes`, `-aes` e `-aos` → `-ao`; `-ais` → `-al`; `-eis` → `-el` e `-il`; `-ois` → `-ol`; `-uis` → `-ul`; `-is` → `-il`; `-ns` → `-m`; `-res`, `-zes` e `-ses` perdem `-es`; `-s` sai.
- **Feminino**, depois do plural: `-a` → `-o`; `-ora` → `-or`; `-esa` → `-es`; `-a` final que era `ã` → `-ao`.

Vale o primeiro candidato que existe. Não entra nas regras: mudar aqui não muda `REGRAS.versao`.

### 9.3 Fim, textos e compartilhar

- **Fim:**
  - "Você achou em N palpites!" (mais ", com d dicas", quando houver) ou "Não foi dessa vez.";
  - "A palavra era <palavra>";
  - "As 10 palavras mais próximas" e "Ver as 100 mais próximas" (`<details>`);
  - os seus 5 melhores palpites.
- **Resumo no hub:** "Descubra a palavra secreta: cada palpite diz o quão perto você está."
- **"Como jogar":**
  1. "Descubra a palavra secreta do dia. Ela é um substantivo comum."
  2. "Cada palpite ganha uma posição: quanto mais perto do sentido da palavra secreta, menor o número. A palavra secreta é a posição 1."
  3. "A proximidade vem de como as palavras aparecem juntas em textos, então pode surpreender."
  4. "Use palavras de dicionário: singular, masculino e verbo no infinitivo. Acento não importa."
  5. "Você tem até 3 dicas e pode desistir para ver a palavra." (conforme a TM-Q1 e a TM-Q2)
- **`ehVitoria`:** `valor <= 1000`.
- **`rotuloDaFatia`:** "até 5 palpites", "6 a 10", "11 a 15", …, "501 a 1.000" e "Não acertou".
- **`creditos`:** o texto da seção 2.4 e "Créditos e licenças", que abre o texto de `LICENCAS`.
- **Compartilhar:** "Acertei em 37 palpites, com 2 dicas" (ou "Não acertei: 120 palpites") e a contagem por temperatura, só das faixas com palpite: "🟥 2 · 🟧 5 · 🟨 9 · 🟩 11 · 🟦 6 · ⬜ 4". Sem palavras.

### 9.4 360 px e acessibilidade

- A palavra longa corta com reticências, e a posição fica alinhada à direita. A barra tem altura fixa. Nada rola na horizontal.
- O foco volta ao campo depois de cada palpite, só depois da primeira jogada.
- Status em `aria-live="polite"`. Sem animação com `prefers-reduced-motion`.

## 10. Tarefas

| Id | Agente | O quê | Pronto quando | Depende |
|---|---|---|---|---|
| T1 | `hdl:implementador` | `regras.js`, `temperatura.js` e `busca.js`, com testes (vocabulário falso pequeno) | Seção 11.1 | — |
| T2 | `hdl:implementador` (scripts) | `--atualizar-vocabulario` (download, leitor de safetensors, filtros), `--sem-baixar`; gerar `vocabulario.v1.gerado.js` e `vocabulario-info.gerado.js` | Seção 11.2; o terminal mostra só contagens | **Paralela** a T1 |
| T3 | `hdl:implementador` (servidor) | `validar-fila.js`, `jogo.js`, `fila.gerada.js` (`null`) e `api/_testes/termometro.test.mjs` | Seção 11.3 | T1 |
| T4 | `hdl:implementador` (cliente) | `Jogo.tsx`, `textos.js`, `compartilhar.js` e `termometro.css` | Seção 9 em 360, 390 e 1280 px, teclado e leitor de tela | T1; usa o vocabulário de T2 (pode começar com um de teste) |
| T5 | `hdl:implementador` (scripts) | Gancho da fila (CSV, ranking, avisos, relatório), `--exemplo`, `--estreia=`, marcador do `inicio` e `--comparar`, com testes | Seção 11.2 | T2 e T3 |
| T6 | Curadoria (2 agentes) | Comparar word2vec, GloVe e fastText do NILC com `--comparar` em 30 palavras de teste; escolher e registrar | Escolha registrada na ADR, sem palavras | T5 |
| T7 | Curadoria (quem orquestra, mais 2 revisores) | `fila.exemplo.csv` (3 dias), `fila.csv` (30 dias e reservas), `bloqueio.mjs` | Tudo `revisado = sim` com os dois | T5 e T6 |
| T8 | Dev (ou agente na máquina dele, com a chave) | `--exemplo`, depois `npm run jogos:fila -- termometro` na branch; o gancho grava o marcador do `inicio` | `--verificar` ok; `inicio: '2099-01-01'` | T7 |
| T9 | `hdl:implementador` | `meta.js` (resumo e `pronto: true`) junto com `REGRAS` e a definição | Teste de consistência verde | T3 e T4 |
| T10 | `hdl:redator` | README, `api.yaml`, `curadoria.md`, `telas.md` e `adr-011-termometro.md` (modelo, licenças, vocabulário, formato do ranking, estreia própria) | Sem palavra | T5. **Paralela** a T7 |
| T11 | `hdl:testador`, depois `hdl:revisor` e `hdl:seguranca` | Seção 13 da base, passos 6 e 7, e a revisão (licença, download, fila sem palavra, nada em log, tamanhos) | Tudo verde | T1 a T10 |

## 11. Testes

1. **Regras e busca:**
   - decodificação do ranking: recusa tamanho errado, posição repetida, posição 0 e posição maior que `total`;
   - repetido recusado; acerto no 1º e no milésimo; o milésimo sem acerto encerra com 1.001; desistir; jogada depois do fim recusada;
   - dica: determinística, nunca dá a secreta nem palavra já tentada, quarta dica recusada, `sem_dica` com a melhor posição em 2;
   - faixas nas bordas (5, 6, 1.000, 1.001);
   - 300 partidas legais sorteadas aceitas por `refazerPartida` com o mesmo fim;
   - `buscar`: acento, chave repetida (vale a primeira) e cada regra de plural e feminino;
   - `temperatura` nas bordas.
2. **Scripts**, com arquivos falsos pequenos (vocabulário de 50 palavras, vetores de 8 dimensões, safetensors falso):
   - leitor de safetensors: cabeçalho, F32, forma e `Range` incompleto recusado;
   - filtros do vocabulário; recusa de trocar o v1 publicado;
   - ranking com a secreta na posição 1 e permutação completa;
   - avisos; tema em 2 dias seguidos; palavra do exemplo recusada;
   - `--estreia=` (data passada recusada; `inicio` já começado recusado; marcador trocado);
   - marcador gravado depois da geração; nenhuma palavra no terminal.
3. **Servidor:**
   - definição válida, com o mesmo `REGRAS`; todo fim possível cai nas faixas;
   - o exemplo é válido; `paraOAparelho` não traz a palavra em texto;
   - **o grafo de imports de `jogo.js` não inclui `vocabulario.v1.gerado.js`**;
   - **pior caso do corpo** pelo handler real (1.000 palpites de 5 dígitos e token de 2.048 caracteres) dá 200;
   - partida pelo handler em ensaio: legal dá 200; ilegal dá 400 com 0 comandos;
   - **estreia:** com `inicio` no futuro, "sem desafio" em produção e ensaio na prévia; no dia do `inicio`, #1;
   - **guarda:** se `fila.gerada.js` não for `null`, o `inicio` não pode ser `null`.
4. **Vocabulário gerado** (`src/jogos/termometro/vocabulario.test.mjs`): total e SHA-256 iguais aos de `vocabulario-info.gerado.js`, sem palavra repetida, todas com a forma esperada, nenhuma bloqueada, `LICENCAS` com o aviso MIT e o crédito CC BY 4.0.
5. **Build:** o pedaço do vocabulário sai separado do `Jogo` e fica com menos de 50 KB em gzip.
6. **Manual:** teclado do Android e do iOS (sem autocorreção nem maiúscula automática), NVDA e TalkBack na lista, 360 px e tema escuro.

## 12. Riscos e dúvidas

| Risco | Como reduzir |
|---|---|
| Vizinhos estranhos (corpus com metade de Portugal e notícias de 2014 a 2016) | Vocabulário só com lemas do PortiLexicon-UD (português do Brasil), avisos no relatório, 2 revisores e a comparação da T6 |
| Palpite comum que o jogo não conhece (verbo conjugado, palavra fora do corte) | Mensagem que orienta e reduções da seção 9.2. Ampliar o vocabulário exige o v2 |
| Palavra ofensiva entre as mais próximas | Bloqueio no vocabulário: nunca é ranqueada nem mostrada |
| Repositório cresce ~1,4 MB por geração | TM-Q4; gerar a fila em lotes |
| Esquecer o `--estreia=` no PR de release | Marcador visível no `--verificar` ("defina a data no PR de release"); item no checklist da release |
| `inicio: null` depois de 06/12 | Teste-guarda (seção 11.3) |
| Trapaça lendo o ranking na resposta da API | Risco aceito (R5) |

**Dúvidas para o dev** (opção recomendada primeiro):

- **TM-Q1 — Dicas.**
  - (a) Até 3 por dia; cada dica dá uma palavra mais próxima que a sua melhor, conta como palpite e aparece no compartilhar.
  - (b) Sem dicas.
  - (c) Dicas sem limite: estraga a comunidade, porque dá para chegar perto só com dicas.
- **TM-Q2 — Desistir.**
  - (a) Botão "Desistir e ver a palavra", com confirmação; conta como "Não acertou" e quebra a sequência, como na Tarja Preta.
  - (b) Sem desistência: quem trava não vê a palavra nem a comunidade.
- **TM-Q3 — Licenças.**
  - (a) Vetores do NILC (CC BY 4.0) e lemas do PortiLexicon-UD (MIT), com os créditos da seção 2.4.
  - (b) fastText Common Crawl (CC BY-SA 3.0): cobertura melhor do português do Brasil, mas o compartilha-igual conflita com a fila cifrada no repositório público.
- **TM-Q4 — Tamanho do ranking.**
  - (a) Posição exata de todo palpite: ~25 KB por desafio e ~1,4 MB no repositório a cada fila de 30 dias.
  - (b) Exata até a posição 1.000 e aproximada depois ("≈ 4.200"): ~15 KB e ~0,8 MB.

**Decisões técnicas tomadas aqui** (registradas; o dev pode pedir mudança): vocabulário de ~13,7 mil (TM-02); teto de 1.000 palpites (TM-10); faixas (TM-11); temperaturas (TM-12); reduções de plural e de feminino (seção 9.2); temas e avisos da curadoria (seção 8); marcador `2099-01-01` e `--estreia=` (TM-14).

## 13. Cabe no checklist da base sem tocar em arquivo comum

**Sim.** O PR cria e edita só arquivos de:

- `src/jogos/termometro/`;
- `api/_lib/jogos/termometro/`;
- `scripts/jogos/termometro/`;
- `docs/jogos/termometro/`;
- `docs/jogos/adr-011-termometro.md`;
- `api/_testes/termometro*.test.mjs`.

O script só **importa** `api/_lib/moderacao.js`. Não usa dependência nova: o leitor de safetensors é um cabeçalho de 8 bytes mais JSON, e `fetch` com `Range`, `crypto` e `zlib` são nativos. A estreia própria usa o `inicio` do módulo, que a base já tem.

**Ajustes de base:**

1. **Necessário só na documentação:** o item 5 do checklist do README diz "sem `inicio`", e a seção "Estreia conjunta e modo ensaio" e a D-08 falam só da estreia conjunta. Os dois passam a dizer que cada jogo novo estreia no dia em que chega à `main`, com o `inicio` da fila gravado no PR de release. Vai num PR de base de documentação, junto com o da Colmeia (CM-Q1), ou no PR de release.
2. **Opcional:** `--inicio=` no `fila-base.mjs` para os jogos diários (seção 4); o `--estreia=` do gancho já resolve.

## 14. Versão

Sem bump nos PRs de jogo (D-33). O jogo entra numa versão **minor** (1.18.0 ou a seguinte) no PR de release que o leva à `main`. Esse PR também roda o `--estreia=` com a data do merge.

## Fontes

- NILC-Embeddings, word2vec skip-gram 300d (CC BY 4.0): https://huggingface.co/nilc-nlp/word2vec-skip-gram-300d · artigo: https://aclanthology.org/W17-6615/ e https://arxiv.org/abs/1708.06025
- PortiLexicon-UD (MIT): https://github.com/LuceleneL/PortiLexicon-UD · artigo: https://aclanthology.org/2022.lrec-1.715
- fastText, vetores Common Crawl (CC BY-SA 3.0): https://fasttext.cc/docs/en/crawl-vectors.html
- CC BY 4.0, texto legal: https://creativecommons.org/licenses/by/4.0/legalcode · CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/legalcode · CC BY-SA 3.0: https://creativecommons.org/licenses/by-sa/3.0/legalcode

## Como ficou (diferenças do código)

- **Script.** O `--atualizar-modelo` ganhou `--sem-baixar` e `--nova-versao`. Não há `--comparar`: a comparação entre modelos (T6) não foi feita, por decisão do dev. Também existem `--exemplo` e `--estreia=`, que não se combinam entre si nem com `--saida=`, `--csv=` e `--relatorio=`.
- **Comparação com o exemplo.** `itensDoDia` devolve `palavra:<chave>` (a chave da palavra sem acento).
- **Exemplo.** A fila de exemplo usa um vocabulário inventado, a versão 0, e não a v1.
- **Vocabulário.** A v1 tem 13.641 palavras: eram 13.678, e a curadoria bloqueou mais 37 chaves (sexuais, vulgares e de preconceito) antes de qualquer fila real usar a v1.
- **Sigilo.** A palavra secreta nunca vai em texto, mas o ranking a revela (a posição 1 é ela): o ranking de um dia futuro é tão secreto quanto a palavra e só existe cifrado. A frase "não guarda a palavra, nem em texto nem cifrada", no topo deste plano, deve ser lida assim.
- **Estado da partida.** O estado guarda `daDica`: os ids que vieram de dica, para marcar a linha e o compartilhar.
- **Textos.** A mensagem da dica é própria (diferente da do palpite), e o contador mostra "Restam N palpites" perto do limite.

