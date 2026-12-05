# Tarja Preta — vaga reservada

**Status:** vaga reservada. O jogo ainda não foi feito: plano a fazer, sem tela e sem API.

Jogo de descobrir o título de um artigo da Wikipédia em português a partir do trecho inicial com palavras cobertas por tarja.

| O quê | Valor |
|---|---|
| Slug e sigla | `tarja-preta` e `tp` |
| Grupo no hub | Palavras |
| Ícone (`lucide-react`) | `EyeOff` |
| Onda de entrega | 2 |
| ADR reservada | `adr-009-tarja-preta.md` |

## Onde fica o código

- Cliente: `src/jogos/tarja-preta/` (`meta.js`, `regras.js`, `Jogo.tsx`; hoje são esqueletos com `pronto: false`).
- Servidor: `api/_lib/jogos/tarja-preta/jogo.js` (hoje `export default null`).
- Scripts da fila, se houver: `scripts/jogos/tarja-preta/fila.mjs` (exporta `executar(argv, deps)`) e `scripts/jogos/tarja-preta/dados/` (fora do git). Ainda não existem; nascem no PR do jogo.

## Decisões do dev para este jogo

- Conteúdo do dia: título e trecho inicial do artigo, já dividido no script, de 3 a 6 KB.
- Cada palpite é resolvido no aparelho. O servidor refaz o registro e confere se o título foi descoberto.
- Comunidade em faixas do número de palpites.
- Crédito CC BY-SA 4.0 no fim, com link da revisão e dos autores.

Detalhes no [esboço por jogo do plano](../diario/PLANO.md#12-esboço-por-jogo). O que a base já decidiu (3 rotas, orçamento, estreia conjunta, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Para o PR do jogo

Siga o [checklist](../README.md#novo-jogo-diário-checklist-do-pr). Crie nesta pasta `PLANO.md`, `api.yaml`, `curadoria.md` e `telas.md`, e troque este texto por um README do jogo pronto. Não escreva aqui nenhum desafio, resposta, palavra, preço ou item de fila real.
