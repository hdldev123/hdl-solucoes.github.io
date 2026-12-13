# Termômetro — curadoria da fila

A fila tem 30 dias, mais reservas. Um agente monta os dias e dois revisores leem o relatório de cada um. **Este documento não traz palavra secreta, vizinho de palavra secreta nem item da fila.** O conteúdo fica só no CSV e no relatório, os dois fora do git. A fila publicada é cifrada. A palavra não vai em texto, mas o ranking a revela, então o ranking de um dia futuro é tão secreto quanto ela.

## O que a curadoria decide

O que faz um dia ruim é a palavra secreta ter vizinhos estranhos: ofensivos, de Portugal demais ou sem relação com o sentido. Por isso os revisores leem a palavra **e** os 30 vizinhos mais próximos de cada dia, no relatório.

## Critérios da palavra secreta

1. Substantivo que crianças e adultos usam no dia a dia, de preferência concreto.
2. Frequência até a posição 10.000 no vocabulário do NILC (o script recusa acima disso).
3. Sem tema sensível: doença, morte, violência, política, religião, sexo e drogas.
4. Sem marca e sem palavra de Portugal.
5. Fora do bloqueio (`contemPalavrao` e `bloqueio.mjs`).
6. Palavra do vocabulário v1, na forma exata, com acento.
7. Nenhuma palavra repete a da fila de exemplo pública. A base recusa isso na fila real.
8. Palavra diferente em cada dia da fila.

## Revisão

1. Um agente monta 30 dias e reservas em `dados/fila.csv`.
2. Dois revisores leem o relatório. Cada um aprova a palavra e os vizinhos de cada dia. Vizinhos estranhos, ofensivos ou de Portugal demais reprovam o dia. A palavra reprovada vira reserva ou é trocada.
3. Só entra `revisado = sim` com os dois de acordo.
4. Ninguém relata conteúdo ao dev. A geração com a chave é feita pelo dev, ou por agente na máquina dele, com saída só de contagens.

Como a tela de fim mostra as 100 mais próximas, a curadoria confere as posições 2 a 101 de cada palavra, e não só as 30 do relatório.

### Resultado da fila de lançamento (2026-12-13)

| Etapa | Dias | Reservas |
|---|---|---|
| Montados pelo curador (rodada 1) | 30 | 6 |
| Aprovados pelos dois revisores na rodada 1 | 23 | 4 |
| Reprovados por pelo menos um | 7 | 2 |
| Reservas aprovadas que viraram dia | 4 | — |
| Linhas novas na rodada 2, todas aprovadas pelos dois | 3 | 6 |
| **Fila final, `revisado = sim`** | **30** | **6** |

- Motivos das reprovações, em categoria: vizinho de violência ou crime entre os 100 mostrados; conotação sexual por roupa íntima e partes do corpo; termo de guerra entre os 10 primeiros, com muitos termos de Portugal; vizinhança dominada por jargão; vizinhos fracos ou sem relação.
- Temas nos 30 dias: 12 dos 14, nenhum em dois dias seguidos e nenhum mais de 4 vezes. Transporte e corpo ficaram sem dia, porque nenhuma palavra desses temas passou no critério.
- O curador acrescentou 37 chaves ao bloqueio do jogo (32 sexuais ou vulgares e 5 de preconceito), antes de qualquer fila real usar o vocabulário v1. O vocabulário passou de 13.678 para 13.641 palavras.
- A fila real foi gerada cifrada com 30 dias, com o início provisório `2099-01-01`. O PR de release grava a data com `--estreia=`.

## Formato do CSV

Arquivo `scripts/jogos/termometro/dados/fila.csv`, UTF-8, uma linha por dia.

| Coluna | Regra |
|---|---|
| `id` | Inteiro maior ou igual a 1, único |
| `dia` | Vazio (reserva: é conferida e não entra na fila) ou inteiro de 1 a 400, único |
| `palavra` | Existe no vocabulário v1 na forma exata; é substantivo no PortiLexicon-UD; frequência até a posição 10.000; fora do bloqueio; não repete |
| `tema` | Um de: comida, casa, natureza, animais, corpo, profissões, objetos, lugares, transporte, esporte e lazer, tempo e clima, roupas, escola e trabalho, música e arte |
| `revisado` | `sim` ou `nao`. O modo final exige `sim` |
| `nota` | Opcional. Justifica um aviso. O gancho a ignora |

Regras entre linhas:

- O mesmo tema em 2 dias seguidos é erro.
- Mais de 5 vezes o mesmo tema nos 30 primeiros dias é aviso.
- No modo final, os dias vão de 1 a N sem lacuna, com N de pelo menos 30.

As mensagens de erro citam linha e coluna, nunca o valor.

## Avisos do relatório

Os avisos aparecem só no relatório. Eles não impedem a geração, mas os revisores precisam olhar cada um.

| Aviso | Quando |
|---|---|
| Vizinhos fracos | A similaridade da posição 2 fica abaixo de 0,40 |
| Fácil por derivação | 3 ou mais dos 10 vizinhos mais próximos começam com as mesmas 5 letras da chave da secreta |
| Pouco comum | A frequência fica acima da posição 5.000 |

## Relatório

`dados/relatorio.md` (fora do git) traz, para cada dia, a palavra, o tema, os 30 vizinhos com a similaridade e os avisos. Fica só no arquivo. O terminal mostra só contagens.

## Vocabulário

O vocabulário v1 é público e não revela nenhum dia. Ele tem 13.641 palavras (substantivos, adjetivos e verbos na forma de dicionário) e cumpre tudo isto:

- lema do PortiLexicon-UD, sem `Foreign=Yes` e sem grafia anterior ao Acordo;
- só letras (hífen não entra);
- forma mais usada do lema até a posição 40.000 no `vocab.txt` do NILC;
- o próprio lema entre as 100.000 primeiras linhas do modelo, para ter um vetor bem treinado e caber no download parcial;
- não bloqueado por `contemPalavrao` nem por `bloqueio.mjs`. **Palavra bloqueada nunca aparece na lista de mais próximas.**

O texto do vocabulário fica em ordem de chave sem acento e, dentro da mesma chave, da palavra mais frequente para a menos frequente. Quando duas palavras têm a mesma chave, o palpite sem acento vale para a primeira. O id de cada palavra é a posição dela na lista. Mudar a lista exige o vocabulário v2.

## Como o ranking é calculado

O script calcula a similaridade do cosseno entre o vetor da secreta e o de cada palavra do vocabulário (vetores normalizados), em ordem decrescente. O empate vai para o menor id. A posição 1 é sempre a secreta. O resultado é a posição de cada id, em inteiros de 16 bits, em base64. Ranking completo: cada palpite tem posição exata.

## Fila de exemplo

A fila de exemplo é pública e aberta, com 3 dias. Ela usa um **vocabulário inventado** (versão 0), sem relação com o modelo, e só vale no ensaio. É gerada por `npm run jogos:fila -- termometro --exemplo`, a partir de `dados/fila.exemplo.csv` e `dados/vocabulario.exemplo.csv`, que são versionados. A base recusa palavra do exemplo na fila real. O vocabulário de exemplo nunca vale no modo final.

## Licenças

| Fonte | Licença | O que o PR cumpre |
|---|---|---|
| NILC-Embeddings, word2vec skip-gram 300 (Hartmann et al., STIL 2017), revisão `6a0c2e7204cf769c46bc37d1f7dd0ad824602ff2` | CC BY 4.0 | Crédito, link da licença e aviso de mudança nos créditos da tela, no README e no cabeçalho do módulo do vocabulário: "Proximidade calculada pela HDL com os vetores word2vec do NILC-Embeddings (Hartmann et al., 2017), licença CC BY 4.0. Mudança: as posições foram calculadas a partir dos vetores." |
| PortiLexicon-UD (NILC/C4AI-USP), commit `315e063da1f89c89e2097c6e72428ebefb9ab1d1` | MIT, "Copyright (c) 2023 Lucelene Lopes" | O vocabulário vai ao aparelho. O aviso MIT completo fica na constante exportada `LICENCAS` do módulo, que o minificador não apaga, em "Créditos e licenças" na tela e no README |

**Por que a CC BY 4.0 serve com a fila cifrada.** A fila vai cifrada para o repositório público, e o ranking de cada dia é material adaptado dos vetores. A CC BY 4.0 proíbe medida tecnológica de proteção só sobre o material licenciado, ou seja, os vetores, que o site não redistribui. Para o material adaptado, ela só pede que a licença de quem adapta não impeça os outros de cumprirem a CC BY. Cifrar o ranking não fere isso. As licenças CC BY-SA proíbem medida tecnológica também sobre o material adaptado, e por isso o fastText ficou de fora.

**Ponto de atenção (decidido na TM-Q3):** o corpus do NILC inclui textos com direitos (notícias, legendas, livros), e o NILC publicou os vetores sob CC BY 4.0. O PortiLexicon-UD vem do Unitex-PB (LGPLLR), também do NILC, e foi publicado sob MIT. O jogo segue as licenças declaradas. O dev decidiu usar o modelo do NILC e o PortiLexicon-UD.

## Comandos

```bash
npm run jogos:fila -- termometro --rascunho   # aceita menos dias e revisado = nao
npm run jogos:fila -- termometro              # final: 30 dias, tudo revisado, fila cifrada
npm run jogos:fila -- termometro --verificar  # confere a fila publicada
```

O relatório (`dados/relatorio.md`) mostra o que reprovou. O terminal mostra só contagens. A geração com a chave é do dev. O comando exige `JOGOS_CHAVE_FILAS` (crie com `npm run jogos:fila -- --gerar-chave`).
