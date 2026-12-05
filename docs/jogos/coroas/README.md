# Coroas — vaga reservada

**Status:** vaga reservada. O jogo ainda não foi feito: plano a fazer, sem tela e sem API.

Quebra-cabeça de lógica em tabuleiro com regiões de cor, em que cada região, linha e coluna recebe uma coroa.

| O quê | Valor |
|---|---|
| Slug e sigla | `coroas` e `cr` |
| Grupo no hub | Lógica |
| Ícone (`lucide-react`) | `Crown` |
| Onda de entrega | 2 |
| ADR reservada | `adr-008-coroas.md` |

## Onde fica o código

- Cliente: `src/jogos/coroas/` (`meta.js`, `regras.js`, `Jogo.tsx`; hoje são esqueletos com `pronto: false`).
- Servidor: `api/_lib/jogos/coroas/jogo.js` (hoje `export default null`).
- Scripts da fila, se houver: `scripts/jogos/coroas/fila.mjs` (exporta `executar(argv, deps)`) e `scripts/jogos/coroas/dados/` (fora do git). Ainda não existem; nascem no PR do jogo.

## Decisões do dev para este jogo

- Sem fila: o tabuleiro sai da semente secreta do dia, derivada de `JOGOS_CHAVE_FILAS`. O gerador é versionado.
- Jogada: `resolver`, com as posições e o tempo medido no aparelho. As regras conferem a solução e a plausibilidade do tempo.
- Comunidade em faixas de tempo, com percentil e sem ranking nem apelido.
- Regiões identificáveis também sem cor (letra ou padrão).

Detalhes no [esboço por jogo do plano](../diario/PLANO.md#12-esboço-por-jogo). O que a base já decidiu (3 rotas, orçamento, estreia conjunta, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Para o PR do jogo

Siga o [checklist](../README.md#novo-jogo-diário-checklist-do-pr). Crie nesta pasta `PLANO.md`, `api.yaml`, `curadoria.md` e `telas.md`, e troque este texto por um README do jogo pronto. Não escreva aqui nenhum desafio, resposta, palavra, preço ou item de fila real.
