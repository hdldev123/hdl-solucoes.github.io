# Emojionário — telas

Tudo roda sobre a `CascaDiaria` (carga, envio do resultado, comunidade, sequência, compartilhar e contagem até a virada). O jogo desenha o tabuleiro e a revelação. CSS em `src/jogos/emojionario/emojionario.css`, com o prefixo `em-`.

## Tabuleiro

- **Emojis do dia:** grandes (40 a 48 px), quebrando a linha. Título "Emojis do dia" só para o leitor de tela; o leitor lê o nome de cada emoji.
- **Pista 1 · Categoria:** "Aparece depois do 1º erro"; depois do 1º erro, "É: <rótulo>".
- **Pista 2 · Mais emojis:** "Aparece depois do 2º erro"; depois do 2º erro, os emojis extras.
- **Contador:** "Você tem N palpite(s)", com N = 3 menos as opções descartadas.
- **Opções:** 4 botões de largura total, altura mínima de 48 px, texto quebrando em até 2 linhas, na ordem do aparelho. A opção descartada fica desabilitada, riscada, com ícone de X e o texto "descartada" para o leitor de tela.
- **Aviso:** "Não é essa. Pista liberada: a categoria." / "...: mais emojis." / "Acertou!" / "Não foi dessa vez." (a casca também o anuncia no `aria-live`).
- **Foco:** depois de um erro, vai para a primeira opção ainda ativa (só depois da primeira jogada).

## Fim

"Era: <resposta>", o resultado ("Acertou de primeira", "Acertou no Nº palpite" ou "Não acertou"), a categoria, os emojis com os extras e "Por que esses emojis" com o `porque`. Depois vêm a comunidade (De primeira, No 2º palpite, No 3º palpite, Não acertou), a sequência e o compartilhar.

## Textos

- Resumo no hub: "Descubra o filme, a novela, a série ou o ditado escondido nos emojis."
- Compartilhar: uma linha de texto ("Acertei de primeira", "Acertei no Nº palpite" ou "Não acertei") e uma linha com um ❌ por erro e ✅ no acerto, mais o link. Não leva emoji do desafio nem opção.
- Crédito: "Os emojis aparecem com a fonte do seu aparelho; em aparelhos antigos, algum pode aparecer diferente."

## 360 px

Sem rolagem horizontal com 10 emojis ou com uma opção de 41 caracteres (a fila de exemplo tem os dois casos, mais tom de pele e keycap). Botões com pelo menos 44 px.
