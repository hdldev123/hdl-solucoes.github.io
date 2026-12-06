# ADR-009 — Tarja Preta

Data: 2026-12-05 · Status: aceita · Produto: site-hdl · Base: [ADR-003](adr-003-motor-desafio-diario.md) · Decisões detalhadas: [tarja-preta/PLANO.md](tarja-preta/PLANO.md#2-decisões)

## Contexto

Tarja Preta é um jogo diário sobre a base do ADR-003: o trecho inicial de um artigo da Wikipédia em português, com as palavras tapadas, e a pessoa descobre o título palpitando uma palavra por vez. O dia vai inteiro ao aparelho; o servidor refaz a partida com as regras puras e conta o resultado em faixas de palpites.

## Decisão

1. **Texto já dividido.** O script grava `partes` (separador, palavra, separador, …, sempre de tamanho ímpar) e o título dividido do mesmo jeito. Palavra é uma sequência máxima de letras, marcas e dígitos Unicode. Mudar o divisor no futuro não muda um dia já publicado (TP-01).
2. **Normalização** NFKD, sem marcas, minúsculas. Toda palavra normalizada cabe em `^[a-z0-9]{1,24}$`; o gancho e o `validarFila` recusam o dia que não cabe (TP-02).
3. **Só a forma exata revela.** Acento e maiúscula não contam; plural e flexão não se juntam (TP-03, decisão do dev TP-Q1).
4. **Palavras comuns abertas** (lista pública e fixa em `comuns.js`, 160 formas). Palpite nelas é recusado e não conta. Mudar a lista sobe `REGRAS.versao` (TP-04).
5. **Vitória** ao revelar todas as palavras do título que não são comuns (TP-05).
6. **Desistir** com confirmação encerra a partida como "Não revelou" e quebra a sequência (TP-06, decisão do dev TP-Q2).
7. **Teto de 400 palpites** (`maxJogadas` 400). O pior corpo do POST (400 palavras de 24 letras e um token de 2.048 caracteres) tem cerca de 12,9 KB, abaixo dos 16 KB da base, sem `limiteCorpo` próprio (TP-07).
8. **Registro compacto:** cada palpite é o texto normalizado; a desistência é `{ "desistir": true }` (TP-08).
9. **Comunidade em 15 faixas de palpites**, a última aberta e só de quem não revelou (`valor` 401) (TP-09).
10. **Busca na Wikipédia só na curadoria**, com um pedido por vez, intervalo de 500 ms, `maxlag=5` e o User-Agent `HDL-Jogos-Curadoria/1.0 (+https://www.hdlsolucoes.dev.br/jogos/)`, sem e-mail nem nome de pessoa (TP-11, TP-12, decisão do dev TP-Q4). O texto e a revisão ficam congelados em `artigos.json` (fora do git).
11. **Licença CC BY-SA 4.0.** Aviso desde o começo da partida; no fim, atribuição completa com links da revisão, do histórico e da licença, e a indicação das mudanças. Os links são montados no aparelho a partir de `pagina` e `revid` (TP-13, TP-14).
12. **Sigilo.** A fila vai cifrada (AAD `tarja-preta:fila:v1`); o exemplo público é inventado, sem links, e o gancho recusa a página que repita uma do exemplo (TP-15).
13. **Pessoas vivas** podem ser a resposta, exceto políticos em atividade e pessoas em polêmica atual: regra da curadoria (TP-Q3).

## Consequências

- Nenhum arquivo comum muda: o jogo usa a `CascaDiaria`, `executarFilaDiaria` e `lerCsv` como estão.
- A atribuição completa fica na revelação do jogo (e não no `creditos` da casca, que é estático e não conhece o artigo do dia).
- O conteúdo de hoje fica visível no aparelho (risco R5 do plano da base, aceito pelo dev).
- A fila cifrada pesa cerca de 200 KB no git a cada geração.
- Mudar a normalização, a lista de comuns ou o teto muda o registro: só com nova versão das regras.
