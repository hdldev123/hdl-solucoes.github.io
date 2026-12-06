# Panelinhas

**Status:** pronto. Fila real de 30 dias gerada e cifrada; entra no ar na estreia conjunta dos jogos diários.

Jogo diário de 16 palavras que formam 4 grupos de 4, cada um com um tema escondido. A pessoa escolhe 4 palavras e envia; quatro erros encerram a partida.

| O quê | Valor |
|---|---|
| Slug e sigla | `panelinhas` e `pn` |
| Grupo no hub | Palavras |
| Ícone (`lucide-react`) | `LayoutGrid` |
| Onda de entrega | 1 |
| ADR | [adr-004-panelinhas.md](../adr-004-panelinhas.md) |

## Onde fica o código

| O quê | Onde |
|---|---|
| Regras puras (`REGRAS`) | `src/jogos/panelinhas/regras.js` |
| Tela, textos, compartilhar e CSS (`pn-`) | `src/jogos/panelinhas/` (`Jogo.tsx`, `textos.js`, `compartilhar.js`, `panelinhas.css`) |
| Definição no servidor | `api/_lib/jogos/panelinhas/jogo.js` (`validar-fila.js`, `fila.exemplo.js`, `fila.gerada.js`) |
| Gancho da fila | `scripts/jogos/panelinhas/fila.mjs` e `csv.mjs`; dados em `scripts/jogos/panelinhas/dados/` (fora do git) |
| Testes | `src/jogos/panelinhas/*.test.mjs`, `scripts/jogos/panelinhas/fila.test.mjs`, `api/_testes/panelinhas.test.mjs` |

## Documentos

- [PLANO.md](PLANO.md): decisões (PN-01 a PN-12), regras, fila, telas e testes.
- [api.yaml](api.yaml): forma do `conteudo` e das `jogadas`.
- [curadoria.md](curadoria.md): critério e formato do CSV da fila.
- [telas.md](telas.md): telas, acessibilidade e 360 px.

O que a base já decidiu (3 rotas, orçamento, estreia conjunta, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Fila

Comandos (`npm run jogos:fila -- panelinhas ...`): sem opção gera a fila final cifrada; `--rascunho` aceita fila incompleta; `--verificar` confere a fila publicada. O terminal mostra só contagens. O CSV e o relatório ficam fora do git. Nenhum documento, PR ou commit cita palavra, tema ou grupo da fila real.
