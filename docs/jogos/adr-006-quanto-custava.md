# ADR-006 — Quanto Custava?: regra dos 5% em inteiros e correção pelo IPCA feita na geração da fila

Data: 2026-12-05 · Status: aceita · Produto: site-hdl · Base: [ADR-003](adr-003-motor-desafio-diario.md) · Decisões detalhadas: [quanto-custava/PLANO.md](quanto-custava/PLANO.md#2-decisões)

## Contexto

O Quanto Custava? é um jogo diário em que a pessoa chuta o preço de um item em outro ano, em reais. Cada chute recebe "mais caro" ou "mais barato", são 6 chutes e acerta quem chegar a 5% do preço. O dev pediu duas coisas além do esboço da base: mostrar a faixa das dicas durante o jogo e, no fim, mostrar quanto o preço seria hoje, corrigido pela inflação.

O aparelho joga sozinho e o servidor refaz a partida com as mesmas regras (ADR-003). O repositório é público e a fila vai cifrada.

## Decisão

1. **A regra dos 5% usa só inteiros.** Preço e chute são centavos inteiros e o acerto é `20 × |chute − preço| ≤ preço`. Não há erro de ponto flutuante, e o aparelho e o servidor concordam. O preço mínimo é R$ 0,20, para 5% nunca ser menos de 1 centavo.
2. **A jogada é `{ centavos }`**, de 1 a 999.999.999. O teto é fixo e não revela o preço. Chute repetido é recusado e não gasta chute.
3. **A correção pela inflação é calculada no gancho, na hora de gerar a fila.** `corrigido = preço × índice(mês de referência) ÷ índice(período do item)`, com o IPCA número-índice do IBGE (SIDRA, tabela 1737, variável 2266). O resultado (`corrigidoCentavos` e `refCorrecao`) vai dentro do dia cifrado. O servidor e o aparelho só mostram o valor.
4. **A série do IPCA é dado público versionado** (`scripts/jogos/quanto-custava/ipca.json`, com fonte, URL, data da coleta e último mês), renovada por `--atualizar-ipca`, que não imprime conteúdo da fila. O mês de referência é o último da série na hora de gerar.
5. **Atualizar a série não é mudar um dia publicado.** A proteção de dia publicado compara só enunciado, preço, explicação, fonte e link.
6. **O link da fonte é só `https://`**, conferido no gancho e na `validarFila`, e o aparelho só o usa no `href` se começar com `https://` (abre em nova aba, com `rel="noopener noreferrer"`).
7. **Nenhum arquivo comum muda**: o jogo cabe nas pastas dele, mais este documento e `api/_testes/quanto-custava.test.mjs`.

## Alternativas descartadas

- **Margem em ponto flutuante** (`Math.abs(c - p) / p <= 0.05`): pode divergir na borda entre aparelhos.
- **Conta da inflação no aparelho ou no servidor**: exigiria levar a série ao navegador (cerca de 560 meses) ou lê-la na função, sem ganho.
- **Atualizar a série a cada geração, sem arquivo versionado**: a fila deixaria de ser reproduzível e dependeria da rede.
- **Não corrigir pela inflação** (recomendação inicial do plano): o dev preferiu mostrar o valor de hoje.

## Consequências

- O gancho depende de `ipca.json`: sem ele, ou com um período sem índice, a fila não é gerada e a mensagem cita linha e coluna.
- `periodo_ipca` em 1994 só vale de `1994-07` em diante (antes, a moeda não era o real e o índice não é comparável); o gancho recusa `1994` e os meses anteriores.
- O valor corrigido é aproximado ("cerca de") e muda quando a série é atualizada antes de uma geração nova.
- Itens com preço de um único mês pedem `periodo_ipca` no formato `AAAA-MM`; preços do ano todo, `AAAA`.
