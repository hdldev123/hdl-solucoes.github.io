# Panelinhas — vaga reservada

**Status:** vaga reservada. O jogo ainda não foi feito: plano a fazer, sem tela e sem API.

Jogo de agrupar 16 palavras em 4 grupos com um tema em comum, de dificuldades diferentes.

| O quê | Valor |
|---|---|
| Slug e sigla | `panelinhas` e `pn` |
| Grupo no hub | Palavras |
| Ícone (`lucide-react`) | `LayoutGrid` |
| Onda de entrega | 1 |
| ADR reservada | `adr-004-panelinhas.md` |

## Onde fica o código

- Cliente: `src/jogos/panelinhas/` (`meta.js`, `regras.js`, `Jogo.tsx`; hoje são esqueletos com `pronto: false`).
- Servidor: `api/_lib/jogos/panelinhas/jogo.js` (hoje `export default null`).
- Scripts da fila, se houver: `scripts/jogos/panelinhas/fila.mjs` (exporta `executar(argv, deps)`) e `scripts/jogos/panelinhas/dados/` (fora do git). Ainda não existem; nascem no PR do jogo.

## Decisões do dev para este jogo

- Conteúdo do dia: 16 palavras e 4 grupos (tema, nível de 1 a 4, palavras), cerca de 1 KB.
- Jogada: `tentar` com 4 palavras distintas. Tentativa repetida não conta erro. 4 erros encerram a partida.
- Comunidade em categorias, pelo número de erros.
- Mistura brasileira de temas e exatamente 1 grupo de tecnologia por dia, conferido pelo validador.

Detalhes no [esboço por jogo do plano](../diario/PLANO.md#12-esboço-por-jogo). O que a base já decidiu (3 rotas, orçamento, estreia conjunta, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Para o PR do jogo

Siga o [checklist](../README.md#novo-jogo-diário-checklist-do-pr). Crie nesta pasta `PLANO.md`, `api.yaml`, `curadoria.md` e `telas.md`, e troque este texto por um README do jogo pronto. Não escreva aqui nenhum desafio, resposta, palavra, preço ou item de fila real.
