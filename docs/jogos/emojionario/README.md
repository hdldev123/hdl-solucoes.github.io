# Emojionário

**Status:** pronto. Fila real de 30 dias gerada e cifrada; entra no ar na estreia conjunta dos jogos diários.

Jogo diário: uma sequência de emojis conta um filme, uma novela, uma série, um ditado popular ou uma expressão popular. A pessoa escolhe entre 4 opções, e cada erro descarta a opção e libera uma pista (primeiro a categoria, depois mais emojis). No 3º erro a partida acaba.

| O quê | Valor |
|---|---|
| Slug e sigla | `emojionario` e `em` |
| Grupo no hub | Brasil e cultura |
| Ícone (`lucide-react`) | `Smile` |
| Onda de entrega | 1 |
| ADR | [adr-005-emojionario.md](../adr-005-emojionario.md) |

## Documentos

- [PLANO.md](PLANO.md): regras, fila, telas, testes e decisões (EM-01 a EM-10, EM-Q1 e EM-Q2).
- [api.yaml](api.yaml): `conteudo` do desafio e `jogadas` do resultado.
- [curadoria.md](curadoria.md): como curar a fila e a regra dos emojis.
- [telas.md](telas.md): telas, textos e acessibilidade.

## Onde fica o código

- Cliente: `src/jogos/emojionario/` (`meta.js`, `regras.js`, `Jogo.tsx`, `ordem.js`, `textos.js`, `compartilhar.js`, `emojionario.css`).
- Servidor: `api/_lib/jogos/emojionario/` (`jogo.js`, `validar-fila.js`, `fila.exemplo.js`, `fila.gerada.js`).
- Gancho da fila: `scripts/jogos/emojionario/fila.mjs` e `dados/` (fora do git).
- Testes: `src/jogos/emojionario/regras.test.mjs`, `scripts/jogos/emojionario/fila.test.mjs` e `api/_testes/emojionario.test.mjs`.

## Gerar a fila

```
npm run jogos:fila -- emojionario --rascunho   # confere e gera um rascunho (nunca vale em produção)
npm run jogos:fila -- emojionario              # modo final: 30 dias ou mais, tudo revisado
npm run jogos:fila -- emojionario --verificar  # confere a fila publicada
```

A entrada é `scripts/jogos/emojionario/dados/fila.csv`; o relatório (com conteúdo) fica em `dados/relatorio.md`, fora do git. O terminal só mostra contagens. Veja [curadoria.md](curadoria.md).

## Dados e sigilo

Este texto não traz nenhum desafio, resposta, emoji ou opção reais. A fila de exemplo é pública e inventada.
