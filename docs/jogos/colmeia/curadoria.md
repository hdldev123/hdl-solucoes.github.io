# Colmeia — curadoria

Colmeia **não tem fila nem CSV de dias**. As letras e a lista de cada dia saem do gerador, a partir da semente secreta do dia. Por isso a curadoria revisa o **dicionário inteiro**, que é público, e não os dias. Revisar o dicionário não revela nenhum dia (D-28). **Este documento não traz letra, palavra de dia nem exemplo de palavra do dicionário.**

## O que a curadoria decide

A qualidade de um dia depende de duas coisas: a lista do dia ter só palavras boas e o gerador só aceitar dias com 20 a 70 palavras. A segunda é automática. A primeira vem de 3 camadas e da revisão por 2 agentes.

| Camada | O que faz | Onde fica |
|---|---|---|
| Filtros do script | Corta por forma, grafia, tamanho, letras, frequência e classe (seção abaixo) | `scripts/jogos/colmeia/dicionario.mjs` |
| `contemPalavrao` | Primeira camada de bloqueio: palavrões, xingamentos e ofensas, com raízes | `api/_lib/moderacao.js` (o script só importa) |
| `bloqueio.mjs` | Segunda camada: chaves bloqueadas além da moderação | `scripts/jogos/colmeia/bloqueio.mjs` (versionado) |
| Revisão por 2 agentes | Lê o dicionário inteiro e marca o que escapou | Alimenta `bloqueio.mjs` e `acrescimos.mjs` |

## Como o dicionário é montado

O script lê `NOUN.tsv`, `ADJ.tsv` e `VERB.tsv` do PortiLexicon-UD e junta os lemas (a forma de dicionário). Descarta as linhas com `Foreign=Yes`. A **frequência do lema** é a melhor posição, no vocabulário do NILC, entre todas as formas dele. Fica o lema que cumpre tudo isto:

1. Só letras minúsculas do português: sem hífen, apóstrofo, dígito nem maiúscula.
2. Sem grafia anterior ao Acordo de 1990: trema; acento no ditongo aberto de paroxítona; `ôo`; `êem`; e a lista curta dos acentos diferenciais que caíram.
3. Tem 4 letras ou mais na chave.
4. Não usa k, w nem y (CM-04).
5. Usa no máximo 7 letras distintas.
6. Tem frequência até a posição 40.000 (CM-02). Particípio que só aparece como adjetivo precisa ficar até a posição 24.000.
7. Não está bloqueado por `contemPalavrao` nem por `bloqueio.mjs`.

Depois:

- A **chave** é a forma em NFD, sem marcas (`\p{M}`) e em minúsculas. Acento e cedilha não contam (CM-03). Lemas com a mesma chave viram uma entrada só. Fica a forma mais frequente e, no empate, a de menos diacríticos. A grafia anterior ao Acordo já sai antes, por filtro.
- O script soma `acrescimos.mjs` (cada acréscimo com justificativa).
- Marca como **pangrama escolhível** a palavra com exatamente 7 letras distintas e frequência até a posição 20.000. O gerador só sorteia o pangrama do dia entre elas.
- Grava `api/_lib/jogos/colmeia/dicionario.gerado.js`: uma forma por linha, em ordem da chave, com `*` no começo do pangrama escolhível. O módulo traz o SHA-256 do texto, e o gerador confere o SHA-256 antes de gerar qualquer dia.

Antes da revisão, o dicionário tinha 10.486 palavras. Depois dela, o dicionário v1 tem **8.800 palavras**. O terminal mostra só contagens por filtro.

## Critérios da revisão

Os 2 revisores leem o dicionário inteiro, em blocos de 500, e marcam:

| Marca | O que é |
|---|---|
| Ofensivo ou vulgar | Xingamento, palavra de baixo calão, termo depreciativo |
| Sexual | Termo sexual ou erótico |
| Preconceito | Termo que discrimina por origem, cor, gênero, orientação, deficiência ou religião |
| Tema pesado | Violência, crime, doença grave, drogas pesadas e morte violenta |
| Nome próprio, sigla ou abreviação | O que escapou do léxico |
| Só de Portugal, arcaica ou rara demais | Palavra que a pessoa média no Brasil não reconhece |
| Grafia antiga, estrangeirismo ou forma flexionada | O que escapou dos filtros |

**Regra de concordância:** a marcação de um revisor só entra com a concordância do outro. A saída vai para `bloqueio-revisao.mjs` (o que sai, que o `bloqueio.mjs` junta à lista escrita à mão) e para `acrescimos.mjs` (o que entra, cada um com `{ forma, motivo }`). Os arquivos são versionados.

### Resultado da revisão do dicionário v1 (2026-12-13)

| Etapa | Palavras |
|---|---|
| Marcadas pelo revisor 1 | 1.657 |
| Marcadas pelo revisor 2 | 1.551 |
| Marcadas pelos dois | 1.452 |
| Marcadas só por um e aceitas pelo outro | 234 (78 + 156) |
| Recusadas pelo outro (ficam) | 70 |
| **Saem do dicionário** | **1.686** |

Por categoria: rara demais 1.112; flexionada 148; nome próprio, sigla ou abreviação 141; estrangeirismo 116; só de Portugal 87; tema pesado 41; sexual 26; preconceito 7; ofensivo 4; arcaica 4. A maior parte das "raras" são verbos que o léxico cria a partir de substantivos e que não se usam. Nas categorias ofensivo, sexual, preconceito e tema pesado, a dúvida vale como bloqueio.

A revisão também trocou a regra da colisão de chave: antes ficava a forma com menos diacríticos, e palavras comuns apareciam sem o acento por dividirem a chave com uma rara. Agora fica a mais frequente.

## Arquivos de revisão

`npm run jogos:fila -- colmeia --revisao` grava, em `scripts/jogos/colmeia/dados/` (fora do git):

| Arquivo | Conteúdo |
|---|---|
| `revisao.csv` | Forma, chave, classes, posição de frequência e se é pangrama |
| `revisao-blocos/bloco-NN.txt` | As mesmas palavras em blocos de 500, uma por linha, com `*` no pangrama escolhível |
| `revisao-descartadas.csv` | O que saiu por bloqueio ou por colisão de chave, com o motivo |

Nada disso vai para o repositório nem para o terminal.

## Acréscimos

`acrescimos.mjs` guarda formas de dicionário que o léxico guarda de outro jeito (por exemplo, o que só se usa no plural ou tem forma única). Cada uma tem um motivo escrito. O script confere cada acréscimo contra os mesmos filtros de letras e de bloqueio e ignora o que já está no dicionário. O acréscimo fica sem posição de frequência e nunca é pangrama escolhível.

## Se escapar uma palavra num dia publicado

1. Pause o jogo com `JOGOS_PAUSADOS`, se for grave.
2. Corrija na **v2** do dicionário, com `desde` num dia futuro. Nunca mude o texto da v1 depois da estreia: o dia de hoje e os dias já jogados não podem mudar (CM-07).
3. As remoções e os acréscimos da v2 entram sobre o texto da v1, no mesmo arquivo.

Passo a passo em [adr-010-colmeia.md](../adr-010-colmeia.md#como-criar-a-v2).

## Licenças

| Fonte | Licença | O que o PR cumpre |
|---|---|---|
| PortiLexicon-UD (NILC/C4AI-USP), commit `315e063da1f89c89e2097c6e72428ebefb9ab1d1` | MIT, "Copyright (c) 2023 Lucelene Lopes" | Texto MIT completo no cabeçalho de `dicionario.gerado.js` e no README da Colmeia; a tela traz o copyright, o nome da licença e o link |
| Vocabulário do NILC-Embeddings (`vocab.txt` do word2vec skip-gram 300), revisão `6a0c2e7204cf769c46bc37d1f7dd0ad824602ff2` | CC BY 4.0 | Crédito, link da licença e aviso de mudança nos créditos da tela e no README. Texto da tela: "Palavras comuns escolhidas pela frequência do NILC-Embeddings (Hartmann et al., 2017; licença CC BY 4.0). A frequência foi usada só para escolher as palavras mais comuns." |

Não há compartilha-igual nem obrigação de abrir o código. Publicar o dicionário inteiro no repositório público é permitido pelas duas licenças. O aparelho recebe só a lista do dia, e os créditos aparecem na tela.

**Ponto de atenção (decidido na CM-Q4):** o PortiLexicon-UD foi feito a partir do Unitex-PB, que saiu sob a LGPLLR. O Unitex-PB também é do NILC, e os autores publicaram o léxico novo sob MIT. O jogo segue a licença declarada no repositório do léxico. O dev decidiu usar o PortiLexicon-UD e a frequência do NILC.

## Como conferir sem ver dias

- `npm run jogos:fila -- colmeia --medir`: gera 365 dias com a semente de ensaio, confere cada um (conteúdo válido, nada bloqueado) e mostra só tempos e contagens.
- `npm run jogos:fila -- colmeia --verificar`: gera os próximos 30 dias com a semente real, confere o mesmo e mostra só "30 dias ok", a faixa de palavras por dia e o maior tempo.
- `npm test`: os testes da Colmeia repetem a conferência em 365 dias de ensaio e travam o dicionário e o gerador com valores congelados.
