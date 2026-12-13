# ADR-011 — Termômetro

Data: 2026-12-06 · Status: aceita · Produto: site-hdl · Base: [ADR-003](adr-003-motor-desafio-diario.md) · Decisões detalhadas: [termometro/PLANO.md](termometro/PLANO.md#3-decisões) · Jogo de fila, como a [Tarja Preta](adr-009-tarja-preta.md)

## Contexto

Termômetro é um jogo diário sobre a base do ADR-003. Há uma palavra secreta por dia, um substantivo comum, a mesma para todo mundo. A pessoa digita palpites, e cada palpite mostra a **posição de proximidade de sentido** em relação à secreta, numa lista com todas as palavras do jogo: 1 é a secreta, 2 é a mais próxima.

A proximidade é calculada antes, fora do site, com um modelo aberto de vetores de palavras em português. Não há IA por partida. A fila tem 30 dias, com curadoria de agentes e 2 revisores. A partida roda no aparelho, e o servidor a refaz com as regras puras a partir de um registro de até 16 KB.

O repositório é público. Por isso a palavra secreta nunca vai em texto: a fila guarda só a posição de cada palavra do vocabulário em relação à secreta. Como esse ranking revela a palavra (a posição 1 é ela), o ranking de um dia futuro é tão secreto quanto a palavra e só existe cifrado.

## Decisão

1. **Modelo** (TM-01, TM-Q3 (a)): NILC-Embeddings, word2vec skip-gram, 300 dimensões (Hartmann et al., STIL 2017), licença **CC BY 4.0**, revisão `6a0c2e7204cf769c46bc37d1f7dd0ad824602ff2`. **A comparação entre modelos (T6) não foi feita:** o dev escolheu o word2vec. GloVe, fastText e wang2vec do NILC também são CC BY 4.0 e servem, mas ficam como reserva.
2. **Lemas:** PortiLexicon-UD (NILC/C4AI-USP), licença **MIT**, commit `315e063da1f89c89e2097c6e72428ebefb9ab1d1` (TM-Q3 (a)).
3. **Vocabulário v1, congelado** (TM-02): lemas de substantivo, adjetivo e verbo, sem estrangeirismo e sem grafia anterior ao Acordo, só letras, forma mais usada até a posição 40.000, com o próprio lema nas 100.000 primeiras linhas do modelo e fora do bloqueio. Tem 13.641 palavras. O SHA-256 fica em `vocabulario-info.gerado.js`. Mudar a lista exige o vocabulário v2, e cada dia da fila diz qual vocabulário usa. O id de cada palavra é a posição dela na lista.
4. **Texto do vocabulário** em ordem de chave sem acento e, dentro da mesma chave, da mais frequente para a menos frequente (TM-03). Na chave repetida, vale a primeira.
5. **Ranking completo do dia** (TM-04, TM-Q4 (a)): a posição exata de cada id, de 1 a N, em inteiros de 16 bits little-endian, em base64. A posição de todo palpite é exata. O custo é de cerca de 25 KB por dia em brotli e de cerca de 1,4 MB no histórico do git a cada fila de 30 dias gerada.
6. **Cálculo do ranking** (fora do site): similaridade do cosseno entre o vetor da secreta e o de cada palavra, com vetores normalizados, em ordem decrescente. Empate pelo menor id. A posição 1 é sempre a secreta.
7. **Dia da fila** `{ dia, vocab, ranking }`, **sem a palavra** (TM-05). `paraOAparelho(d)` devolve `{ vocab, total, ranking }`. A fila cifrada usa o AAD `termometro:fila:v1`.
8. **Só o servidor tem o ranking de dias futuros.** O aparelho recebe o ranking inteiro de hoje e acha a posição de um palpite sem pedir nada ao servidor: digitado, id pelo vocabulário, posição pelo ranking. A palavra não aparece como texto em nenhuma resposta. Quem achar o id na posição 1 e a palavra no vocabulário descobre a de hoje: é o risco R5 da base, aceito pelo dev.
9. **Palpite vira id no aparelho** (TM-06), pela função pura `buscar`, fora das regras: forma exata com acento; senão a chave sem acento; senão a redução de plural e de feminino; senão "Não conheço essa palavra."
10. **Jogadas são inteiros** (TM-07): id maior ou igual a 0 é palpite, `-1` é dica e `-2` é desistir.
11. **Dicas** (TM-08, TM-Q1 (a)): até 3 por dia. **Cada dica conta como palpite.** A dica dá a primeira palavra ainda não tentada a partir da posição `max(2, floor(ref ÷ 2))`, em que `ref` é a menor posição já vista, limitada a 1.000 (sem palpite, 1.000). Nunca dá a secreta. É determinística: o servidor refaz igual.
12. **Desistir** (TM-09, TM-Q2 (a)): botão com confirmação, que conta como "Não acertou" e quebra a sequência.
13. **Até 1.000 palpites**, com as dicas (TM-10). O milésimo sem acerto encerra como "Não acertou". `maxJogadas` é 1.001, com a desistência. Pior caso do corpo do POST: cerca de 8,1 KB, metade dos 16 KB da base. Sem `limiteCorpo` próprio.
14. **Comunidade em 15 faixas do número de palpites** (TM-11), `melhorMenor: true`, limites `[5, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 300, 500, 1000]`. "Não acertou" tem `valor` 1001 e cai sozinho na última faixa.
15. **Temperatura pela posição** (TM-12): 1 Acertou; 2 a 10 Fervendo; 11 a 100 Muito quente; 101 a 500 Quente; 501 a 2.000 Morno; 2.001 a 5.000 Frio; acima de 5.000 Gelado. Cor, texto e largura da barra (escala logarítmica) aparecem juntos.
16. **Revelação** (TM-13): a palavra do dia, "As 10 palavras mais próximas" e "Ver as 100 mais próximas", tiradas do ranking e do vocabulário.
17. **Curadoria** (TM-15): substantivo do dia a dia, com frequência até a posição 10.000, tema de uma lista fixa, e 2 revisores que leem os 30 vizinhos no relatório.
18. **Compartilhar sem palavras** (TM-16): o resultado e a contagem de palpites por temperatura.
19. **Estreia própria** (TM-14): ver abaixo.
20. **Sigilo.** Nenhum documento, teste, relatório de agente ou saída de script traz palavra secreta, vizinho dela ou item da fila. O terminal mostra só contagens.

## Licenças

| Licença | Pede | Onde o PR cumpre |
|---|---|---|
| CC BY 4.0 (NILC) | Crédito, link da licença e aviso de mudança | Créditos da tela, README e cabeçalho do módulo do vocabulário: "Proximidade calculada pela HDL com os vetores word2vec do NILC-Embeddings (Hartmann et al., 2017), licença CC BY 4.0. Mudança: as posições foram calculadas a partir dos vetores." |
| MIT (PortiLexicon-UD) | Aviso de copyright e de permissão em toda cópia ou parte substancial | O vocabulário vai ao aparelho, que é parte substancial da lista. O aviso MIT completo fica numa constante exportada do módulo (`LICENCAS`), que o minificador não apaga, em "Créditos e licenças" na tela e no README |

**Por que a CC BY 4.0 serve com a fila cifrada.** A fila vai cifrada para o repositório público, e o ranking de cada dia é material adaptado dos vetores. A CC BY 4.0 proíbe medida tecnológica de proteção só sobre o material licenciado, os vetores, que o site não redistribui. Para o material adaptado, ela só pede que a licença de quem adapta não impeça os outros de cumprirem a CC BY. Cifrar o ranking não fere isso. A CC BY-SA 4.0 e a CC BY-SA 3.0 proíbem medida tecnológica sobre o material adaptado.

O corpus do NILC inclui textos com direitos (notícias, legendas, livros), e o NILC publicou os vetores sob CC BY 4.0. O PortiLexicon-UD vem do Unitex-PB (LGPLLR), também do NILC, e foi publicado sob MIT. O dev aceitou seguir as licenças declaradas.

## Estreia própria

A regra do dev é que cada jogo estreia no dia em que chega à `main`. O Termômetro usa o `inicio` do módulo da fila, que a base já tem: ele vale só para o jogo e vence a estreia conjunta (D-08).

1. **Ao gerar a fila**, o gancho (`scripts/jogos/termometro/fila.mjs`) troca `inicio: null` pelo marcador `2099-01-01`. Só mexe no arquivo do próprio jogo e não mexe num `inicio` que já seja uma data. A `staging` fica em ensaio e ninguém vê dia real antes da estreia.
2. **No PR de release**, `npm run jogos:fila -- termometro --estreia=AAAA-MM-DD` grava a data do merge (dia de Brasília) no módulo da fila e em `src/jogos/termometro/meta.js`, que precisam ser iguais. A opção não precisa da chave, só aceita data de hoje em diante e só troca um `inicio` que seja `null`, o marcador ou uma data que ainda não chegou. O jogo estreia como #1 nesse dia.
3. Se a release atrasar, roda-se de novo com a data nova. Depois do início, a data não muda mais, e a proteção de dia publicado da base passa a valer.
4. Se o merge acontecer antes da data, o hub **não** mostra o cartão (o `visibilidade.js` lê `meta.inicio`, que ainda está no futuro). Só quem abre a página direta do jogo vê "Estreia em DD/MM" até o dia. Faça o merge de manhã.

| Ambiente | Antes do `inicio` | A partir do `inicio` |
|---|---|---|
| Produção | "Sem desafio" ("Estreia em DD/MM") | Fila real, #1 no dia do `inicio` |
| Prévia (`staging` e branch do jogo) | Ensaio, com a fila de exemplo, selo e a situação da fila real | Fila real |
| Máquina do dev | Ensaio | Real com a chave; exemplo sem ela |

**Nunca deixe `inicio: null` com fila real depois de 06/12.** Com `null`, vale a estreia conjunta, e a produção começaria no dia N da fila, a `staging` serviria dias reais e a base trataria os dias 1 a N como publicados. Um teste do jogo recusa módulo real com `inicio: null`.

Enquanto `fila.gerada.js` for `null`, não há `inicio`, e a prévia fica em modo real sem fila: o jogo responde "Indisponível". Gere a fila real **na branch do jogo, antes do merge na `staging`**.

A versão do site é a do PR de release. Os PRs de jogo não mudam a versão (D-33).

## Consequências

- **Nenhum arquivo comum muda.** O jogo usa a `CascaDiaria`, `executarFilaDiaria` e `lerCsv` como estão. O script só importa `api/_lib/moderacao.js`. Não usa dependência nova: o leitor de safetensors é um cabeçalho de 8 bytes mais JSON, e `fetch` com `Range`, `crypto` e `zlib` são nativos.
- **Pacote.** O vocabulário vai num pedaço JS à parte, com cerca de 36 KB em brotli, baixado só por quem abre o Termômetro e guardado por 1 ano. O `GET desafio` tem cerca de 25 KB em brotli, dentro dos 100 KB da base.
- **O servidor nunca importa o vocabulário.** As regras importam só o total e o SHA-256 de cada versão (`vocabulario-info.gerado.js`). Um teste confere o grafo de imports de `jogo.js`.
- **Repositório.** Cada geração da fila de 30 dias acrescenta cerca de 1,4 MB ao histórico do git, e o repositório tem cerca de 6 MB. Gere a fila em lotes. O vocabulário público pesa cerca de 130 KB, e a fila de exemplo, cerca de 1,2 KB (ver a decisão do vocabulário 0 abaixo).
- **Exemplo com vocabulário inventado (versão 0), no lugar da v1.** A fila de exemplo (aberta) usa um vocabulário inventado de poucas palavras, sem relação com o real, para que o exemplo público nunca revele nada do vocabulário nem das palavras reais e para o ensaio não depender da v1. O que isso muda: `vocabulario-info.gerado.js` (`VOCABULARIOS`) ganha a entrada 0 (total e SHA-256) ao lado das versões reais; o servidor aceita `vocab` 0 só na fila de exemplo (a fila real só aceita versões a partir da 1); o aparelho baixa um pedaço à parte de cerca de 0,6 KB comprimido (`vocabulario.exemplo.gerado.js`) em vez dos ~45 KB da v1, e a tela de créditos mostra que é o ensaio. A comparação com a fila real usa as palavras do exemplo, e uma palavra igual num dia real é recusada.
- **Servidor.** O módulo cifrado de cerca de 1,4 MB entra no import estático da função única. Decifrar e conferir a fila custa alguns milissegundos, uma vez por instância. O índice do ranking é guardado pelo texto do ranking, com até 3 entradas.
- **Geração fora do site.** O cálculo de um dia leva alguns milissegundos. O que pesa é o download, de cerca de 210 MB uma vez (os arquivos do PortiLexicon-UD, o `vocab.txt` e as 100.000 primeiras linhas dos vetores), de 10 s a alguns minutos. Os vetores ficam em `scripts/jogos/termometro/fontes/`, fora do git.
- **Palpite comum que o jogo não conhece** (verbo conjugado, palavra fora do corte) recebe uma mensagem que orienta e as reduções de plural e feminino. Ampliar o vocabulário exige o v2.
- **Vizinhos estranhos** (o corpus tem muito texto de Portugal) são o maior risco de qualidade. O vocabulário só tem lemas do PortiLexicon-UD, o relatório traz avisos, e 2 revisores leem os vizinhos de cada dia.
- Palavra ofensiva entre as mais próximas é barrada pelo bloqueio no vocabulário: nunca é ranqueada nem mostrada.
- A trapaça lendo o ranking na resposta da API é aceita (R5). O servidor só impede o registro impossível.

## Alternativas descartadas

| Alternativa | Licença | Por que não |
|---|---|---|
| fastText Common Crawl (`cc.pt.300`) | CC BY-SA 3.0 | Compartilha-igual: não permite medida tecnológica sobre o material adaptado, e a fila cifrada num repositório público seria isso (TM-Q3 (b)) |
| fastText Wikipédia (`wiki.pt`) | CC BY-SA 3.0 | O mesmo problema, com corpus menor |
| ConceptNet Numberbatch | CC BY-SA 4.0 | O mesmo problema |
| Modelos de frases multilíngues | Apache ou MIT | Não são vetores de palavras (o dev decidiu por vetores de palavras) e pediriam Python e PyTorch na geração |
| GloVe, fastText e wang2vec do NILC | CC BY 4.0 | Servem igual. O dev escolheu o word2vec, sem comparação (T6) |
| Ranking exato até a posição 1.000 e aproximado depois (TM-Q4 (b)) | — | Economiza espaço (cerca de 15 KB por dia e 0,8 MB por fila), mas o dev quis a posição exata de todo palpite |
| Ranking só das 1.000 ou das 5.000 primeiras | — | Não cumpre "cada palpite mostra a posição" |
| Sem dicas (TM-Q1 (b)) e dicas sem limite (TM-Q1 (c)) | — | Sem limite, dá para chegar perto só com dicas e estraga a comunidade |
| Sem desistência (TM-Q2 (b)) | — | Quem trava não veria a palavra nem a comunidade |

## Como criar a v2

Use o vocabulário v2 para qualquer mudança na lista de palavras. O ranking aponta para ids, então trocar a lista embaralharia os dias já gerados. A v1 depende de tudo isto:

- o texto do vocabulário v1 (`vocabulario.v1.gerado.js`) e o SHA-256 dele em `vocabulario-info.gerado.js`;
- a regra do vocabulário (fontes, cortes de frequência, filtros e bloqueio);
- o formato do ranking (posição por id, 16 bits little-endian, base64).

1. Rode `npm run jogos:fila -- termometro --atualizar-modelo --nova-versao`. Sem `--nova-versao`, o script recusa trocar a v1 publicada (SHA-256 diferente) e sai com código 1. O script grava `vocabulario.v2.gerado.js` e acrescenta a versão em `vocabulario-info.gerado.js`. Os arquivos da v1 ficam intactos.
2. Ponha a linha `2: () => import('./vocabulario.v2.gerado.js'),` em `carregadores` no `src/jogos/termometro/Jogo.tsx`, junto da v0 e da v1. O `import()` precisa de texto literal para o Vite separar o pedaço, e sem a linha o aparelho mostra "atualize a página" para um dia da v2.
3. Gere os dias novos com a v2. Cada dia da fila diz o `vocab` que usa, e o formato permite dias da v1 e da v2 na mesma fila, **mas o script de hoje não faz isso**: ele carrega só o vocabulário mais novo e refaz todos os dias da fila com ele, o que a proteção de dia publicado recusaria (os dias já publicados mudariam de ids). Antes de usar a v2 é preciso ajustar o script para gerar cada dia com o seu `vocab` (manter os dias publicados como estão e gerar só os novos com a v2).
4. Dia já publicado não muda sem `--forcar`, e `--forcar` pode deixar partidas em andamento inconsistentes. Use só se for inevitável.
5. Mudou o formato de `conteudo` ou as regras (jogada, dicas, teto de palpites, faixas)? Então mexa em `regras.js`, com `versao` nova, valendo a partir de uma virada de dia futura, e confira a partida salva no aparelho. Mudar as faixas muda a distribuição da comunidade: só troque as faixas num dia em que a comunidade comece do zero.
6. Atualize o teste do vocabulário (total e SHA-256 iguais aos de `vocabulario-info.gerado.js`).
