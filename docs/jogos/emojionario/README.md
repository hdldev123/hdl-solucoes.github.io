# Emojionário — vaga reservada

**Status:** vaga reservada. O jogo ainda não foi feito: plano a fazer, sem tela e sem API.

Jogo de adivinhar, a partir de emojis, um filme, novela, série, ditado ou expressão, com pistas que aparecem a cada erro.

| O quê | Valor |
|---|---|
| Slug e sigla | `emojionario` e `em` |
| Grupo no hub | Brasil e cultura |
| Ícone (`lucide-react`) | `Smile` |
| Onda de entrega | 1 |
| ADR reservada | `adr-005-emojionario.md` |

## Onde fica o código

- Cliente: `src/jogos/emojionario/` (`meta.js`, `regras.js`, `Jogo.tsx`; hoje são esqueletos com `pronto: false`).
- Servidor: `api/_lib/jogos/emojionario/jogo.js` (hoje `export default null`).
- Scripts da fila, se houver: `scripts/jogos/emojionario/fila.mjs` (exporta `executar(argv, deps)`) e `scripts/jogos/emojionario/dados/` (fora do git). Ainda não existem; nascem no PR do jogo.

## Decisões do dev para este jogo

- Conteúdo do dia: os emojis, a categoria, 4 opções, as pistas em ordem e a revelação, menos de 1 KB.
- Jogada: `palpite`. Errar descarta a opção e libera a próxima pista. Não se ganha por eliminação.
- Comunidade em categorias, pelo número de palpites.
- Só texto, sem cartaz nem logo. O validador limita a versão do Unicode dos emojis.

Detalhes no [esboço por jogo do plano](../diario/PLANO.md#12-esboço-por-jogo). O que a base já decidiu (3 rotas, orçamento, estreia conjunta, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Para o PR do jogo

Siga o [checklist](../README.md#novo-jogo-diário-checklist-do-pr). Crie nesta pasta `PLANO.md`, `api.yaml`, `curadoria.md` e `telas.md`, e troque este texto por um README do jogo pronto. Não escreva aqui nenhum desafio, resposta, palavra, preço ou item de fila real.
