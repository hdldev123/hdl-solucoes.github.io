# ADR-009 — Tarja Preta

Data: 2026-12-05 · Status: aceita · Produto: site-hdl · Base: [ADR-003](adr-003-motor-desafio-diario.md) · Decisões detalhadas: [tarja-preta/PLANO.md](tarja-preta/PLANO.md#2-decisões) e, para as dicas, [tarja-preta/PLANO-dicas.md](tarja-preta/PLANO-dicas.md#2-decisões)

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

## Dicas (2026-12-13)

Contexto: o jogo está no ar desde 2026-12-06, e o dev pediu até 5 dicas por dia, escritas pela curadoria, abertas uma por vez, da mais vaga à mais específica, cada uma somando 5 palpites. Detalhes e as outras decisões (TPD-01 a TPD-17) estão no [PLANO-dicas.md](tarja-preta/PLANO-dicas.md). As quatro abaixo mexem nas decisões 7 e 8 desta ADR ou criam regra nova.

1. **Teto na contagem (TPD-03).** A contagem é palpites + 5 × dicas. A vitória vale a contagem, e o teto de 400 vale para a contagem. A dica só é aceita se depois dela sobrar pelo menos 1 palpite (contagem atual de no máximo 394). Assim nenhum vencedor passa de 400, ninguém que revelou o título cai na faixa "Não revelou" (`valor` 401), e as faixas e a comunidade não mudam. `maxJogadas` continua 400 (o máximo só acontece sem dicas).
2. **`REGRAS.versao` continua 1 (TPD-05).** Registro sem dica dá o mesmo resultado nas regras de antes e nas de agora (mesmo fim, mesmos palpites); a regra nova só aceita mais uma jogada, `{ "dica": true }`. Subir a versão faria o aparelho descartar a partida de quem está jogando no dia do deploy. Efeitos: o servidor refaz o envio pendente de ontem sem diferença; um aparelho com o JS antigo ignora o campo `dicas`, joga sem dica e é aceito; um aparelho novo diante de dia sem dicas não mostra o bloco, e o servidor recusa a dica. Não é compatível voltar a produção para a versão sem dicas num dia em que alguém usou dica (a partida é descartada e o envio, recusado); nesse caso, pause o jogo até o dia seguinte.
3. **Forma da dica (TPD-07).** Texto NFC, sem espaço nas pontas nem espaço duplo, de 10 a 100 caracteres, uma linha, só letras latinas, algarismos, espaço e pontuação comum. Sem nada que pareça link, as 5 diferentes entre si e **nenhuma palavra do título** (forma normalizada, fora das palavras comuns). O `validarFila` confere no servidor e no gancho; as mensagens citam dia e dica, nunca o texto. A tela mostra a dica como texto, sem HTML. Palavra parecida e cópia do trecho são só aviso do gancho, e os dois revisores decidem.
4. **`DICAS_DESDE` (TPD-09).** Constante de `scripts/jogos/tarja-preta/fila.mjs` (`AAAA-MM-DD` ou `null`). Dia com data anterior sai sem dicas, mesmo que o CSV tenha; dia com data igual ou posterior sai com as 5, e o modo final as exige. `null` significa nenhuma dica. A regra "só dia que ainda não foi ao ar ganha dicas" fica no git, sem conteúdo, e a proteção de dia publicado da base cobre o resto.

Respostas do dev:

- **TPD-Q1, confirmação ao abrir a dica:** **sem confirmação**. O botão já diz "+5 palpites", como o Termômetro, e fica longe do campo de palpite.
- **TPD-Q2, quando a fila com dicas é gerada:** **no PR de release 1.20.0, no dia do merge na `main`, com `DICAS_DESDE` no dia seguinte.** O PR das dicas vai com `DICAS_DESDE = null` e não muda nada em produção sozinho.

Consequências:

- Nenhum arquivo comum muda, e não há comando novo no Redis: a dica roda no aparelho, e o `POST resultado` continua com o mesmo número de comandos.
- O pior corpo do POST não cresce (cada dica tira 5 palpites do teto), então o limite de 16 KB da base continua bastando.
- A dica de hoje fica visível no aparelho, como o título de hoje (risco R5, aceito).
- A fila cifrada cresce com as dicas (algumas dezenas de KB em base64, por estimativa do plano).
