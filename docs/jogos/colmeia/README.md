# Colmeia

**Status:** no ar a partir de 13/12/2026 (versão 1.19.0), como #1 nesse dia. Não tem fila: as letras e a lista de palavras de cada dia saem da semente do dia. O dicionário v1 está congelado (`scripts/jogos/colmeia/publicado.mjs`): qualquer mudança nele vira v2 com `desde` num dia futuro.

Jogo diário de palavras. A colmeia tem 7 letras, uma delas no centro. A pessoa forma palavras de 4 letras ou mais, sempre com a letra do centro, e pode repetir letra. Valem só formas de dicionário (substantivo e adjetivo no masculino singular, verbo no infinitivo), sem nome próprio. Acento e cedilha não contam. A palavra que usa as 7 letras é o **pangrama** e vale mais. A pontuação sobe por níveis, e o resultado é o percentual da pontuação máxima do dia, comparado com o de quem jogou.

| O quê | Valor |
|---|---|
| Slug e sigla | `colmeia` e `cm` |
| Grupo no hub | Palavras |
| Ícone (`lucide-react`) | `Hexagon` |
| Onda de entrega | 3 |
| ADR | [adr-010-colmeia.md](../adr-010-colmeia.md) |

## Onde fica o código

| O quê | Onde |
|---|---|
| Letras, chave sem acento, máscara e pontos | `src/jogos/colmeia/letras.js` |
| Regras puras (`REGRAS`, níveis, `avaliarTentativa`) | `src/jogos/colmeia/regras.js` |
| Metadados do hub (inclui o `inicio`) | `src/jogos/colmeia/meta.js` |
| Tela, textos, compartilhar e CSS (`cm-`) | `src/jogos/colmeia/` (`Jogo.tsx` e os arquivos de apoio) |
| Definição no servidor | `api/_lib/jogos/colmeia/jogo.js` |
| Gerador v1 | `api/_lib/jogos/colmeia/gerador.js` |
| Dicionário (gerado, público) | `api/_lib/jogos/colmeia/dicionario.gerado.js` |
| Script do dicionário, medição e verificação | `scripts/jogos/colmeia/` (`fila.mjs`, `dicionario.mjs`, `baixar.mjs`, `fontes.mjs`, `bloqueio.mjs`, `acrescimos.mjs`, `publicado.mjs`) |
| Dados de revisão e fontes baixadas (fora do git) | `scripts/jogos/colmeia/dados/` e `scripts/jogos/colmeia/fontes/` |
| Testes | `src/jogos/colmeia/*.test.mjs`, `scripts/jogos/colmeia/*.test.mjs` e `api/_testes/colmeia*.test.mjs` |

## Documentos

- [PLANO.md](PLANO.md): decisões (CM-01 a CM-17 e as respostas CM-Q1 a CM-Q4), regras, gerador, script, telas e testes.
- [api.yaml](api.yaml): forma do `conteudo` e das `jogadas`.
- [curadoria.md](curadoria.md): revisão do dicionário, bloqueio, acréscimos e licenças.
- [telas.md](telas.md): telas, textos, acessibilidade e 360 px.
- [../adr-010-colmeia.md](../adr-010-colmeia.md): decisão de arquitetura.

O que a base já decidiu (3 rotas, orçamento, estreia, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Decisões do dev

| Dúvida | Resposta |
|---|---|
| CM-Q1 | (a) O jogo gerado ganha o `conteudo.inicio` (ajuste da base). A Colmeia estreia como #1 no dia em que chega à `main`, com o marcador `2099-01-01` até o PR de release |
| CM-Q2 | (a) Botão "Encerrar o dia" e encerramento automático da partida de ontem |
| CM-Q3 | (a) Vence toda partida encerrada. A sequência vira "dias jogados" |
| CM-Q4 | (a) PortiLexicon-UD (MIT) e frequência do NILC (CC BY 4.0) |

## Sigilo e semente

As letras e as palavras do dia saem da semente secreta do dia, derivada de `JOGOS_CHAVE_FILAS` (rótulo `hdl-jogos:semente:colmeia:real:v1`). O dicionário é público, mas não revela nenhum dia: sem a chave, ninguém sabe quais 7 letras caem em qual data. Sem a chave, em produção e na prévia, o jogo responde "sem desafio" (`indisponivel`). Na máquina do dev e no ensaio vale a semente de ensaio (pública). **Nenhum documento, teste, PR ou saída de script mostra letra ou palavra de um dia.**

O aparelho recebe só o dia de hoje: as 7 letras, a central e a lista do dia em claro. Quem abrir a resposta da API vê as palavras de hoje. É o risco R5 da base, aceito pelo dev. O dicionário inteiro e os dias futuros nunca saem do servidor.

## Estreia

O jogo estreia no dia em que o PR de release o levar à `main`.

- **No PR do jogo:** `conteudo.inicio` em `api/_lib/jogos/colmeia/jogo.js` e `inicio` em `src/jogos/colmeia/meta.js` ficam em `2099-01-01`. A `staging` fica em ensaio (semente pública e selo "Ensaio"), e a produção não mostra o jogo.
- **No PR de release:** troque as duas datas pela data do merge (dia de Brasília). As duas precisam ser iguais, e um teste da base confere. O jogo estreia como #1 nesse dia.
- **Se a release atrasar:** troque a data no mesmo PR. Antes do início não há dia publicado. Depois do início, a data não muda mais.
- **No mesmo PR de release:** grave em `scripts/jogos/colmeia/publicado.mjs` o `sha256` de `DICIONARIO_V1`. Dali em diante o script recusa gerar outro texto para a v1.
- Faça o merge de manhã, para o #1 ter o dia inteiro. A versão do site é a do PR de release.

## Comandos

```bash
npm run jogos:fila -- colmeia --atualizar-dicionario                  # baixa as fontes, monta e grava o dicionário
npm run jogos:fila -- colmeia --atualizar-dicionario --sem-baixar     # monta de novo com o que já está em fontes/
npm run jogos:fila -- colmeia --revisao [--sem-baixar]                # grava os arquivos de revisão em dados/
npm run jogos:fila -- colmeia --medir                                 # 365 dias com a semente de ensaio: só tempos e contagens
npm run jogos:fila -- colmeia --verificar                             # próximos 30 dias com a semente REAL: só "30 dias ok"
```

| Opção | O que faz | O que aparece no terminal |
|---|---|---|
| `--atualizar-dicionario` | Baixa as fontes fixadas para `fontes/` e confere o SHA-256 de cada uma. Monta o dicionário e grava `dicionario.gerado.js`. Recusa trocar a v1 depois de publicada | Contagens por filtro, o total e o início do SHA-256 |
| `--sem-baixar` | Junto com `--atualizar-dicionario` ou `--revisao`: usa o que já está em `fontes/` | Igual |
| `--revisao` | Grava `dados/revisao.csv`, os blocos em `dados/revisao-blocos/` e `dados/revisao-descartadas.csv` para os 2 revisores. Sozinha, não troca o módulo | O caminho e as contagens |
| `--medir` | Gera 365 dias com a semente de ensaio e confere cada um | Tempos e contagens |
| `--verificar` | Gera os próximos 30 dias com a semente real e confere cada um. Sai com código 1 se a chave faltar ou algum dia falhar | "30 dias ok", faixa de palavras por dia e o maior tempo |

`--medir` e `--verificar` não se combinam com as outras opções. Sem opção válida, o script mostra o uso e sai com código 1. O terminal nunca mostra letra nem palavra. Rode `--verificar` depois de configurar a chave (`npm run jogos:fila -- --gerar-chave`) e antes da estreia.

## Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `JOGOS_CHAVE_FILAS` | Chave secreta da semente real. Só o servidor e o `--verificar` leem. Sem ela, em produção e na prévia, o jogo responde "sem desafio" |
| `JOGOS_PAUSADOS` | Lista de jogos pausados da base. Serve para tirar a Colmeia do ar se uma palavra imprópria escapar da revisão |

O `--atualizar-dicionario` e o `--medir` não usam a chave.

## Licenças das fontes

| Fonte | Licença | Uso |
|---|---|---|
| PortiLexicon-UD (Lopes, Duran, Fernandes e Pardo, LREC 2022; NILC/C4AI-USP), commit `315e063da1f89c89e2097c6e72428ebefb9ab1d1` | MIT. "Copyright (c) 2023 Lucelene Lopes" | As palavras e a classe. O texto completo está abaixo e no cabeçalho de `dicionario.gerado.js`; a tela traz o copyright, o nome da licença e o link |
| Vocabulário do NILC-Embeddings (Hartmann et al., STIL 2017), revisão `6a0c2e7204cf769c46bc37d1f7dd0ad824602ff2` | CC BY 4.0 | Só a ordem de frequência, para escolher palavras comuns. Nenhum número foi copiado. Mudança: só a ordem foi lida, para filtrar |

Texto dos créditos da tela: "Palavras do PortiLexicon-UD (NILC/C4AI-USP; Copyright (c) 2023 Lucelene Lopes; licença MIT). Palavras comuns escolhidas pela frequência do NILC-Embeddings (Hartmann et al., 2017; licença CC BY 4.0). A frequência foi usada só para escolher as palavras mais comuns. Letras e lista geradas por algoritmo para o dia." Detalhes em [curadoria.md](curadoria.md#licenças).

### Licenças

**PortiLexicon-UD** (MIT), texto completo:

```text
MIT License

Copyright (c) 2023 Lucelene Lopes

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**Vocabulário do NILC-Embeddings** (Hartmann et al., STIL 2017), revisão `6a0c2e7204cf769c46bc37d1f7dd0ad824602ff2`: licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Mudança: só a ordem de frequência das palavras foi lida, para escolher as mais comuns. Nenhum número do vocabulário foi copiado.

**Tamanho do dicionário v1:** 8.800 palavras (SHA-256 do texto começa com `c4e9df4b8783`). O módulo `dicionario.gerado.js` tem 76 KB em disco e cerca de 30 KB em gzip.

## Mudar o gerador ou o dicionário

A v1 nunca muda: **a versão é o dicionário mais o algoritmo**. Mudar qualquer um dos dois muda os tabuleiros, e isso vira a v2 com `desde` num dia futuro. Um teste guarda o SHA-256 do dicionário v1 e o do dia gerado por 8 sementes fixas. Passo a passo em [adr-010-colmeia.md](../adr-010-colmeia.md#como-criar-a-v2).
