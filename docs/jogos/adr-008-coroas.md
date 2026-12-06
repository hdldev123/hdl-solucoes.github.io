# ADR-008 — Coroas

Data: 2026-12-05 · Status: aceita · Produto: site-hdl · Base: [ADR-003](adr-003-motor-desafio-diario.md) · Decisões detalhadas: [coroas/PLANO.md](coroas/PLANO.md#2-decisões)

## Contexto

Coroas é o primeiro jogo diário de conteúdo **gerado** sobre a base do ADR-003: um tabuleiro n×n dividido em n regiões de cor, com uma coroa por linha, coluna e região, sem coroas encostadas. Não há fila: o tabuleiro de cada dia sai de um gerador, a partir da semente secreta do dia (`JOGOS_CHAVE_FILAS`). O repositório é público, então o gerador precisa ser determinístico e a semente real nunca aparece em documento, teste ou saída de script.

## Decisão

1. **Tamanho pelo dia da semana** (CR-01): segunda e terça 7×7, quarta e quinta 8×8, sexta e sábado 9×9, domingo 10×10.
2. **Conteúdo gerado e versionado** (CR-02): `conteudo.tipo = 'gerado'`, com `versoes: [{ desde: null, gerar: gerarV1 }]`. A v1 é imutável.
3. **O aparelho recebe `{ n, regioes }`** (CR-03), com `regioes` em n² letras renomeadas na ordem de leitura. **A solução nunca vai ao aparelho:** com solução única, qualquer posição que cumpre as restrições é a solução, e as regras conferem as restrições sem conhecê-la.
4. **Gerador v1** (CR-04):
   1. a posição das coroas é sorteada por busca com volta atrás;
   2. as regiões crescem a partir das coroas (casa da fronteira e região vizinha sorteadas);
   3. o ajuste move casas da outra solução para regiões vizinhas até a solução ser única. A casa leva junto os pedaços que se soltariam da região de origem, para as duas regiões continuarem ligadas e a coroa plantada ficar no lugar;
   4. dois filtros: no máximo 1 região de 1 casa e resolvível por dedução (confinamento até k = 3), sem chute;
   5. até 300 tentativas; se esgotar, o motor responde `indisponivel`.
5. **Duas provas de unicidade** (CR-05): o resolvedor por busca conta as soluções até 2, e o resolvedor por dedução, com regras corretas, precisa terminar o tabuleiro. Os dois rodam no gerador, nos testes e no `--verificar`.
6. **Jogada única** `{ coroas, ms }` (CR-06): `maxJogadas` = 1. As marcações intermediárias ficam só no aparelho.
7. **Plausibilidade nas regras** (CR-07): tempo mínimo de n − 4 segundos e máximo de 24 h. O aparelho manda `max(ms, mínimo)`.
8. **Comunidade em faixas de segundos** (CR-08), `melhorMenor: true`, 17 faixas até "mais de 1 h".
9. **Relógio** (CR-09, decisão do dev): começa em "Começar", pausa com a página oculta e no botão "Pausar", que cobre o tabuleiro.
10. **Conflitos destacados na hora** (CR-11, decisão do dev) e **sem "Desistir" nem "Ver solução"** (CR-13, decisão do dev).
11. **Regiões sem depender de cor** (CR-14) e **casa de pelo menos 32 px** no 10×10 a 360 px (CR-15).
12. **Sigilo.** Semente real = `HMAC-SHA256(HKDF-SHA256(chave, "hdl-jogos:semente:coroas:real:v1"), dia)`. Os testes usam a semente de ensaio (pública), sementes fixas e uma chave temporária. O script `npm run jogos:fila -- coroas --verificar` prova que a chave real gera 30 dias sem mostrar nenhum tabuleiro.

## Consequências

- Nenhum arquivo comum muda: o jogo usa a `CascaDiaria`, o motor de conteúdo gerado, `sementeDoDia` e `criarAleatorio` como estão.
- O `criarAleatorio` e o `sementeDoDia` da base passam a fazer parte do contrato dos tabuleiros: mudar um deles muda todos os tabuleiros. Os valores congelados do teste (SHA-256 das regiões de 8 sementes fixas) quebram e acusam.
- **Trocar a chave** (`JOGOS_CHAVE_FILAS`) muda os tabuleiros futuros e **não os já jogados**: o dia de hoje já está em cache e na CDN até a virada, mas uma instância nova do servidor geraria outro tabuleiro para hoje. Troque a chave só logo depois da virada.
- O servidor refaz a geração no `POST resultado` de uma instância fria (R12 da base). Medido: 10×10 com p99 de cerca de 25 ms e máximo visto de cerca de 130 ms em 1.500 sementes (meta de 500 ms de p99).
- A trapaça com o tempo (medido no aparelho) é aceita, como na base (§12); a plausibilidade só corta o impossível.

## Como criar a v2

Use a v2 para qualquer mudança que altere a saída do gerador. A v1 depende de tudo isto, e nada disso pode mudar sem uma v2:

- `criarAleatorio` (`aleatorio.js`) e `sementeDoDia` (`chaves.js`), ambos da base;
- a tabela de tamanhos por dia da semana (`TAMANHO_V1_POR_DIA`, em `gerador.js`) e `diaDaSemana` (`regras.js`);
- a ordem de busca de `contarSolucoes`, que decide qual é "a outra solução" e portanto o ajuste;
- as regras de `deduzir` (um filtro do gerador);
- o próprio algoritmo, a ordem dos sorteios e os filtros de `gerador.js`.

As faixas de tempo e o tempo mínimo **não** são do gerador: pertencem às regras (`regras.js`) e ao `comunidade` do `jogo.js`. Mudá-los é uma mudança de regras, tratada no passo 4.

1. Copie para arquivos da v2 (`gerador-v2.js` e, se for mudar, `resolvedor-v2.js`, `deducao-v2.js`, a tabela de tamanhos) tudo o que for mudar. Deixe os arquivos da v1 intactos.
2. Em `api/_lib/jogos/coroas/jogo.js`, acrescente a versão com `desde` num dia **futuro** (depois de hoje e da virada, para a CDN e as instâncias já terem o dia de hoje em cache da v1):

   ```js
   versoes: [
     { desde: null, gerar: gerarV1 },
     { desde: 'AAAA-MM-DD', gerar: gerarV2 },
   ]
   ```

3. Acrescente em `api/_testes/coroas.test.mjs` os valores congelados da v2 (SHA-256 das regiões de sementes fixas) e a conferência de 365 dias. **Não toque nos valores congelados da v1**: eles continuam valendo.
4. Mudou o formato de `conteudo` ou as regras (jogada, tempo mínimo, faixas)? Então mexa em `regras.js`, com `versao` nova, valendo a partir de uma virada de dia futura, e confira a partida salva no aparelho (`partida-local` descarta a de versão diferente). Mudar as faixas muda a distribuição da comunidade: o `comunidade` do `jogo.js` é um só, então só troque as faixas num dia em que a comunidade comece do zero. Se só o tabuleiro muda, `regras.js` fica como está.
5. Rode `npm run jogos:fila -- coroas --medir` e confira a meta (p99 até 500 ms) antes de publicar.
