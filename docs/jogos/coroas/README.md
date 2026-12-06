# Coroas

**Status:** pronto. Não tem fila: o tabuleiro sai da semente do dia e entra no ar na estreia conjunta dos jogos diários.

Jogo diário de lógica em tabuleiro. A grade n×n é dividida em n regiões de cor, e a pessoa põe uma coroa por linha, por coluna e por região, sem coroas encostadas, nem na diagonal. O tamanho cresce na semana (7×7 na segunda, 10×10 no domingo). O resultado é o **tempo**, comparado com o de quem jogou no dia.

| O quê | Valor |
|---|---|
| Slug e sigla | `coroas` e `cr` |
| Grupo no hub | Lógica |
| Ícone (`lucide-react`) | `Crown` |
| Onda de entrega | 2 |
| ADR | [adr-008-coroas.md](../adr-008-coroas.md) |

## Onde fica o código

| O quê | Onde |
|---|---|
| Regras puras (`REGRAS`, `conflitos`, `solucaoValida`) | `src/jogos/coroas/regras.js` |
| Estado do tabuleiro (marcas, toque, arrasto, desfazer) e relógio | `src/jogos/coroas/tabuleiro.js` e `relogio.js` |
| Tela, textos, compartilhar e CSS (`cr-`) | `src/jogos/coroas/` (`Jogo.tsx`, `textos.js`, `compartilhar.js`, `coroas.css`) |
| Definição no servidor | `api/_lib/jogos/coroas/jogo.js` |
| Gerador, resolvedores e conferência | `api/_lib/jogos/coroas/` (`gerador.js`, `resolvedor.js`, `deducao.js`, `conferir.js`) |
| Script de medição e verificação | `scripts/jogos/coroas/fila.mjs` |
| Testes | `src/jogos/coroas/*.test.mjs`, `scripts/jogos/coroas/fila.test.mjs`, `api/_testes/coroas.test.mjs` |

## Documentos

- [PLANO.md](PLANO.md): decisões (CR-01 a CR-17), regras, gerador, telas e testes.
- [api.yaml](api.yaml): forma do `conteudo` e das `jogadas`.
- [curadoria.md](curadoria.md): por que não há curadoria e como conferir o gerador.
- [telas.md](telas.md): telas, acessibilidade e 360 px.

O que a base já decidiu (3 rotas, orçamento, estreia conjunta, sigilo) está em [../README.md](../README.md#jogos-diários) e no [contrato da API](../diario/api.yaml).

## Sigilo e semente

Os tabuleiros reais saem da semente secreta do dia, derivada de `JOGOS_CHAVE_FILAS` (rótulo `hdl-jogos:semente:coroas:real:v1`). Sem a chave, em produção e na prévia, o jogo responde "sem desafio" (`indisponivel`). Na máquina do dev e no ensaio vale a semente de ensaio (pública). **Nenhum documento, teste, PR ou saída de script mostra tabuleiro real.**

## Comandos

```bash
npm run jogos:fila -- coroas --medir       # 365 dias com a semente de ensaio: só tempos e contagens
npm run jogos:fila -- coroas --verificar   # próximos 30 dias com a semente REAL: só "30 tabuleiros ok" e o maior tempo
```

Rode `--verificar` depois de configurar a chave (`npm run jogos:fila -- --gerar-chave`) e antes da estreia: ele prova que a chave real gera os tabuleiros, sem mostrar nenhum. Sai com código 1 se a chave faltar ou se algum tabuleiro falhar na conferência (solução única, regiões ligadas, no máximo 1 região de 1 casa).

## Mudar o gerador

O gerador é versionado e **a v1 nunca muda**: um teste guarda o SHA-256 de 8 tabuleiros de sementes fixas. Qualquer mudança que altere a saída é uma versão nova, com `desde` num dia futuro. Passo a passo em [adr-008-coroas.md](../adr-008-coroas.md#como-criar-a-v2).
