# ADR-005 — Emojionário: resposta como índice e emojis limitados ao Emoji 12.1

Data: 2026-12-05 · Status: aceita · Produto: site-hdl · Base: [adr-003-motor-desafio-diario.md](adr-003-motor-desafio-diario.md) · Plano: [emojionario/PLANO.md](emojionario/PLANO.md)

## Contexto

O Emojionário é um dos jogos diários: emojis contam um filme, novela, série, ditado ou expressão, e a pessoa escolhe entre 4 opções. Pela base (ADR-003), a partida roda no aparelho e o servidor entrega o dia de hoje inteiro. O repositório é público, e os dias futuros só existem cifrados.

## Decisões

1. **Resposta como índice `certa`** em `opcoes` (EM-01), sem ofuscação. Como a partida roda no aparelho, esconder a resposta não protege nada (risco R5, aceito). A jogada é `{ opcao: i }`, com `i` o índice na ordem do gerador, para o registro ser igual em qualquer aparelho (EM-02).
2. **Duas ordens.** O gerador sorteia as opções com a chave da fila (`ordenarComChave`), e o aparelho embaralha de novo por semente e número do desafio (EM-04). A primeira esconde a posição da resposta no CSV; a segunda impede que "é a terceira" circule.
3. **Não se ganha por eliminação** (EM-03): cada erro descarta a opção e libera uma pista; no 3º erro a partida acaba em derrota. Fins: `1`, `2`, `3` e `x`; comunidade em categorias.
4. **Emojis até o Emoji 12.1, sem bandeiras** (EM-05), por causa de Android 10 e Windows 10. A conferência fica no gancho da fila (`Intl.Segmenter` e `\p{RGI_Emoji}`, Node 20 ou mais novo, mais uma lista fixa de pontos de código novos). O servidor só confere a forma, porque o leitor do teste-guarda e o `tsc` usam ES2020 e as tabelas do Unicode ficam fora da função.
5. **O `porque` aparece só no fim** (EM-06), como "Por que esses emojis".
6. **Fila em CSV, com reservas** (EM-07 a EM-09): reserva é a linha sem `dia`, conferida e fora da fila; a conferência contra o exemplo público usa o texto das opções e a sequência de emojis.
7. **Compartilhar sem spoiler** (EM-10): ❌ e ✅ mais uma linha de texto.

## Consequências

- Nenhum arquivo comum muda: o jogo entra só nas próprias pastas.
- O gancho exige Node 20 ou mais novo na máquina de quem gera a fila.
- O gancho recusa símbolo que não é emoji, bandeira, ponto de código do Emoji 13.0 em diante (faixas inteiras, inclusive as vazias no 12.1) e aperto de mão, beijo e casal com coração seguidos de tom de pele (13.1 e 14). Sequências ZWJ de pontos antigos geram só aviso (por exemplo, casais e famílias com tons de pele do Emoji 13.1 ou 15.1) e dependem da conferência manual.
- A fila real depende da `JOGOS_CHAVE_FILAS`; sem ela, o jogo roda em ensaio com a fila de exemplo.
