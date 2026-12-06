# Rumo Certo

**Status:** pronto. Fila real de 30 dias gerada e cifrada; entra no ar na estreia conjunta dos jogos diários.

Jogo diário de descobrir a cidade brasileira do dia. Cada palpite (qualquer município do Brasil, escolhido num campo com autocompletar) mostra a distância em linha reta e a direção até a cidade do dia, se ela fica no mesmo estado e na mesma região, se tem mais ou menos habitantes e se fica no litoral. São 6 palpites. Os dados são públicos, do IBGE.

| O quê | Valor |
|---|---|
| Slug e sigla | `rumo-certo` e `rc` |
| Grupo no hub | Brasil e cultura |
| Ícone (`lucide-react`) | `Compass` |
| Onda de entrega | 2 |
| ADR | [adr-007-rumo-certo.md](../adr-007-rumo-certo.md) |

## Documentos

- [PLANO.md](PLANO.md): decisões (RC-01 a RC-17), regras, tabela, gancho, telas e testes.
- [api.yaml](api.yaml): conteúdo do desafio e jogadas.
- [curadoria.md](curadoria.md): conjunto de respostas, critério de turística, mistura e polos.
- [telas.md](telas.md): telas e textos.

## Onde fica o código

- Cliente: `src/jogos/rumo-certo/` (`meta.js`, `regras.js`, `geo.js`, `busca.js`, `tabela.js`, `pistas.js`, `textos.js`, `compartilhar.js`, `Jogo.tsx`, `rumo-certo.css` e `municipios.gerado.js`, com testes `*.test.mjs`).
- Servidor: `api/_lib/jogos/rumo-certo/` (`jogo.js`, `validar-fila.js`, `fila.exemplo.js` e `fila.gerada.js`). Testes em `api/_testes/rumo-certo.test.mjs`. O servidor não importa a tabela de municípios.
- Scripts: `scripts/jogos/rumo-certo/` (`fila.mjs`, `municipios.mjs`, `leitores.mjs`, `polos.json` e os testes). `dados/` (CSVs e relatório) e `fontes/` (downloads do IBGE) ficam fora do git.

## Comandos

```bash
npm run jogos:fila -- rumo-certo --atualizar-municipios   # baixa as fontes do IBGE e regera a tabela e os polos
npm run jogos:fila -- rumo-certo --atualizar-municipios --sem-baixar   # usa o que já está em fontes/
npm run jogos:fila -- rumo-certo --respostas              # só a contagem do conjunto de respostas
npm run jogos:fila -- rumo-certo --rascunho               # confere a fila sem exigir os 30 dias
npm run jogos:fila -- rumo-certo                          # final: gera a fila cifrada
```

O terminal mostra só contagens. Mensagens e conteúdo ficam no relatório (`dados/relatorio.md`). Não escreva em nenhum documento versionado município de fila real.
