# Quanto Custava?

**Status:** pronto. Fila real de 30 dias gerada e cifrada; entra no ar na estreia conjunta dos jogos diários.

Jogo diário de estimar o preço de um item comum em um ano passado, em reais. Depois de cada chute o jogo diz "mais caro" ou "mais barato" e mostra a faixa que as dicas já deram. São 6 chutes, e acerta quem chegar a 5% do preço. No fim aparecem o preço, quanto ele seria hoje (corrigido pelo IPCA, do IBGE), uma explicação curta e a fonte, com link.

| O quê | Valor |
|---|---|
| Slug e sigla | `quanto-custava` e `qc` |
| Grupo no hub | Brasil e cultura |
| Ícone (`lucide-react`) | `Coins` |
| Onda de entrega | 1 |
| ADR | [adr-006-quanto-custava.md](../adr-006-quanto-custava.md) |

## Documentos

- [PLANO.md](PLANO.md): decisões (QC-01 a QC-15), regras, fila, telas e testes.
- [api.yaml](api.yaml): conteúdo do desafio e jogadas.
- [curadoria.md](curadoria.md): como escolher, conferir e registrar um item.
- [telas.md](telas.md): telas e textos.

## Onde fica o código

- Cliente: `src/jogos/quanto-custava/` (`meta.js`, `regras.js`, `valor.js`, `textos.js`, `compartilhar.js`, `Jogo.tsx` e `quanto-custava.css`, com testes `*.test.mjs`).
- Servidor: `api/_lib/jogos/quanto-custava/` (`jogo.js`, `validar-fila.js`, `fila.exemplo.js` e `fila.gerada.js`). Testes em `api/_testes/quanto-custava.test.mjs`.
- Fila: `scripts/jogos/quanto-custava/` (`fila.mjs`, `ipca.mjs`, `ipca.json` e os testes). O CSV, o relatório e qualquer conversor ficam em `dados/`, fora do git.

## Gerar a fila

1. Atualize o IPCA, se a série estiver velha: `npm run jogos:fila -- quanto-custava --atualizar-ipca` (só busca a série do IBGE e grava `ipca.json`).
2. Escreva `scripts/jogos/quanto-custava/dados/fila.csv` (colunas em [curadoria.md](curadoria.md)).
3. `npm run jogos:fila -- quanto-custava --rascunho` para conferir sem exigir os 30 dias; depois sem `--rascunho`.
4. `npm run jogos:fila -- quanto-custava --verificar` confere a fila publicada e se os links das fontes ainda abrem.

O terminal mostra só contagens e números de dia; as mensagens e o conteúdo ficam no relatório (`dados/relatorio.md`).

Não escreva em nenhum documento versionado item, preço, fonte ou resposta de fila real.
