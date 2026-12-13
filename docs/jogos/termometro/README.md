# Termômetro

**Status:** pronto, aguardando o PR de release. A fila real de 30 dias já foi gerada e cifrada na branch do jogo, com a chave, depois da revisão dos dois revisores ([curadoria](curadoria.md)). O jogo estreia como #1 no dia em que o PR de release o levar à `main`; até lá o `inicio` fica no marcador `2099-01-01`.

Jogo diário de descobrir a palavra secreta do dia, um substantivo comum, a mesma para todo mundo. A pessoa digita palpites, e cada palpite mostra a **posição de proximidade de sentido** em relação à secreta, numa lista com todas as palavras do jogo: 1 é a própria secreta, 2 é a mais próxima, e assim por diante. A proximidade é calculada antes, fora do site, com um modelo aberto de vetores de palavras em português. Não há IA por partida. O resultado é o número de palpites, comparado com o de quem jogou no dia.

| O quê | Valor |
|---|---|
| Slug e sigla | `termometro` e `tm` |
| Grupo no hub | Palavras |
| Ícone (`lucide-react`) | `Thermometer` |
| Onda de entrega | 3 |
| ADR | [adr-011-termometro.md](../adr-011-termometro.md) |

## Onde fica o código

| O quê | Onde |
|---|---|
| Regras puras (`REGRAS`, ranking, dica, faixas) | `src/jogos/termometro/regras.js` |
| Busca do palpite, temperatura e compartilhar | `src/jogos/termometro/` (`busca.js`, `temperatura.js`, `compartilhar.js`) |
| Tela, textos e CSS (`tm-`) | `src/jogos/termometro/` (`Jogo.tsx`, `textos.js`, `termometro.css`) |
| Metadados do hub (inclui o `inicio`) | `src/jogos/termometro/meta.js` |
| Vocabulário público (palavras, uma por id) | `src/jogos/termometro/vocabulario.v1.gerado.js`, carregado por `import()` no pedaço do jogo |
| Total e SHA-256 de cada vocabulário | `src/jogos/termometro/vocabulario-info.gerado.js` (pequeno: as regras e o servidor importam só ele) |
| Vocabulário inventado do ensaio | `src/jogos/termometro/vocabulario.exemplo.gerado.js` |
| Definição no servidor | `api/_lib/jogos/termometro/jogo.js` (`validar-fila.js`, `fila.exemplo.js`, `fila.gerada.js`) |
| Gancho da fila, vocabulário e ranking | `scripts/jogos/termometro/` (`fila.mjs`, `vocabulario.mjs`, `ranking.mjs`, `safetensors.mjs`, `fontes.mjs`, `exemplo.mjs`, `bloqueio.mjs`) |
| CSV da curadoria, fontes e vetores (fora do git) | `scripts/jogos/termometro/dados/` e `scripts/jogos/termometro/fontes/` |
| Testes | `src/jogos/termometro/*.test.mjs`, `scripts/jogos/termometro/*.test.mjs` e `api/_testes/termometro*.test.mjs` |

## Documentos

- [PLANO.md](PLANO.md): decisões (TM-01 a TM-16 e as respostas TM-Q1 a TM-Q4), regras, fila, telas e testes.
- [api.yaml](api.yaml): forma do `conteudo` e das `jogadas`.
- [curadoria.md](curadoria.md): critérios da palavra do dia, CSV, relatório e licenças.
- [telas.md](telas.md): telas, busca do palpite, acessibilidade e 360 px.
- [../adr-011-termometro.md](../adr-011-termometro.md): decisão de arquitetura.

O que a base já decidiu (3 rotas, orçamento, estreia, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Decisões do dev

| Dúvida | Resposta |
|---|---|
| TM-Q1 | (a) Até 3 dicas por dia. Cada dica conta como palpite |
| TM-Q2 | (a) Desistir, com confirmação. Conta como "Não acertou" |
| TM-Q3 | (a) Vetores word2vec skip-gram 300 do NILC (CC BY 4.0) e lemas do PortiLexicon-UD (MIT) |
| TM-Q4 | (a) Posição exata de todo palpite |

A comparação entre modelos (T6) não foi feita: o dev escolheu o word2vec.

## Sigilo

A palavra secreta não vai em texto na fila. Como o ranking a revela (ela é a posição 1), o ranking de um dia futuro é tão secreto quanto ela e só existe cifrado. Cada dia guarda só a posição de cada palavra do vocabulário em relação à secreta, e a fila inteira vai cifrada (AAD `termometro:fila:v1`, chave `JOGOS_CHAVE_FILAS`). A palavra do dia é a que está na posição 1. O aparelho recebe só o ranking de hoje. Quem abrir a resposta da API pode achar a posição 1: é o risco R5 da base, aceito pelo dev. Dias futuros nunca saem do servidor.

**Nenhum documento, teste, PR ou saída de script traz palavra secreta, vizinho dela ou item da fila real.** O terminal mostra só contagens, datas e caminhos. O relatório fica em `dados/` (fora do git).

## Estreia

O jogo estreia no dia em que o PR de release o levar à `main`. Ele usa o `inicio` do módulo da fila.

- **Ao gerar a fila:** o gancho troca `inicio: null` pelo marcador `2099-01-01`. A `staging` fica em ensaio (vocabulário e fila inventados, selo "Ensaio"), e a produção mostra "Sem desafio".
- **No PR de release:** rode `npm run jogos:fila -- termometro --estreia=AAAA-MM-DD` com a data do merge (dia de Brasília). A opção grava a data no módulo da fila e em `src/jogos/termometro/meta.js`. Não precisa da chave. O jogo estreia como #1 nesse dia.
- **A opção `--estreia=`** só aceita data de hoje em diante e só troca um `inicio` que seja `null`, o marcador ou uma data que ainda não chegou. Depois do início, a data não muda mais.
- **Nunca deixe `inicio: null`** com fila real. Um teste do jogo recusa. Com `null`, valeria a estreia conjunta, e a produção começaria no meio da fila.
- Faça o merge de manhã. A versão do site é a do PR de release.

## Comandos

```bash
npm run jogos:fila -- termometro --atualizar-modelo               # baixa as fontes, monta o vocabulário v1 e os vetores
npm run jogos:fila -- termometro --atualizar-modelo --sem-baixar  # monta de novo com o que já está em fontes/
npm run jogos:fila -- termometro --exemplo                        # gera a fila de exemplo (aberta) e o vocabulário inventado
npm run jogos:fila -- termometro --rascunho                       # aceita fila incompleta
npm run jogos:fila -- termometro                                  # final: 30 dias, tudo revisado, fila cifrada
npm run jogos:fila -- termometro --verificar                      # confere a fila publicada
npm run jogos:fila -- termometro --estreia=AAAA-MM-DD             # no PR de release: define o início
```

| Opção | O que faz | O que aparece no terminal |
|---|---|---|
| `--atualizar-modelo` | Baixa para `fontes/` os arquivos do PortiLexicon-UD no commit fixado, o `vocab.txt` e só as 100.000 primeiras linhas da matriz do modelo (um pedido `Range`). Monta o vocabulário e grava `vocabulario.v1.gerado.js`, `vocabulario-info.gerado.js` e os vetores normalizados em `fontes/`. Recusa trocar a v1 publicada (SHA-256 diferente) | Contagens, tamanhos e SHA-256 |
| `--sem-baixar` | Junto com `--atualizar-modelo`: usa o que já está em `fontes/` | Igual |
| `--nova-versao` | Junto com `--atualizar-modelo`: cria a v2, v3 e assim por diante, em vez de recusar | Igual |
| `--exemplo` | Gera `fila.exemplo.js` (aberta) e o vocabulário inventado do ensaio, sem rede e sem chave, a partir de `dados/fila.exemplo.csv` e `dados/vocabulario.exemplo.csv` | A contagem de dias e de palavras |
| `--estreia=AAAA-MM-DD` | Define o `inicio` (seção acima) | A data e o número de dias da fila |
| `--rascunho`, `--csv=`, `--saida=`, `--relatorio=`, `--forcar`, `--verificar` | As opções comuns da base | Só contagens |

Depois de gerar a fila, o gancho aplica o marcador do `inicio`. O `--verificar` avisa quando o `inicio` ainda é o marcador: "defina a data no PR de release com --estreia=AAAA-MM-DD". O download das fontes só acontece na máquina de quem gera. Usa só `https`, `User-Agent` genérico, tempo limite e teto de tamanho, com endereços fixos.

## Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `JOGOS_CHAVE_FILAS` | Chave que cifra a fila e decifra no servidor. Só a geração da fila real e o `--verificar` precisam dela. Crie com `npm run jogos:fila -- --gerar-chave` |

O `--atualizar-modelo`, o `--exemplo` e o `--estreia=` não usam a chave. Sem a chave em produção e na prévia, o jogo responde "sem desafio".

## Licenças das fontes

| Fonte | Licença | Uso |
|---|---|---|
| NILC-Embeddings, word2vec skip-gram 300 (Hartmann et al., STIL 2017), revisão `6a0c2e7204cf769c46bc37d1f7dd0ad824602ff2` | CC BY 4.0 | Os vetores, usados só na geração. O site não os distribui |
| PortiLexicon-UD (NILC/C4AI-USP), commit `315e063da1f89c89e2097c6e72428ebefb9ab1d1` | MIT, "Copyright (c) 2023 Lucelene Lopes" | Os lemas e a classe. O vocabulário vai ao aparelho |

Crédito da CC BY 4.0, que vai nos créditos da tela, neste README e no cabeçalho de `vocabulario.v1.gerado.js`: "Proximidade calculada pela HDL com os vetores word2vec do NILC-Embeddings (Hartmann et al., 2017), licença CC BY 4.0. Mudança: as posições foram calculadas a partir dos vetores." O aviso MIT completo fica na constante exportada `LICENCAS` do módulo do vocabulário e em "Créditos e licenças" na tela. Detalhes em [curadoria.md](curadoria.md#licenças).

## Licenças

O vocabulário público e a tela de créditos levam os avisos abaixo (o mesmo texto da constante `LICENCAS` de `src/jogos/termometro/vocabulario.v1.gerado.js`).

**PortiLexicon-UD (NILC e C4AI-USP, https://github.com/LuceleneL/PortiLexicon-UD), licença MIT:**

```text
MIT License

Copyright (c) 2023 Lucelene Lopes

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

**NILC-Embeddings (word2vec skip-gram 300d), licença CC BY 4.0:** Proximidade calculada pela HDL com os vetores word2vec do NILC-Embeddings (Hartmann et al., 2017), disponíveis em [https://huggingface.co/nilc-nlp/word2vec-skip-gram-300d](https://huggingface.co/nilc-nlp/word2vec-skip-gram-300d), sob a licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Mudança: as posições foram calculadas a partir dos vetores; os vetores em si não são distribuídos pelo site.

## Mudar o vocabulário

O vocabulário v1 é **congelado**: o ranking aponta para ids, e trocar a lista embaralharia os dias já gerados. Qualquer mudança vira o vocabulário v2 (`--nova-versao`), e cada dia da fila diz qual vocabulário usa. Passo a passo em [adr-011-termometro.md](../adr-011-termometro.md#como-criar-a-v2).
