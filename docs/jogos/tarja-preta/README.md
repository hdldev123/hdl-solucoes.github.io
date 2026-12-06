# Tarja Preta

**Status:** pronto. Fila real de 30 dias gerada e cifrada; entra no ar na estreia conjunta dos jogos diários.

Jogo diário de descobrir o título de um artigo da Wikipédia em português a partir do trecho inicial, com todas as palavras tapadas, menos as muito comuns. A pessoa digita uma palavra por vez, e cada palpite revela todas as ocorrências dela. Vence quem revela todas as palavras do título.

| O quê | Valor |
|---|---|
| Slug e sigla | `tarja-preta` e `tp` |
| Grupo no hub | Palavras |
| Ícone (`lucide-react`) | `EyeOff` |
| Onda de entrega | 2 |
| ADR | [adr-009-tarja-preta.md](../adr-009-tarja-preta.md) |

## Onde fica o código

| O quê | Onde |
|---|---|
| Regras puras (`REGRAS`), texto e palavras comuns | `src/jogos/tarja-preta/` (`regras.js`, `texto.js`, `comuns.js`) |
| Tela, textos, compartilhar e CSS (`tp-`) | `src/jogos/tarja-preta/` (`Jogo.tsx`, `textos.js`, `compartilhar.js`, `tarja-preta.css`) |
| Definição no servidor | `api/_lib/jogos/tarja-preta/jogo.js` (`validar-fila.js`, `fila.exemplo.js`, `fila.gerada.js`) |
| Gancho da fila e busca na Wikipédia | `scripts/jogos/tarja-preta/` (`fila.mjs`, `csv.mjs`, `buscar.mjs`, `trecho.mjs`); dados em `scripts/jogos/tarja-preta/dados/` (fora do git) |
| Testes | `src/jogos/tarja-preta/*.test.mjs`, `scripts/jogos/tarja-preta/fila.test.mjs`, `api/_testes/tarja-preta.test.mjs` |

## Documentos

- [PLANO.md](PLANO.md): decisões (TP-01 a TP-16 e as respostas TP-Q1 a TP-Q4), regras, fila, telas e testes.
- [api.yaml](api.yaml): forma do `conteudo` e das `jogadas`.
- [curadoria.md](curadoria.md): critérios, licença CC BY-SA, formato do CSV e a busca na Wikipédia.
- [telas.md](telas.md): telas, acessibilidade e 360 px.

O que a base já decidiu (3 rotas, orçamento, estreia conjunta, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Fila

```bash
npm run jogos:fila -- tarja-preta --buscar              # busca na Wikipédia as páginas do CSV que faltam
npm run jogos:fila -- tarja-preta --buscar --atualizar  # busca de novo os dias que ainda não foram ao ar
npm run jogos:fila -- tarja-preta --rascunho            # aceita fila incompleta
npm run jogos:fila -- tarja-preta                       # final: 30 dias, tudo revisado, fila cifrada
npm run jogos:fila -- tarja-preta --verificar           # confere a fila publicada
```

O terminal mostra só contagens. O CSV, o `artigos.json` e os relatórios ficam fora do git. Nenhum documento, PR ou commit cita artigo, título ou trecho da fila real.
