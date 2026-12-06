# Colmeia — vaga reservada

**Status:** vaga reservada. O jogo ainda não foi feito: plano a fazer, sem tela e sem API.

Jogo de formar o maior número de palavras com 7 letras, sempre usando a letra central.

| O quê | Valor |
|---|---|
| Slug e sigla | `colmeia` e `cm` |
| Grupo no hub | Palavras |
| Ícone (`lucide-react`) | `Hexagon` |
| Onda de entrega | 3 |
| ADR reservada | `adr-010-colmeia.md` |

## Onde fica o código

- Cliente: `src/jogos/colmeia/` (`meta.js`, `regras.js`, `Jogo.tsx`; hoje são esqueletos com `pronto: false`).
- Servidor: `api/_lib/jogos/colmeia/jogo.js` (hoje `export default null`).
- Scripts da fila, se houver: `scripts/jogos/colmeia/fila.mjs` (exporta `executar(argv, deps)`) e `scripts/jogos/colmeia/dados/` (fora do git). Ainda não existem; nascem no PR do jogo.

## Decisões do dev para este jogo

- Sem fila: as letras saem da semente secreta do dia. O gerador é versionado.
- A lista de palavras fica só no servidor, carregada por `import()` literal, e serve para gerar o dia.
- O aparelho manda as palavras achadas, e o servidor confere cada uma e recalcula os pontos.
- A licença da lista de palavras precisa de atribuição na tela.

Detalhes no [esboço por jogo do plano](../diario/PLANO.md#12-esboço-por-jogo). O que a base já decidiu (3 rotas, orçamento, estreia conjunta, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Para o PR do jogo

Siga o [checklist](../README.md#novo-jogo-diário-checklist-do-pr). Crie nesta pasta `PLANO.md`, `api.yaml`, `curadoria.md` e `telas.md`, e troque este texto por um README do jogo pronto. Não escreva aqui nenhum desafio, resposta, palavra, preço ou item de fila real.
