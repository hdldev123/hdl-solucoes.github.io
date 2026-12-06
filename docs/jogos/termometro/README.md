# Termômetro — vaga reservada

**Status:** vaga reservada. O jogo ainda não foi feito: plano a fazer, sem tela e sem API.

Jogo de descobrir a palavra secreta do dia, em que cada palpite mostra o quão perto está do sentido da secreta.

| O quê | Valor |
|---|---|
| Slug e sigla | `termometro` e `tm` |
| Grupo no hub | Palavras |
| Ícone (`lucide-react`) | `Thermometer` |
| Onda de entrega | 3 |
| ADR reservada | `adr-011-termometro.md` |

## Onde fica o código

- Cliente: `src/jogos/termometro/` (`meta.js`, `regras.js`, `Jogo.tsx`; hoje são esqueletos com `pronto: false`).
- Servidor: `api/_lib/jogos/termometro/jogo.js` (hoje `export default null`).
- Scripts da fila, se houver: `scripts/jogos/termometro/fila.mjs` (exporta `executar(argv, deps)`) e `scripts/jogos/termometro/dados/` (fora do git). Ainda não existem; nascem no PR do jogo.

## Decisões do dev para este jogo

- Conteúdo do dia: a palavra secreta e a proximidade pré-calculada offline com um modelo aberto, sem IA por partida.
- O vocabulário público vai no pedaço JS do jogo, com cache longo.
- O servidor refaz o registro de palpites e confere se o último é a secreta.
- Comunidade em faixas do número de palpites. A licença do modelo precisa de atribuição na tela.

Detalhes no [esboço por jogo do plano](../diario/PLANO.md#12-esboço-por-jogo). O que a base já decidiu (3 rotas, orçamento, estreia conjunta, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Para o PR do jogo

Siga o [checklist](../README.md#novo-jogo-diário-checklist-do-pr). Crie nesta pasta `PLANO.md`, `api.yaml`, `curadoria.md` e `telas.md`, e troque este texto por um README do jogo pronto. Não escreva aqui nenhum desafio, resposta, palavra, preço ou item de fila real.
