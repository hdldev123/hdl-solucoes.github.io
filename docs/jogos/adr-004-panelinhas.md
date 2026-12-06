# ADR-004 — Panelinhas

Data: 2026-12-05 · Status: aceita · Produto: site-hdl · Base: [ADR-003](adr-003-motor-desafio-diario.md) · Decisões detalhadas: [panelinhas/PLANO.md](panelinhas/PLANO.md#2-decisões)

## Contexto

Panelinhas é o primeiro jogo diário sobre a base do ADR-003: 16 palavras, 4 grupos de 4 com um tema escondido, 4 erros. O dia vai inteiro ao aparelho e a partida roda no cliente.

## Decisão

1. **Conteúdo e jogada.** O aparelho recebe `{ palavras: string[16], grupos: [{ nivel, tema, itens }] }`, com `itens` como índices. A jogada é `{ palavras: [a, b, c, d] }`, comparada como conjunto (PN-01, PN-02).
2. **Registro mínimo.** Tentativa repetida e palavra de grupo achado são recusadas pelas regras, não entram no registro e não contam erro. O servidor recusa o registro que as traga (PN-03). `maxJogadas` é 7 (PN-05).
3. **Faltou uma.** Três palavras do mesmo grupo numa tentativa errada devolvem `quase` e contam erro (PN-04).
4. **O último grupo não se completa sozinho** (PN-09, decisão do dev).
5. **Ordem das 16 palavras** sorteada no gerador com `ordenarComChave` e igual para todos; "Embaralhar" é local e não vai ao registro (PN-06).
6. **Tecnologia.** O nível do grupo de tecnologia fica na fila e é conferido pelo gancho e pelo `validarFila`; não vai ao aparelho (PN-07).
7. **Comunidade em categorias** `0`, `1`, `2`, `3` e `x` (PN-08).
8. **Níveis** amarelo "Fácil", verde "Médio", azul "Difícil" e roxo "Muito difícil", sempre com o nome escrito (PN-12, decisão do dev).
9. **Sigilo.** A fila vai cifrada (AAD `panelinhas:fila:v1`); o exemplo público é inventado e o gancho recusa qualquer tema ou palavra igual a ele (PN-11).

## Consequências

- Nenhum arquivo comum muda: o jogo usa a `CascaDiaria`, `ordenarComChave`, `executarFilaDiaria` e `lerCsv` como estão.
- O conteúdo de hoje fica visível no aparelho (risco R5 do plano da base, aceito pelo dev).
- Mudar a regra do último grupo ou o `maxJogadas` muda a grade de compartilhar e o registro: só com nova versão das regras.
