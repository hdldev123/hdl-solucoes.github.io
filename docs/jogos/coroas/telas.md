# Coroas — telas

A tela usa a `CascaDiaria` (carga, erro, sem desafio, ensaio, verificação, envio, comunidade, sequência, compartilhar e contagem). O jogo desenha o tabuleiro, o relógio e a revelação. CSS em `src/jogos/coroas/coroas.css`, prefixo `cr-`.

## Estados do tabuleiro

| Estado | O que aparece |
|---|---|
| Antes de começar | Tabuleiro coberto, "Tabuleiro 9×9 de sexta-feira", "O tempo começa a contar quando você tocar em Começar." e o botão "Começar" |
| Jogando | Relógio ("2:14"), "Coroas: 5 de 9", a grade, o status de conflito e os botões "Desfazer", "Limpar", "Mostrar letras" e "Pausar" |
| Pausado (botão "Pausar" ou página oculta) | Tabuleiro coberto, "Pausado" com o tempo parado e o botão "Continuar". Voltar à página não retoma sozinho |
| Recarregou a página | Volta com as marcas e o tempo salvos, pausado |
| Fim | "Resolvido em 2:14!", "Tabuleiro 9×9 de sexta-feira", o tabuleiro resolvido (só para ver, com as letras), e depois a comunidade, a sequência e o compartilhar da casca |

O relógio anda só com a grade à mostra. Fica salvo no aparelho a cada segundo e ao sair da página (`hdl-jogos:cr:tabuleiro`: dia, marcas e tempo). "Mostrar letras" é uma preferência do aparelho (`hdl-jogos:cr:letras`).

## Jogar

- **Toque:** vazio → X → coroa → vazio.
- **Arrasto:** a partir de uma casa vazia, marca X nas casas do caminho (inclusive as puladas por um arrasto rápido). Não mexe em X nem em coroa; quem começa o arrasto numa casa marcada não faz nada.
- **Teclado:** a grade é uma só parada de Tab (`role="grid"`); setas movem o foco, Home e End vão ao começo e ao fim da linha; Espaço ou Enter roda o ciclo; `x` marca X; `c` põe coroa; Delete ou Backspace limpa a casa; Ctrl+Z ou Cmd+Z desfaz.
- **Desfazer** volta uma jogada por vez (um arrasto inteiro conta como uma), até 200. **Limpar** pede confirmação ("Limpar todo o tabuleiro?") e também pode ser desfeito.
- **Fim automático:** ao pôr a n-ésima coroa sem conflito, o resultado é enviado. Não há botão de conferir.
- **Sem "Desistir" e sem "Ver solução"** na v1 (CR-13).

## Conflitos

Casas com coroas na mesma linha, coluna ou região, ou encostadas (inclusive na diagonal), ganham hachura e borda vermelhas, e o nome falado da casa termina com ", em conflito". O status (`aria-live="polite"`) diz o primeiro conflito:

| Conflito | Texto |
|---|---|
| Linha | "Mais de uma coroa na linha 3." |
| Coluna | "Mais de uma coroa na coluna 5." |
| Região | "Mais de uma coroa na região C." |
| Encostadas | "Coroas encostadas nas linhas 3 e 4." |
| Mais de um | o primeiro, e " Mais 1 conflito." ou " Mais N conflitos." |

## Regiões sem depender de cor (CR-14)

- Borda grossa (3 px) entre regiões e no contorno do tabuleiro, sempre; borda fina (1 px) entre casas da mesma região.
- "Mostrar letras" (botão de alternar, com `aria-pressed`) põe a letra da região (A a J) no canto de cada casa.
- Nome falado de cada casa: "Linha 3, coluna 5, região C, amarela: coroa". As cores se chamam salmão, laranja, amarela, verde, turquesa, azul, anil, roxa, rosa e bege.
- 10 cores, cada uma com versão clara (texto `#14181f`) e escura (texto `#f5f7fa`), todas com contraste acima de 4,5:1 com o texto.
- A coroa é o ícone `Crown`, e o X é o ícone `X`, os dois `aria-hidden`; o texto fica no nome da casa.

## Compartilhar

Uma linha, "👑 9×9 em 2:14", mais o título, o número e o link da casca. Sem tabuleiro.

## 360 px e acessibilidade

- A grade é quadrada e ocupa a largura útil. A 360 px o conteúdo da página tem uns 317 px, e o 10×10 daria 31,7 px por casa; até 480 px de largura a grade invade 10 px de cada margem e fica com **33,7 px por casa** (CR-15: pelo menos 32 px, acima dos 24 px do critério 2.5.8 da WCAG 2.2, AA). No 7×7 são cerca de 48 px.
- Nada rola na horizontal. Os botões têm 44 px de altura e ficam em 2 colunas abaixo da grade (4 colunas a partir de 640 px).
- A grade usa `touch-action: none`, para o arrasto não rolar a página; o resto da tela rola normalmente.
- Foco visível com contorno de 3 px dentro da casa. Depois de "Começar", "Pausar" e "Continuar", o foco vai para a casa ou para o botão da nova tela (só depois de uma ação da pessoa, nunca na carga da página).
- O relógio é um `role="timer"` e não anuncia a cada segundo.
- Sem animação própria; nada para reduzir com `prefers-reduced-motion`.
