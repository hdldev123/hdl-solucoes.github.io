# ADR-002 — Primeiro Acorde: mesma função, fila cifrada, prévia do servidor e corte pelo relógio da mídia

Data: 2026-12-04 · Status: aceita · Produto: site-hdl · Decisões detalhadas: [PLANO](primeiro-acorde/PLANO.md#2-decisões) · Contrato da API: [api.yaml](primeiro-acorde/api.yaml)

## Contexto

O Primeiro Acorde é o segundo minigame da área `/jogos/`: uma música por dia, igual para todo mundo, e a pessoa ouve trechos de 1, 2, 4 e 8 segundos da prévia do Deezer. Parte da decisão vem do [ADR-001](adr-001-disco-de-ouro.md), que fixou a função única, o Redis e o Turnstile. Este ADR trata do que é novo:

- O plano Hobby da Vercel limita a 12 funções e o site tem 11.
- O servidor guarda a partida e confere a resposta. Nada que identifique a música pode chegar ao navegador antes do fim.
- O repositório `hdldev123/hdl-solucoes.github.io` é **público** (conferido com `gh repo view` em 2026-12-04). Um arquivo da fila em texto puro, em qualquer branch, publicaria as respostas dos 30 dias, para sempre, no histórico.
- A fila nasce de um CSV editado por gente.
- A prévia do Deezer vem com URL assinada, e o navegador precisa cortar o trecho com precisão, também no iPhone.

## Decisão

### PA-D1 — O jogo entra na função única, sem função nova

O Primeiro Acorde usa `api/jogos/[rota].js` com `?jogo=primeiro-acorde` e duas rotas: `GET desafio` e `POST palpite`. O mapa `JOGOS` de `api/_lib/jogos/rotas.js` passa a ter as rotas dos dois jogos. O catálogo do Disco de Ouro só é carregado para o Disco de Ouro, então um problema nele não derruba o Primeiro Acorde. O site continua com 11 funções.

**Alternativas descartadas:**

- *Função nova (`api/primeiro-acorde/[rota].js`).* Passaria de 11 para 12 funções e não deixaria folga no plano Hobby.
- *Rotas do Primeiro Acorde misturadas às do Disco de Ouro, sem separação.* Acoplaria os dois jogos: o catálogo quebrado de um derrubaria o outro.

### PA-D4 — Transição pura em JS e gravação por compare-and-set

A regra do jogo é uma função pura, `aplicarAcao`, testável sem Redis. A gravação é um script Lua, `SCRIPT_JOGADA`, que só grava se o histórico da partida for o mesmo que o servidor leu (compare-and-set). O cliente manda `dia` e `etapa`; se não batem com o servidor, a resposta é 409 com o estado atual (`dia_encerrado`, `etapa_desatualizada` ou `partida_encerrada`).

**Alternativas descartadas:**

- *Regra dentro do script Lua.* A lógica não seria testável sem Lua.
- *Ler e gravar em comandos separados.* Duas jogadas simultâneas poderiam gravar as duas, e um duplo clique em "Pular" pularia duas etapas.

### PA-D5 — A prévia vem do servidor; o navegador toca direto do Deezer

O servidor lê só o campo `preview` de `api.deezer.com/track/{id}` e entrega a URL assinada ao navegador. O cache fica em memória e no Redis por `min(10 min, validade do token − 5 min)`. O `<audio>` toca direto do `dzcdn.net`. O servidor nunca baixa, repassa nem guarda áudio.

Conferido em 2026-12-04: o token da URL vale cerca de 15 minutos e não leva IP; o MP3 da prévia tem etiqueta ID3 vazia (sem título nem artista). A URL da prévia também não traz título nem artista. Ainda assim, ferramentas externas podem identificar a faixa (risco R4, aceito).

**Alternativas descartadas:**

- *JSONP no navegador, como no Disco de Ouro.* Entregaria o `deezerId`, que é a resposta, ao navegador.
- *A função repassar ou cortar o áudio.* Baixa áudio do Deezer, gasta banda e tempo de função e contraria a regra de nunca baixar nem guardar áudio.
- *Web Audio API com `fetch` do MP3.* Fica muda no iPhone com a chave de silêncio ligada (ver PA-D11).
- *Worker gratuito do Cloudflare buscando a URL.* Fica como reserva se o Deezer recusar a Vercel (risco R2 do plano). É serviço novo e precisa do "sim" do dev.

### PA-D9 — Fila cifrada no repositório, chave na Vercel, CSV fora do git

A fila nasce em `scripts/jogos/primeiro-acorde/dados/fila.csv` (fora do git). O script gera `api/_lib/jogos/primeiro-acorde/fila.gerada.js`, um módulo JS com a fila **cifrada** (AES-256-GCM, `node:crypto`). A chave é a variável `PRIMEIRO_ACORDE_CHAVE`, guardada na Vercel (Production e Preview) e no `.env.local` do dev. A Preview serve para testar na `staging` e pode perder a chave depois; Development não precisa, porque o computador do dev usa o `.env.local`. O script `--gerar-chave` grava a chave no `.env.local` sem mostrar o valor e recusa se a variável já existir. O `inicio` (data de estreia) fica em texto aberto, fora da cifra, para o dev ajustar sem a chave. O relatório da curadoria também fica fora do git.

O dev confirmou esta opção em 2026-12-04 (dúvida 1 do plano, opção a).

**Alternativas descartadas:**

- *Tornar o repositório privado e versionar a fila em texto puro (`--aberto`).* Descartada com a confirmação da fila cifrada. O script **não tem** a opção `--aberto`: só grava fila cifrada. O servidor ainda lê o formato aberto, mas só para a fila de exemplo.
- *Aceitar a fila pública.* Estraga o jogo: qualquer pessoa leria as respostas dos 30 dias.
- *JSON cifrado lido por `includeFiles`.* Exige configuração da Vercel e leitura de arquivo em tempo de execução. O módulo JS importado de forma estática é rastreado pelo empacotador sem configuração.

### PA-D11 — Um único `<audio>`, com corte pelo relógio da mídia

O navegador toca com um único elemento `<audio>`. O corte usa o relógio da mídia (`currentTime`), conferido a cada quadro (`requestAnimationFrame`), no evento `timeupdate` e num temporizador de segurança. Web Audio API não entra. O erro esperado do corte é de até 30 ms.

**Alternativas descartadas:**

- *Web Audio API.* No iPhone, fica muda com a chave de silêncio ligada; o `<audio>` toca.
- *Cortar só por temporizador (`setTimeout`).* Se a rede engasgar, o trecho sai mais curto que 1 s. Medir pelo relógio da mídia garante o tempo de som.

## Consequências

- Nenhuma função nova, nenhum serviço novo e nenhuma dependência nova. Uma variável nova na Vercel: `PRIMEIRO_ACORDE_CHAVE` (Production e Preview).
- Chave vazada: trocar a chave não basta, porque as cópias cifradas antigas ficam no histórico do repositório. Troque também as músicas dos dias futuros (risco R8 do plano).
- Chave perdida ou trocada: o servidor não decifra a fila e responde "sem desafio" com motivo `indisponivel`; o log diz "chave errada?". A saída é gerar a fila de novo a partir do CSV com a chave nova. Por isso o CSV precisa de cópia fora do repositório.
- Quem lê o repositório vê só texto cifrado. Quem usar ferramentas externas (por exemplo, apps de reconhecimento de música ou consultas à API pública do Deezer) pode identificar a faixa; a URL da prévia também abre os 30 segundos (risco R4 do plano, aceito pelo dev para um jogo casual: quem trapaceia só estraga a própria partida).
- Dia que já foi ao ar, ou `inicio` que já passou, não muda sem `--forcar` (PA-D21), porque partidas e o gráfico do dia guardam o id da opção por posição.
- A fila é finita (30 dias no lançamento). Acabando, o jogo mostra "sem desafio". O `--verificar` semanal avisa, e sai com código 1, quando restam 7 dias ou menos.
- O servidor passa a chamar o Deezer, sem enviar dado de quem joga. Se o Deezer recusar o IP da Vercel, o desafio sai sem áudio; a reserva é a região `gru1` ou o Worker do Cloudflare.
- O Redis tem 4 grupos de chaves novos (`jogos:pa:*`) e uma ação de limite nova, `jogos-palpite`. O custo é de cerca de 30 comandos por pessoa e dia.

## Mudanças de contrato

| Data | Contrato | Mudança |
|---|---|---|
| 2026-12-04 | API | Versão 1: `GET desafio` e `POST palpite` ([api.yaml](primeiro-acorde/api.yaml)) |
| 2026-12-04 | Fila | Versão 1 do CSV e do módulo `fila.gerada.js` cifrado |
| 2026-12-04 | Script da fila | Sem `--aberto`; `--gerar-chave` grava a chave no `.env.local` sem mostrar o valor e recusa se ela já existir; `--verificar` sai com código 1 também quando a fila acaba em 7 dias ou menos |
| 2026-12-04 | `api/_lib/jogos/rotas.js` | `JOGOS` com os dois jogos; catálogo só para o Disco de Ouro; ação de limite `jogos-palpite` |
