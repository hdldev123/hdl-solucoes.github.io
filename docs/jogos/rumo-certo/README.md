# Rumo Certo — vaga reservada

**Status:** vaga reservada. O jogo ainda não foi feito: plano a fazer, sem tela e sem API.

Jogo de descobrir um município brasileiro com pistas de distância, direção, estado, região, população e litoral.

| O quê | Valor |
|---|---|
| Slug e sigla | `rumo-certo` e `rc` |
| Grupo no hub | Brasil e cultura |
| Ícone (`lucide-react`) | `Compass` |
| Onda de entrega | 2 |
| ADR reservada | `adr-007-rumo-certo.md` |

## Onde fica o código

- Cliente: `src/jogos/rumo-certo/` (`meta.js`, `regras.js`, `Jogo.tsx`; hoje são esqueletos com `pronto: false`).
- Servidor: `api/_lib/jogos/rumo-certo/jogo.js` (hoje `export default null`).
- Scripts da fila, se houver: `scripts/jogos/rumo-certo/fila.mjs` (exporta `executar(argv, deps)`) e `scripts/jogos/rumo-certo/dados/` (fora do git). Ainda não existem; nascem no PR do jogo.

## Decisões do dev para este jogo

- Conteúdo do dia: só o código IBGE da resposta.
- A tabela pública de municípios vai no pedaço JS do jogo, por `import()` de um JSON gerado, com cache longo.
- O servidor confere só o registro de palpites e não precisa da tabela.
- Comunidade em categorias, pelo número de tentativas.

Detalhes no [esboço por jogo do plano](../diario/PLANO.md#12-esboço-por-jogo). O que a base já decidiu (3 rotas, orçamento, estreia conjunta, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Para o PR do jogo

Siga o [checklist](../README.md#novo-jogo-diário-checklist-do-pr). Crie nesta pasta `PLANO.md`, `api.yaml`, `curadoria.md` e `telas.md`, e troque este texto por um README do jogo pronto. Não escreva aqui nenhum desafio, resposta, palavra, preço ou item de fila real.
