# Quanto Custava? — vaga reservada

**Status:** vaga reservada. O jogo ainda não foi feito: plano a fazer, sem tela e sem API.

Jogo de estimar o preço de um item comum em um ano passado, com dicas de "mais caro" ou "mais barato".

| O quê | Valor |
|---|---|
| Slug e sigla | `quanto-custava` e `qc` |
| Grupo no hub | Brasil e cultura |
| Ícone (`lucide-react`) | `Coins` |
| Onda de entrega | 1 |
| ADR reservada | `adr-006-quanto-custava.md` |

## Onde fica o código

- Cliente: `src/jogos/quanto-custava/` (`meta.js`, `regras.js`, `Jogo.tsx`; hoje são esqueletos com `pronto: false`).
- Servidor: `api/_lib/jogos/quanto-custava/jogo.js` (hoje `export default null`).
- Scripts da fila, se houver: `scripts/jogos/quanto-custava/fila.mjs` (exporta `executar(argv, deps)`) e `scripts/jogos/quanto-custava/dados/` (fora do git). Ainda não existem; nascem no PR do jogo.

## Decisões do dev para este jogo

- Conteúdo do dia: item sem marca, unidade, ano, preço, fonte pública e recorte, menos de 1 KB.
- Jogada: `chute` em centavos. O jogo acerta a até 5% do preço.
- Comunidade em categorias, pelo número de chutes.
- Cada item precisa de fonte pública, com licença e citação.

Detalhes no [esboço por jogo do plano](../diario/PLANO.md#12-esboço-por-jogo). O que a base já decidiu (3 rotas, orçamento, estreia conjunta, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Para o PR do jogo

Siga o [checklist](../README.md#novo-jogo-diário-checklist-do-pr). Crie nesta pasta `PLANO.md`, `api.yaml`, `curadoria.md` e `telas.md`, e troque este texto por um README do jogo pronto. Não escreva aqui nenhum desafio, resposta, palavra, preço ou item de fila real.
