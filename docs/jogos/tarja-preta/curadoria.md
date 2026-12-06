# Tarja Preta — curadoria da fila

A fila tem 30 dias, mais reservas. Dois revisores leem o **trecho final** de cada dia (e não só o título). **Este documento não traz artigo, título nem trecho real**: o conteúdo fica só no CSV, no `artigos.json` e nos relatórios, todos fora do git.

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

Regras entre linhas: a mesma página (pelo título canônico) em duas linhas é erro; dias de 1 a N sem lacuna, com N de pelo menos 30 no modo final. Avisos: palavra do título que não aparece no trecho, menos de 3.000 visitas por mês, revisão com mais de 2 anos, menos de 50% dos dias com `tema = brasil` e a mesma `area` em 3 dias seguidos.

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
npm run jogos:fila -- tarja-preta              # final: 30 dias, tudo revisado, fila cifrada
npm run jogos:fila -- tarja-preta --verificar  # confere a fila publicada
```

As mensagens de erro citam linha e coluna e vão para o relatório (`dados/relatorio.md`), que traz, para cada dia, o título, a página, a revisão, o número de palavras e o trecho com o título destacado. O terminal mostra só contagens. Se o gancho acusar repetição com o exemplo, troque o dia real por uma reserva.
