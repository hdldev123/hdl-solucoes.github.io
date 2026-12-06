# Panelinhas — telas

A tela usa a `CascaDiaria` (carga, erro, sem desafio, ensaio, verificação, envio, comunidade, sequência, compartilhar e contagem). O jogo desenha o tabuleiro e a revelação. CSS em `src/jogos/panelinhas/panelinhas.css`, prefixo `pn-`.

## Tabuleiro

- Grupos achados no alto, na ordem em que foram achados: faixa na cor do nível, com o nome do nível escrito (por exemplo "Fácil (amarelo)"), o tema em negrito e as 4 palavras.
- Grade de 4 colunas com as palavras que restam. Cada palavra é um botão com `aria-pressed`. A selecionada fica com fundo escuro, texto claro e borda, para a cor não ser o único sinal. No máximo 4; o 5º toque avisa "Escolha no máximo 4 palavras."
- "Erros restantes: N", com 4 marcadores `aria-hidden`.
- Botões "Embaralhar" (só neste aparelho, não é guardado), "Desmarcar" e "Enviar" (só com 4 escolhidas).
- Errar mantém a seleção; acertar limpa e leva o foco ao primeiro botão da grade (só depois da primeira jogada).

| Caso | Aviso (tela e leitor de tela) |
|---|---|
| Achou um grupo | "Grupo achado: <tema>." |
| Faltou uma | "Faltou uma! Erros restantes: N." |
| Errou | "Não é um grupo. Erros restantes: N." |
| Tentativa repetida | "Você já tentou essas 4." |
| Grupo já achado | "Essas palavras já estão em um grupo." |

## Revelação

"Você achou os 4 grupos!" com "Com N erros." ou "Não foi dessa vez."; os 4 grupos em ordem de nível (o não achado leva "não achado" e borda tracejada); "Suas tentativas" com a grade de quadrados (`aria-hidden`) e uma lista falada, como "Tentativa 2: 3 palavras do nível 1 e 1 do nível 2".

## Compartilhar

Primeira linha "Achei os 4 grupos sem erro" (ou "com 1 erro", "com N erros") ou "Achei N de 4 grupos"; depois uma linha de 4 quadrados (🟨 🟩 🟦 🟪) por jogada, na ordem do toque. Sem palavra nem tema.

## 360 px e acessibilidade

- 4 colunas com 6 px de espaço; botões de 56 a 64 px de altura. A fonte cai com o tamanho da palavra (até 6, de 7 a 9 e de 10 a 12 caracteres), e a palavra quebra com `overflow-wrap: anywhere`. Sem rolagem lateral.
- Texto escuro (`#14181f`) sobre as 4 cores, com contraste acima de 4,5:1 nos dois temas.
- A tremida do erro e a subida do grupo somem com `prefers-reduced-motion`.
