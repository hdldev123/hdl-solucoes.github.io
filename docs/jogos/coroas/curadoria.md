# Coroas — curadoria

Coroas **não tem curadoria nem fila**. Não há CSV, relatório nem agente que revise tabuleiros: cada dia sai do gerador, a partir da semente do dia, e a qualidade vem de provas automáticas, não de olhos humanos. Isso mantém o sigilo (D-28): ninguém vê um tabuleiro antes de ele ir ao ar.

## O que garante a qualidade de cada tabuleiro

O gerador só devolve um tabuleiro que passa em todas estas provas (e `conferirTabuleiro` as repete nos testes e no `--verificar`):

1. **Solução única pela busca.** `contarSolucoes` acha exatamente 1 solução.
2. **Resolvível por dedução, sem chute.** `deduzir` (regras D1, D2 e D3 com k até 3) termina o tabuleiro, e a solução dele é a mesma da busca.
3. **Regiões ligadas por lado**, n regiões e nenhuma vazia.
4. **No máximo 1 região de 1 casa.**
5. **Tamanho certo para o dia da semana** (CR-01).

## Como conferir sem ver tabuleiros

- `npm run jogos:fila -- coroas --medir`: gera 365 dias com a semente de ensaio, confere tudo acima e mostra só tempos e contagens.
- `npm run jogos:fila -- coroas --verificar`: gera os próximos 30 dias com a semente real, confere o mesmo e mostra só "30 tabuleiros ok" e o maior tempo.
- `npm test`: os testes de `api/_testes/coroas.test.mjs` repetem a conferência em 365 dias de ensaio e travam o gerador com valores congelados.

## O que ajustar, e como

Gostou menos dos tabuleiros (regiões muito desiguais, muitas regiões de 1 casa)? Não edite o gerador v1: crie a v2 com `desde` num dia futuro ([adr-008-coroas.md](../adr-008-coroas.md#como-criar-a-v2)). Os números atuais estão no [PLANO, seção 5.4](PLANO.md#54-tempo-de-geração).
