# Quanto Custava? — telas e textos

Tela sobre a `CascaDiaria` (`src/jogos/quanto-custava/Jogo.tsx`), com o CSS `qc-`. Os textos estão em `src/jogos/quanto-custava/textos.js`. Conferida a 360 px: sem rolagem horizontal, mesmo com valor de R$ 9.999.999,99.

## Tabuleiro

- O enunciado, como título grande.
- Campo "Seu chute" com o prefixo "R$", teclado numérico decimal (`inputmode="decimal"`, `enterkeyhint="send"`), fonte de 18 px (o iOS não dá zoom) e o botão "Chutar", com 48 px de altura. Em tela estreita o botão vai para baixo do campo.
- Erros abaixo do campo, ligados por `aria-describedby` e `aria-invalid`: "Digite um valor em reais, como 1.234,56.", "O valor máximo é R$ 9.999.999,99." e "Você já chutou esse valor.".
- A faixa que as dicas já deram: "O preço está entre R$ X e R$ Y", "acima de R$ X" ou "abaixo de R$ Y".
- A lista dos chutes, com ícone (o texto "Mais caro" ou "Mais barato" é o sinal) e "Chutes restantes: N de 6".
- Depois de cada chute, o leitor de tela ouve "R$ X: mais caro.", "R$ X: mais barato." ou "Acertou!". O foco volta ao campo, só depois da primeira jogada.

## Fim

"Acertou no Nº chute!" ou "Não foi dessa vez."; o enunciado; "Custava R$ X"; a distância do chute mais perto; "Corrigido pela inflação (IPCA/IBGE), seria cerca de R$ X em <mês de ano>." com link para a tabela do IPCA no IBGE; a explicação; e "Fonte: <nome>" como link (só `https://`, `target="_blank"`, `rel="noopener noreferrer"`, com "abre em nova aba" para o leitor de tela). Depois vêm os blocos comuns da casca: comunidade, sequência, compartilhar e contagem até o próximo.

## Compartilhar

Uma frase ("Acertei no 3º chute" ou "Não acertei em 6 chutes") e uma linha de setas (⬆️ mais caro, ⬇️ mais barato, ✅ acerto). Sem preço, enunciado nem valor chutado.

## Textos fixos

- Resumo no hub: "Chute o preço de coisas do dia a dia em outros anos."
- "Como jogar": chutar o preço da época; dica de mais caro ou mais barato; 6 chutes, acerta quem chegar a 5%; "O preço é o da época; no fim mostramos quanto seria hoje."
- Créditos: "Preços da época, em reais, de fontes públicas citadas no fim de cada desafio. Valores corrigidos pelo IPCA, do IBGE."
