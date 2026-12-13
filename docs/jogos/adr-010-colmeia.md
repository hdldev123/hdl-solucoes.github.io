# ADR-010 — Colmeia

Data: 2026-12-06 · Status: aceita · Produto: site-hdl · Base: [ADR-003](adr-003-motor-desafio-diario.md) · Decisões detalhadas: [colmeia/PLANO.md](colmeia/PLANO.md#3-decisões)

## Contexto

Colmeia é o segundo jogo diário de conteúdo **gerado** sobre a base do ADR-003, depois de [Coroas](adr-008-coroas.md). A tela mostra 7 letras em hexágonos, uma delas no centro. A pessoa forma palavras de 4 letras ou mais, sempre com a central. Cada palavra dá pontos, e a que usa as 7 letras (pangrama) vale mais. A pontuação sobe por níveis.

Não há fila. As letras e a lista de cada dia saem de um gerador versionado, a partir da semente secreta do dia (`JOGOS_CHAVE_FILAS`), e de um dicionário montado por script com fontes de licença livre. O repositório é público: o dicionário fica nele, mas não revela nenhum dia. Sem a chave, ninguém sabe quais 7 letras caem em qual data.

## Decisão

1. **Fontes e licenças** (CM-01, CM-Q4 (a)). Palavras e classe: PortiLexicon-UD (NILC/C4AI-USP), licença **MIT**, commit `315e063da1f89c89e2097c6e72428ebefb9ab1d1`. Frequência: ordem do `vocab.txt` do NILC-Embeddings (word2vec skip-gram 300), licença **CC BY 4.0**, revisão `6a0c2e7204cf769c46bc37d1f7dd0ad824602ff2`. As duas versões são fixadas e o SHA-256 de cada arquivo é conferido a cada uso.
2. **Corte de frequência 40.000** pela forma mais usada do lema, e pangrama escolhível até 20.000 (CM-02).
3. **Chave sem acento e sem cedilha** (NFD sem marcas): é = e, ç = c. As 7 letras aparecem sem acento (CM-03). **Sem k, w e y**, nas letras e nas palavras (CM-04).
4. **Dicionário no servidor por `import` estático** de `dicionario.gerado.js` (8.800 palavras, 76 KB em disco e cerca de 30 KB em gzip). Ele é lido e preparado na primeira geração e guardado em memória. Não usa `import()`, porque o `gerar` da base é síncrono (CM-05). O SHA-256 do texto é conferido antes de gerar qualquer dia.
5. **Gerador v1** (CM-06): sorteia um pangrama escolhível, sorteia a letra central entre as 7 e aceita o dia se houver de 20 a 70 palavras. Até 300 tentativas. Se esgotar, o motor responde `indisponivel`.
6. **Versão = dicionário + algoritmo** (CM-07). Mudar qualquer um dos dois muda os dias, e isso vira a v2 com `desde` num dia futuro. Um teste congela o SHA-256 do dicionário v1 e o do dia gerado por 8 sementes fixas.
7. **O aparelho recebe `{ letras, centro, palavras }`** (CM-08): as 7 letras em ordem alfabética, a central e a lista do dia em claro, com acento, em ordem da chave. Menos de 1 KB. O risco R5 da base (quem abre a API vê as palavras de hoje) é aceito pelo dev.
8. **Pontos** (CM-09): 4 letras valem 1; da 5ª em diante, 1 por letra; o pangrama vale 7 a mais.
9. **Níveis pelo percentual da pontuação máxima do dia** (CM-10): `floor(100 × pontos ÷ máximo)`. Começando 0, Bom começo 2, Avançando 5, Bom 8, Firme 15, Muito bom 25, Ótimo 40, Incrível 50, Genial 70 e Rainha 100.
10. **Jogada** (CM-11): o índice da palavra na lista do dia, ou `{ "encerrar": true }`. A tentativa inválida não é jogada: o aparelho a avalia com `avaliarTentativa` e mostra a mensagem.
11. **Fim** (CM-12, CM-Q2 (a)): achar a última palavra encerra sozinho (Rainha). O botão "Encerrar o dia" exige pelo menos 1 palavra e é definitivo. **A partida de ontem se encerra sozinha** na próxima abertura, e conta na comunidade e na sequência, se o aparelho já passou pelo Turnstile alguma vez. O módulo `fechar-ontem.js` fica na pasta do jogo e usa só funções exportadas pela base.
12. **Vitória** (CM-Q3 (a)): toda partida encerrada, que sempre tem pelo menos 1 palavra. A sequência passa a contar "dias jogados".
13. **`maxJogadas` = 71** (CM-13): até 70 palavras e o encerramento. O registro tem menos de 300 bytes, sem `limiteCorpo` próprio.
14. **Comunidade em 10 faixas do percentual** (CM-14), `melhorMenor: false`, limites `[1, 4, 7, 14, 24, 39, 49, 69, 99]`. Cada faixa é um nível.
15. **Compartilhar sem letras e sem palavras** (CM-16): nível, percentual, número de palavras e de pangramas e uma barra de 10 casas.
16. **Curadoria do dicionário inteiro** (CM-17), por 2 agentes, e não dos dias. A saída é `bloqueio.mjs` e `acrescimos.mjs`, versionados. A marcação de um revisor só entra com a concordância do outro.
17. **Estreia própria** (CM-15, CM-Q1 (a)): ver abaixo.
18. **Sigilo.** Semente real = `HMAC-SHA256(HKDF-SHA256(chave, "hdl-jogos:semente:colmeia:real:v1"), dia)`. Os testes usam a semente de ensaio (pública) e sementes fixas. Nenhum documento, teste, relatório ou saída de script traz letra ou palavra de um dia.

## Estreia própria

A regra do dev é que cada jogo estreia no dia em que chega à `main`. O dev escolheu a opção (a) da CM-Q1: o jogo gerado ganha um `inicio` opcional, como o `inicio` do módulo de fila.

- O ajuste da base (`definicao.js`, `conteudo.js` e `motor.js`, com testes) vai em PR próprio de correção para a `staging`, antes do PR de release. Sem ele, o jogo gerado não tem número próprio nem ensaio antes da estreia.
- **No PR do jogo:** `conteudo.inicio` em `api/_lib/jogos/colmeia/jogo.js` e `inicio` em `src/jogos/colmeia/meta.js` ficam em `2099-01-01`, o marcador de "ainda sem estreia". Na prévia da branch e na `staging`, a Colmeia fica em ensaio (semente pública e selo "Ensaio"), mesmo com a chave. Ninguém vê o dia real antes da estreia.
- **No PR de release:** as duas datas passam à data do merge, no dia de Brasília. A Colmeia estreia como **#1** nesse dia. O mesmo PR grava em `scripts/jogos/colmeia/publicado.mjs` o `sha256` de `DICIONARIO_V1`.
- Se a release atrasar, troca-se a data no mesmo PR. Depois do início, a data não muda mais.
- Se o merge acontecer antes da data gravada, a produção mostra o cartão no hub e a tela "Estreia em DD/MM" até o dia. É um efeito pequeno. Faça o merge de manhã, para o #1 ter o dia inteiro.
- A versão do site é a do PR de release. Os PRs de jogo não mudam a versão (D-33).

## Consequências

- **Nenhum arquivo comum muda no PR do jogo.** O jogo usa a `CascaDiaria`, o motor de conteúdo gerado, `sementeDoDia` e `criarAleatorio` como estão. Só **importa** `api/_lib/moderacao.js` (no script) e funções exportadas de `src/jogos/diario/` (na tela). Não usa dependência nova.
- O `criarAleatorio` e o `sementeDoDia` da base passam a fazer parte do contrato dos dias: mudar um deles muda todos os dias. Os valores congelados do teste quebram e acusam.
- **Trocar a chave** (`JOGOS_CHAVE_FILAS`) muda os dias futuros e **não os já jogados**: o dia de hoje fica em cache até a virada, mas uma instância nova geraria outro dia. Troque a chave só logo depois da virada.
- O servidor cresce 76 KB (cerca de 30 KB em gzip) na função única, com as 8.800 palavras do dicionário v1. A primeira geração da instância custa alguns milissegundos de carga. Depois, gerar um dia leva menos de 1 ms nas medições do plano.
- Quem abrir a resposta da API vê as palavras de hoje (R5), e isso também serve para a revelação no fim. Dias futuros nunca saem do servidor.
- Palavra imprópria que escape da revisão e vá ao ar exige `JOGOS_PAUSADOS` e correção na v2 com `desde` num dia futuro. O dia de hoje não muda.
- **Licenças.** O texto MIT completo fica no cabeçalho de `dicionario.gerado.js` e no README. Os créditos da tela trazem o copyright, o nome da licença e o link. O crédito CC BY 4.0, com link da licença e aviso de mudança, fica nos créditos da tela e no README. Não há compartilha-igual. Publicar o dicionário no repositório público é permitido pelas duas licenças.
- O PortiLexicon-UD vem do Unitex-PB (LGPLLR), também do NILC, e foi publicado por eles sob MIT. O dev aceitou seguir a licença declarada no repositório do léxico.
- A trapaça com o resultado (o que vem do aparelho) é aceita, como na base: o servidor refaz a partida e só impede o impossível.

## Alternativas descartadas

| Fonte | Licença | Por que não |
|---|---|---|
| VERO (Hunspell pt-BR do LibreOffice) | LGPLv3 e MPL | Não diz a classe da palavra. Tirar lemas pediria heurística, e nomes próprios só se separam pela maiúscula |
| Wikcionário | CC BY-SA 4.0 e GFDL | Compartilha-igual e muito maior para baixar. Fica como reserva se o léxico tiver buracos (CM-Q4 (b)) |
| Listas do IME-USP | CC BY | Projeto parado em 2003: grafia anterior ao Acordo, formas flexionadas misturadas e nenhuma classe |
| MorphoBr (LR-POR) | Apache 2.0 | Repositório de cerca de 560 MB e formato que pede mais conversão. O PortiLexicon-UD dá o mesmo com cerca de 80 MB |
| Frequências do wordfreq | CC BY-SA 4.0 | Compartilha-igual e biblioteca em Python. A ordem do NILC (CC BY 4.0) já basta |
| Estreia sem ajuste de base (CM-Q1 (b)) | — | O número contaria de 06/12 (por exemplo, #15), e a `staging` mostraria o dia real antes da estreia |
| Só o botão de encerrar (CM-Q2 (b)) | — | Quem não encerra até a meia-noite ficaria sem resultado e perderia a sequência |
| Vitória só a partir de Genial (CM-Q3 (b)) | — | Só quem chegasse a 70% contaria para a sequência e para o percentil |

## Como criar a v2

Use a v2 para qualquer mudança que altere a saída do gerador. A v1 depende de tudo isto, e nada disso pode mudar sem uma v2:

- `criarAleatorio` (`aleatorio.js`) e `sementeDoDia` (`chaves.js`), ambos da base;
- o texto do dicionário (`dicionario.gerado.js`), inclusive `bloqueio.mjs` e `acrescimos.mjs`, que o montam;
- o algoritmo, a ordem dos sorteios e a faixa de 20 a 70 palavras de `gerador.js`;
- `chaveDe` e `mascaraDe` (`letras.js`), que decidem o que cabe em cada dia.

Pontos, níveis e faixas **não** são do gerador: pertencem às regras (`regras.js`) e ao `comunidade` do `jogo.js`. Mudá-los é mudança de regras, tratada no passo 5.

1. Copie para arquivos da v2 (`gerador-v2.js` e, se for mudar, um módulo de dicionário novo) tudo o que for mudar. Deixe os arquivos da v1 intactos. Ajustes de lista na v2 entram como remoções e acréscimos sobre o texto da v1.
2. Em `api/_lib/jogos/colmeia/jogo.js`, acrescente a versão com `desde` num dia **futuro** (depois de hoje e da virada, para a CDN e as instâncias já terem o dia de hoje em cache da v1):

   ```js
   versoes: [
     { desde: null, gerar: gerarV1 },
     { desde: 'AAAA-MM-DD', gerar: gerarV2 },
   ]
   ```

3. Acrescente nos testes os valores congelados da v2 (SHA-256 do texto e do dia gerado por sementes fixas) e a conferência de 365 dias. **Não toque nos valores congelados da v1.**
4. Se o dicionário mudou, o script recusa trocar a v1 depois de publicada (`publicado.mjs`). Gere o texto novo como módulo da v2.
5. Mudou o formato de `conteudo` ou as regras (jogada, pontos, níveis, faixas)? Então mexa em `regras.js`, com `versao` nova, valendo a partir de uma virada de dia futura, e confira a partida salva no aparelho. Mudar as faixas muda a distribuição da comunidade: só troque as faixas num dia em que a comunidade comece do zero.
6. Rode `npm run jogos:fila -- colmeia --medir` e confira o tempo (a meta do plano é p99 até 50 ms, contando a primeira carga) antes de publicar.
