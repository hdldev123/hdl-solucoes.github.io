# Quanto Custava? — curadoria

Este documento não traz item, ano, preço nem fonte reais (D-28). Os revisores trabalham no CSV e no relatório, que ficam fora do git.

## O que entra

- Um item comum do dia a dia, **sem marca**, com unidade, local e período claros no enunciado (por exemplo "por quilo", "capital", "média anual").
- Preço da época, em reais, de **fonte pública** com link oficial (`https://`). Domínio fora de `.gov.br`, `.leg.br`, `.jus.br`, `.mp.br`, `.def.br` e `.org.br` gera aviso: confira se é a fonte oficial.
- Ano de 1994 em diante, e de 1º/7/1994 (Real) em diante para 1994. Antes disso a moeda era outra.
- **Preço mínimo de R$ 0,20**: abaixo disso, 5% é menos de 1 centavo e só o valor exato acertaria. Troque a unidade (por exemplo, por quilo) ou use uma reserva.
- O enunciado nunca traz o preço nem "R$". Cite o ano no enunciado.
- A explicação do fim tem até 500 caracteres (acima de 300 gera aviso) e dá o contexto, não repete o preço.

## Colunas do CSV (`scripts/jogos/quanto-custava/dados/fila.csv`)

`id`, `dia` (vazio = reserva), `item`, `unidade`, `local`, `periodo`, `periodo_ipca`, `ano`, `preco` (ponto decimal, 2 casas, como `12.34`), `fonte`, `url`, `como` (como o preço foi obtido), `confianca` (`alta`, `media` ou `baixa`; o modo final recusa `baixa`), `conferido_em` (AAAA-MM-DD, até hoje; mais de 180 dias gera aviso), `enunciado`, `explicacao_fim`, `revisado` (`sim` ou `nao`; o modo final exige `sim`) e `nota` (opcional, ignorada).

Limites: `item`, `unidade`, `local` e `periodo` até 120 caracteres; `fonte` até 160; `enunciado` de 10 a 200; `explicacao_fim` de 1 a 500; `como` de 1 a 500.

## O período do IPCA (`periodo_ipca`)

Diz a que índice o preço da época se compara:

- `AAAA`: o preço vale o ano todo (média anual, valor em vigor durante o ano). O índice é a média dos 12 meses do ano.
- `AAAA-MM`: o preço é de um mês (ou de um dia útil, como o último dia de dezembro).

Antes de julho de 1994 a moeda não era o real: o gancho recusa `1994` (média anual) e `1994-01` a `1994-06`; use `1994-07` a `1994-12`. O ano precisa ser o da coluna `ano`, e a série (`ipca.json`) precisa ter o período. A série vem do IBGE (SIDRA, tabela 1737, variável 2266) e é renovada por `--atualizar-ipca`. O valor mostrado no fim usa o último mês da série na hora de gerar a fila.

## Revisão

Dois revisores conferem cada item no relatório (`dados/relatorio.md`): preço, unidade, local, período e link. Item com dúvida vira reserva; nunca se reescreve o conteúdo para fazê-lo passar. A mesma pessoa não revisa o que escolheu.

## Repetição

Enunciado repetido e o mesmo item, local e ano são erro. O mesmo item em menos de 7 dias é aviso. Item igual ao da fila de exemplo pública é erro.
