# Tarja Preta — curadoria da fila

A fila tem 30 dias, mais reservas. Dois revisores leem o **trecho final** de cada dia (e não só o título) e, nos dias com dicas, as 5 dicas. **Este documento não traz artigo, título, trecho nem dica real**: o conteúdo fica só no CSV, no `artigos.json` e nos relatórios, todos fora do git.

## Critérios

1. Cultura geral com pé no Brasil: pelo menos metade dos 30 dias com `tema = brasil` (o gancho avisa).
2. Artigo conhecido, com introdução de pelo menos 60 palavras. Sem listas nem páginas de desambiguação.
3. Título de até 6 palavras, com pelo menos 1 que não seja uma palavra comum. Toda palavra do título e do trecho precisa caber no alfabeto latino (`a` a `z` e números, até 24 letras depois de tirar os acentos); se o artigo traz outra escrita, troque o artigo.
4. **Fora:** política partidária atual, tragédias com menos de 10 anos, violência explícita, sexo e religião em tom de disputa.
5. **Pessoa viva pode** (TP-Q3), **menos** políticos em atividade e pessoas envolvidas em polêmica atual.
6. Áreas variadas: o gancho avisa quando a mesma `area` aparece em 3 dias seguidos.
7. Os dois revisores leem o trecho no relatório e conferem se o texto está correto, neutro e sem dado sensível. A revisão do artigo fica congelada em `artigos.json`.
8. Nenhuma página repete a da fila de exemplo pública (o gancho confere).

## Licença e crédito (CC BY-SA 4.0)

O texto da Wikipédia em português está sob a licença CC BY-SA 4.0, e o trecho adaptado fica sob a mesma licença. A licença pede crédito, link da licença e a indicação das mudanças. O jogo faz isso assim:

- **Durante a partida**, embaixo do texto: "Trecho de um artigo da Wikipédia em português (CC BY-SA 4.0). Título, autores e link aparecem no fim." Dar o título antes estragaria o jogo.
- **No fim da partida**, a atribuição completa: o título do artigo, "da Wikipédia em português", a data da revisão com link para ela, o link do histórico do artigo (onde estão os autores), o nome da licença com link para o texto dela e as mudanças ("trecho cortado, palavras tapadas, notas e parênteses de pronúncia removidos").
- Os links são montados no aparelho a partir de `pagina` e `revid`, sempre em `https://pt.wikipedia.org/` (nenhum `href` vem da fila).
- Na fila de exemplo (textos inventados), o jogo mostra "Texto inventado para o ensaio." e nenhum link.

## Formato do CSV

Arquivo `scripts/jogos/tarja-preta/dados/fila.csv`, UTF-8, uma linha por dia.

| Coluna | Regra |
|---|---|
| `id` | Inteiro maior ou igual a 1, único |
| `dia` | Vazio (reserva: é conferida e não entra na fila) ou inteiro de 1 a 400, único |
| `pagina` | De 1 a 200 caracteres, sem `# < > [ ] \| { }` nem quebra de linha. Precisa estar em `artigos.json` (senão: "rode --buscar") |
| `titulo_jogo` | Opcional. Título mostrado no jogo; se vazio, vale o título canônico sem o parêntese de desambiguação do fim. Precisa ser o título canônico ou um prefixo dele |
| `tema` | `brasil` ou `mundo` |
| `area` | `historia`, `geografia`, `ciencia`, `cultura`, `esporte`, `sociedade` ou `natureza` |
| `revisado` | `sim` ou `nao`; o modo final exige `sim` nos dias da fila |
| `revid_revisado` | Opcional. Revisão do artigo que os revisores leram. Se a busca `--atualizar` achar uma revisão nova, o modo final recusa a linha até esta coluna ser preenchida com a revisão nova (depois de reler o trecho). Se estiver preenchida e diferente da revisão buscada, também recusa |
| `nota` | Opcional e livre; o gancho a ignora |
| `dica1` a `dica5` | Opcionais. As 5 preenchidas ou as 5 vazias. Cada uma, depois de NFC e sem espaço nas pontas: de 10 a 100 caracteres, em uma linha, sem espaço duplo, só letras latinas, algarismos, espaço e a pontuação comum (sem emoji, HTML nem link). Duas iguais (sem acento, maiúscula e pontuação) é erro. Nenhuma pode ter palavra do título |
| `dicas_revisadas` | Vazio, `sim` ou `nao`. É a marca dos dois revisores das dicas; `revisado` continua sendo do trecho |

O CSV sem as colunas de dica continua lido. Regras entre linhas: a mesma página (pelo título canônico) em duas linhas é erro; dias de 1 a N sem lacuna, com N de pelo menos 30 no modo final. Avisos: palavra do título que não aparece no trecho, menos de 3.000 visitas por mês, revisão com mais de 2 anos, menos de 50% dos dias com `tema = brasil` e a mesma `area` em 3 dias seguidos.

## Dicas

Cada dia da fila pode ter 5 dicas, que a pessoa abre uma por vez (cada uma soma 5 palpites). O texto das dicas fica só no CSV da curadoria (`dica1` a `dica5`).

### Critério de escrita

1. **5 frases curtas** sobre o artigo do dia, em português, de 10 a 100 caracteres, uma linha cada, com ponto final.
2. **Da mais vaga à mais específica.** Escada sugerida: 1, a grande área; 2, época ou região ampla; 3, uma característica marcante; 4, um fato conhecido; 5, quase entrega, sem dizer o título.
3. **Nunca** usar palavra do título. O gancho recusa a forma exata (sem acento e sem maiúscula). Plural, derivada, gentílico, sigla, tradução e a palavra-chave que entrega a resposta sozinha também ficam de fora: o gancho avisa o que consegue, e os revisores decidem o resto.
4. **Cultura geral:** a dica ajuda quem não é especialista. Sem número ou dado que só especialista sabe. Neutra, sem opinião, com os mesmos temas proibidos dos critérios acima (política partidária atual, tragédia recente etc.).
5. **Fiel ao artigo:** os fatos batem com a revisão congelada em `artigos.json` e não contradizem o trecho.
6. **Não copia o trecho:** frase do trecho na dica abre palavras tapadas de graça. O gancho avisa a cópia de 4 ou mais palavras seguidas.
7. Sem link, HTML, emoji, citação longa entre aspas ou nome de fonte.
8. **Quais linhas:** todo dia que ainda não foi ao ar no momento da curadoria e todas as reservas. Linha que ficar antes da `DICAS_DESDE` é ignorada, com aviso. Custa pouco e evita escrever de novo se o release atrasar.

### Revisão por dois revisores

- Dois revisores independentes leem no relatório o título, o trecho e as 5 dicas de cada linha e conferem os itens 1 a 7.
- Eles relatam ao orquestrador só "linha N, coluna dicaK: motivo em categoria". Nunca o texto da dica.
- Com os dois de acordo, a linha recebe `dicas_revisadas=sim`. Enquanto isso, fica `nao`.
- Se a busca `--buscar --atualizar` achar revisão nova do artigo (`mudouRevisao`), os revisores releem também as dicas dessa linha, junto com o trecho.

### `DICAS_DESDE`

Constante de `scripts/jogos/tarja-preta/fila.mjs`: uma data `AAAA-MM-DD` ou `null`. A data de cada dia é o `inicio` da fila mais `dia - 1`.

| Situação | O que o gancho faz |
|---|---|
| `DICAS_DESDE = null` | Nenhuma dica entra na fila. Linha com dicas no CSV gera um aviso com a contagem |
| Dia com data anterior à `DICAS_DESDE` | Sai **sem** dicas, mesmo que o CSV tenha. As dicas dessa linha continuam conferidas e viram aviso ("as dicas desta linha não entram na fila") |
| Dia com data igual ou posterior | Sai **com** as 5 dicas. No modo final, falta de dicas ou `dicas_revisadas` diferente de `sim` é erro; em `--rascunho`, aviso |
| Reserva (com `DICAS_DESDE` definida) | Sem as 5 dicas, ou sem `dicas_revisadas=sim`, é aviso |

O PR de release 1.20.0 (merge na `main` em 13/12/2026) gravou `DICAS_DESDE = 2026-12-14` e gerou a fila com a chave. Ao estender a fila, os dias novos precisam das 5 dicas revisadas (veja o [README](README.md#como-as-dicas-entram-no-ar)).

### Conferir sem a chave

```bash
npm run jogos:fila -- tarja-preta --conferir --dicas-desde=AAAA-MM-DD   # use o dia seguinte ao previsto para o merge
npm run jogos:fila -- tarja-preta --conferir --rascunho                  # aceita fila incompleta
```

O `--conferir` valida o CSV inteiro (dias e reservas), grava `dados/relatorio.md` e **não lê a chave nem grava a fila**. O relatório traz, em cada dia e em cada reserva, "Dica 1" a "Dica 5" e se elas entram na fila. O terminal mostra só contagens (dias, reservas, dias com dicas, erros e avisos) e o caminho do relatório. Sai com 1 se houver erro. A curadoria nunca passa `--relatorio=`: o script só grava o relatório dentro de `scripts/jogos/tarja-preta/dados/` e recusa qualquer outro caminho.

Mensagens de erro e aviso das dicas citam linha e coluna, nunca o texto:

| Caso | Tipo |
|---|---|
| Tamanho fora de 10 a 100 caracteres, quebra de linha, espaço duplo, caractere fora do permitido ou cara de link | Erro |
| Menos de 5 dicas preenchidas, ou duas dicas iguais | Erro |
| Palavra do título na dica | Erro |
| Palavra parecida com uma do título (4 letras ou mais, uma contém a outra ou começam pelas mesmas 5 letras) | Aviso |
| Cópia de 4 ou mais palavras seguidas do trecho | Aviso |
| Dia antes da `DICAS_DESDE` com dicas no CSV, ou reserva sem dicas | Aviso |

Meta da curadoria: `--conferir` com 0 erro e 0 aviso de dica antes do release.

## Busca na Wikipédia

```bash
npm run jogos:fila -- tarja-preta --buscar              # só as páginas do CSV que ainda não estão em dados/artigos.json
npm run jogos:fila -- tarja-preta --buscar --atualizar  # busca de novo as páginas dos dias que ainda não foram ao ar
```

Se a revisão de uma página mudou, o script grava "linha N: a revisão mudou; leia de novo e marque revisado" em `dados/relatorio-busca.md`, mostra a contagem no terminal, sai com código 1 e marca o artigo em `artigos.json` (`mudouRevisao`). O modo final recusa a linha até o `revid_revisado` ser refeito.

- Só páginas do espaço de artigos entram (outras são recusadas). Cada pedido espera no máximo 30 segundos.
- Um pedido por vez, com 500 ms de intervalo e `maxlag=5`. Se a Wikipédia pedir calma (maxlag, 429 ou 503), o script espera e tenta até 3 vezes; se ela recusar (403) ou continuar ocupada, o script para.
- O script se identifica com o User-Agent `HDL-Jogos-Curadoria/1.0 (+https://www.hdlsolucoes.dev.br/jogos/)`, sem e-mail nem nome de pessoa (a política da Wikimedia pede contato, e pedido sem identificação pode ser recusado).
- Cada pedido traz o extrato da introdução, o título canônico (depois de seguir redirecionamentos), a **revisão** (id e data) e as visitas dos últimos 60 dias. Tudo vai para `dados/artigos.json`. Gerar a fila de novo **não** refaz a busca: o texto publicado não muda sozinho.
- Página inexistente, página de desambiguação e pedido com falha viram uma linha em `dados/relatorio-busca.md` ("linha N, coluna pagina: <motivo>"). O terminal mostra só contagens.

## Do trecho ao dia

O gancho monta o trecho do extrato: tira trechos entre colchetes (notas "[1]" e marcas como "[carece de fontes]"), "carece de fontes" solto, anotações de variante "(pt-BR)" e "(pt-PT?)", "(?)" soltos, caracteres invisíveis e parênteses com escrita não latina ou pronúncia (IPA); põe o espaço que falta depois de ponto, dois-pontos e vírgula colados na palavra seguinte, junta parágrafos inteiros até passar de 120 palavras (no máximo 300; se o primeiro parágrafo passa de 300, corta no fim da última frase antes de 300) e exige pelo menos 60. Depois divide o título e o trecho em palavras (TP-01).

## Comandos

```bash
npm run jogos:fila -- tarja-preta --rascunho   # aceita menos dias e revisado = nao
npm run jogos:fila -- tarja-preta --conferir   # só confere o CSV e grava o relatório, sem a chave
npm run jogos:fila -- tarja-preta              # final: 30 dias, tudo revisado, fila cifrada
npm run jogos:fila -- tarja-preta --verificar  # confere a fila publicada e informa os dias com dicas
```

As mensagens de erro citam linha e coluna e vão para o relatório (`dados/relatorio.md`), que traz, para cada dia, o título, a página, a revisão, o número de palavras e o trecho com o título destacado. O terminal mostra só contagens, nunca o texto de uma dica. Se o gancho acusar repetição com o exemplo, troque o dia real por uma reserva.
