# Emojionário — curadoria

Como preparar a fila. Este documento não traz emoji, título nem opção reais: o conteúdo só existe no CSV e no relatório, ambos fora do git.

## Fluxo

1. Dois agentes revisam cada item; ninguém relata conteúdo ao dev.
2. O CSV `scripts/jogos/emojionario/dados/fila.csv` tem uma linha por item: `id`, `dia`, `categoria`, `emojis`, `emojis_extra`, `resposta`, `opcao_1` a `opcao_4`, `porque`, `revisado` e `nota` (opcional).
3. **Reserva** é a linha com `dia` vazio: é conferida como as outras e não entra na fila.
4. `npm run jogos:fila -- emojionario --rascunho` confere tudo; sem `--rascunho` é o modo final (30 dias, `revisado = sim`).
5. Item recusado: troque os emojis, ou troque o dia por uma reserva que passe. Nunca reescreva conteúdo só para passar na regra.

## Regras do item

| Campo | Regra |
|---|---|
| `categoria` | `filme`, `novela`, `serie`, `ditado` ou `expressao` (na tela: Filme, Novela, Série, Ditado popular, Expressão popular) |
| `emojis` | De 2 a 10 símbolos (aviso acima de 8), no máximo um espaço simples entre eles |
| `emojis_extra` | De 1 a 6 símbolos; é a pista 2. Repetir um símbolo de `emojis` gera aviso |
| `resposta` | Igual a **exatamente uma** das 4 opções |
| `opcao_1` a `opcao_4` | De 1 a 60 caracteres (aviso acima de 41, que pode quebrar em 3 linhas no celular), distintas depois de normalizar |
| `porque` | De 1 a 300 caracteres (aviso acima de 200); texto público, mostrado só no fim |

Entre linhas: resposta repetida e sequência de emojis repetida são erro; a mesma categoria em 3 dias seguidos é aviso; opção que é a resposta de outro item também é aviso. Item igual ao da fila de exemplo pública é erro, na fila e nas reservas.

## Regra dos emojis (EM-05)

Para aparecer em Android 10 e Windows 10, só vale até o Emoji 12.1, sem bandeiras. O gancho recusa:

- símbolo que não é um emoji (letra, número solto, sinal);
- bandeira;
- ponto de código do Emoji 13.0 em diante (lista `EMOJI_NOVOS_DEMAIS` em `scripts/jogos/emojionario/fila.mjs`, que nega faixas inteiras, inclusive as vazias no 12.1);
- aperto de mão, beijo e casal com coração seguidos de tom de pele (Emoji 13.1 e 14).

Sequência com ZWJ de pontos antigos (família, profissão, casais com tons de pele do 13.1 ou 15.1) **não é recusada**: gera só aviso, e a conferência é manual em Android antigo e no Windows 10. As mensagens citam a linha, a coluna e a posição do símbolo, nunca o símbolo. O gancho acrescenta o seletor U+FE0F quando falta e grava os emojis já normalizados.

## Opções sem ambiguidade

Os dois revisores conferem que **só uma** opção casa com os emojis e a categoria, inclusive depois das pistas. Os distratores são da mesma categoria, época e tema, sem pejorativo e sem tragédia real. Nenhuma opção pode ser a resposta de outro dia.

## Ordem das opções

O gerador sorteia a ordem com `ordenarComChave` (a posição da resposta não aparece no CSV), e o aparelho embaralha de novo por aparelho e por desafio (EM-04). A mesma chave dá a mesma ordem, então gerar de novo não muda um dia já publicado.
