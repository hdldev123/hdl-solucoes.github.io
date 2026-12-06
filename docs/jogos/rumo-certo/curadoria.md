# Rumo Certo — curadoria

A curadoria é feita por agentes, com dois revisores, em `scripts/jogos/rumo-certo/dados/` (fora do git). Nenhum documento versionado traz município de fila real, da lista de turísticas ou da fila de exemplo.

## Conjunto de respostas (RC-11)

Capitais (27) ∪ municípios com 100 mil habitantes ou mais no Censo 2022 ∪ `turisticas.csv`. `npm run jogos:fila -- rumo-certo --respostas` mostra só as contagens.

## Critério de turística (RC-12)

Destino conhecido nacionalmente, com justificativa de 10 a 200 caracteres por linha e dois revisores. Referências usadas: fama nacional, patrimônio mundial da UNESCO ou parque nacional. As categorias A e B do Mapa do Turismo Brasileiro deixaram de existir (o Ministério do Turismo adotou outra classificação) e não são mais referência.

`turisticas.csv`: `codigo`, `municipio`, `uf`, `justificativa` e `revisado` (`sim` ou `nao`). O código precisa existir na tabela e conferir com o nome e a UF. Capital ou cidade de 100 mil ou mais gera aviso (a linha sobra); menos de 5 mil habitantes também.

## Fila (`fila.csv`)

Colunas: `id`, `dia` (vazio = reserva), `codigo`, `municipio`, `uf`, `criterio` (`capital`, `100mil` ou `turistica`), `revisado` e `nota` (opcional). O gancho confere que o critério vale para o município.

## Mistura de regiões (RC-13)

- Nenhum código repetido na fila e nas reservas.
- Nada de 2 dias seguidos na mesma UF nem de 3 seguidos na mesma região.
- No modo final, nos 30 primeiros dias, no mínimo: Norte 3, Nordeste 6, Sudeste 6, Sul 4 e Centro-Oeste 3.
- Avisos: mais de 10 capitais ou menos de 3 ou mais de 10 turísticas em 30 dias.

## Cidade pouco conhecida (RC-14)

Município de 100 a 199 mil habitantes que não é capital nem polo (dá nome a uma região imediata ou intermediária do IBGE, lista em `scripts/jogos/rumo-certo/polos.json`) gera aviso, a não ser que a coluna `nota` traga a justificativa. Os dois revisores decidem.

## Fila de exemplo (RC-15)

`api/_lib/jogos/rumo-certo/fila.exemplo.js`: 5 municípios reais com menos de 10 mil habitantes, de regiões diferentes, fora do conjunto de respostas. Nunca uma cidade da fila real. Um teste confere.

## Tabela de municípios

Dado público do IBGE, gerado por `--atualizar-municipios` antes de cada fila nova. As fontes, as URLs e as datas de coleta ficam gravadas no próprio `municipios.gerado.js`.
