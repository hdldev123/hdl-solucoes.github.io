# Tarja Preta

**Status:** no ar desde 2026-12-06, com fila real de 30 dias cifrada. As dicas (até 5 por dia) estão prontas no código, mas **nenhum dia tem dica ainda**: a fila com dicas é gerada no PR de release 1.20.0 (seção "Como as dicas entram no ar").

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
| Gancho da fila e busca na Wikipédia | `scripts/jogos/tarja-preta/` (`fila.mjs`, `csv.mjs`, `buscar.mjs`, `trecho.mjs`; `DICAS_DESDE` fica em `fila.mjs`); dados em `scripts/jogos/tarja-preta/dados/` (fora do git) |
| Testes | `src/jogos/tarja-preta/*.test.mjs`, `scripts/jogos/tarja-preta/fila.test.mjs`, `api/_testes/tarja-preta.test.mjs` |

## Documentos

- [PLANO.md](PLANO.md): decisões (TP-01 a TP-16 e as respostas TP-Q1 a TP-Q4), regras, fila, telas e testes.
- [PLANO-dicas.md](PLANO-dicas.md): decisões das dicas (TPD-01 a TPD-17 e as respostas TPD-Q1 e TPD-Q2), regras, publicação e testes.
- [api.yaml](api.yaml): forma do `conteudo` (com `dicas`) e das `jogadas` (com `{ "dica": true }`).
- [curadoria.md](curadoria.md): critérios, licença CC BY-SA, formato do CSV, dicas e a busca na Wikipédia.
- [telas.md](telas.md): telas, bloco de dicas, acessibilidade e 360 px.

O que a base já decidiu (3 rotas, orçamento, estreia conjunta, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Fila

```bash
npm run jogos:fila -- tarja-preta --buscar              # busca na Wikipédia as páginas do CSV que faltam
npm run jogos:fila -- tarja-preta --buscar --atualizar  # busca de novo os dias que ainda não foram ao ar
npm run jogos:fila -- tarja-preta --conferir            # confere o CSV inteiro (dias, reservas e dicas) e grava o relatório, sem a chave
npm run jogos:fila -- tarja-preta --conferir --dicas-desde=AAAA-MM-DD  # igual, simulando a DICAS_DESDE
npm run jogos:fila -- tarja-preta --rascunho            # aceita fila incompleta
npm run jogos:fila -- tarja-preta                       # final: 30 dias, tudo revisado, fila cifrada
npm run jogos:fila -- tarja-preta --verificar           # confere a fila publicada (informa os dias com dicas)
```

| Opção | O que faz |
|---|---|
| `--conferir` | Valida o CSV, as reservas e as dicas e grava `dados/relatorio.md`. **Não lê a chave e não grava a fila.** O terminal mostra só contagens e o caminho do relatório. Sai com 1 se houver erro. Aceita `--rascunho` |
| `--dicas-desde=AAAA-MM-DD` | Simula a `DICAS_DESDE` numa conferência. Só vale junto com `--conferir` |
| `--verificar` | Diz de que dia a que dia a fila publicada tem dicas ("Dicas: do dia N (DD/MM) ao dia M"), sem conteúdo, e acusa dia futuro sem dica quando a `DICAS_DESDE` está definida |

O terminal mostra só contagens. O CSV, o `artigos.json` e os relatórios ficam fora do git. Nenhum documento, PR ou commit cita artigo, título, trecho ou dica da fila real.

## Dicas

Em cada dia que tem dicas, a pessoa pode pedir até 5, uma por vez, da mais vaga à mais específica. Cada dica soma 5 palpites à contagem que define a faixa na comunidade. Não há confirmação ao abrir (TPD-Q1). Dia sem dicas não mostra o bloco.

| O quê | Como |
|---|---|
| Onde ficam | Campo opcional `dicas` no dia da fila: 5 textos de 10 a 100 caracteres ([api.yaml](api.yaml)) |
| Quem escreve | A curadoria, 5 colunas `dica1` a `dica5` no CSV, conferidas por dois revisores ([curadoria.md](curadoria.md)) |
| Quando valem | A partir da `DICAS_DESDE` (`AAAA-MM-DD`), constante de `scripts/jogos/tarja-preta/fila.mjs`. Dia anterior a ela sai sem dicas, mesmo que o CSV tenha. Até o release 1.20.0, vale `null`: nenhuma dica entra |

### Como as dicas entram no ar

Dia que já foi ao ar nunca ganha dicas. O release garante isso gerando a fila no dia do merge, com `DICAS_DESDE` no dia seguinte (TPD-Q2). Quem faz é o dev, ou um agente na máquina dele com o "sim" dele, porque o passo usa a chave.

1. Escolher o dia D do merge `staging` para `main`.
2. No dia D, na branch do release: trazer o módulo publicado (`git checkout origin/main -- api/_lib/jogos/tarja-preta/fila.gerada.js`), para a proteção de dia publicado comparar com o que está em produção.
3. Gravar `DICAS_DESDE = 'D + 1'` em `scripts/jogos/tarja-preta/fila.mjs`. Rodar `npm run jogos:fila -- tarja-preta` (final, com a chave) e `npm run jogos:fila -- tarja-preta --verificar`. O `--verificar` deve dizer "Dicas: do dia N (D + 1) ao dia 30" e acusar 0 problema.
4. Commit sem conteúdo de dica, bump para **1.20.0** (minor), PR para a `staging` e `staging` para `main`, tudo no dia D.
5. Se o merge na `main` não sair no dia D, repetir os passos 2 e 3 com a nova data antes de mesclar.

Se um dia que já estava no ar ganhar dicas mesmo assim (merge depois da meia-noite), ninguém perde a partida: só quem jogar depois do deploy pode usar dica nesse dia. Não volte a produção para uma versão sem dicas num dia em que alguém usou dica; pause o jogo com `JOGOS_PAUSADOS=tarja-preta` até o dia seguinte.
