# Panelinhas — curadoria da fila

A fila tem 30 dias, mais reservas. Dois revisores conferem cada dia. **Este documento não traz palavra, tema nem grupo real**: o conteúdo fica só no CSV e no relatório, fora do git.

## Critérios

1. Cada dia tem 4 grupos de 4 palavras, com nível de 1 (fácil) a 4 (difícil). O grupo de nível 4 é onde ficam as pegadinhas.
2. Cada palavra fecha **um só** grupo. Os dois revisores conferem que não há outra divisão possível.
3. Exatamente 1 grupo de tecnologia por dia, de preferência do dia a dia. O nível dele é livre e vai na coluna `tecnologia`.
4. Mistura brasileira de temas, de assuntos variados do dia a dia.
5. Palavras de 1 a 12 caracteres, que cabem em 4 colunas a 360 px. Palavras longas só quando valem a pena.
6. Nenhum tema, palavra ou grupo repete o da fila de exemplo pública (o gancho confere).

## Formato do CSV

Arquivo `scripts/jogos/panelinhas/dados/fila.csv`, UTF-8, uma linha por dia.

| Coluna | Regra |
|---|---|
| `id` | Inteiro maior ou igual a 1, único (o id da curadoria) |
| `dia` | Vazio (reserva: é conferida e não entra na fila) ou inteiro de 1 a 400, único |
| `tecnologia` | Nível (1 a 4) do grupo de tecnologia |
| `tema_1` a `tema_4` | De 1 a 80 caracteres, sem quebra de linha; aviso acima de 50. O sufixo é o nível |
| `palavras_1` a `palavras_4` | Exatamente 4 itens separados por `\|`; cada um de 1 a 12 caracteres, só letras, números, espaço e hífen |
| `revisado` | `sim` ou `nao`; o modo final exige `sim` nos dias da fila |
| `nota` | Opcional e livre; o gancho a ignora |

Regras entre linhas: tema repetido e grupo com as mesmas 4 palavras são erros; a mesma palavra em dias diferentes é aviso. Dias de 1 a N sem lacuna, com N de pelo menos 30 no modo final.

## Comandos

```bash
npm run jogos:fila -- panelinhas --rascunho   # aceita menos dias e revisado = nao
npm run jogos:fila -- panelinhas              # final: 30 dias, tudo revisado, fila cifrada
npm run jogos:fila -- panelinhas --verificar  # confere a fila publicada
```

As mensagens de erro citam linha e coluna e vão para o relatório (`dados/relatorio.md`); o terminal mostra só contagens. Se o gancho acusar repetição com o exemplo e o exemplo ainda não foi publicado, troque o item no exemplo; se já foi, troque o dia real por uma reserva.
