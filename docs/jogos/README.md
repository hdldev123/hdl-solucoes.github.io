# Jogos do site — README

Área `/jogos/` do site da HDL. O primeiro minigame é o **Disco de Ouro**; o segundo, o **Primeiro Acorde** ([seção abaixo](#primeiro-acorde)). Plano em [PLANO.md](PLANO.md); decisões técnicas em [adr-001-disco-de-ouro.md](adr-001-disco-de-ouro.md) e [adr-002-primeiro-acorde.md](adr-002-primeiro-acorde.md).

## Onde está cada coisa

| O quê | Onde |
|---|---|
| Rotas `/jogos/`, `/jogos/disco-de-ouro/`, `/jogos/disco-de-ouro/mata-mata/` | `src/jogos/Jogos.tsx` (o `src/App.jsx` carrega sob demanda) |
| Lista de minigames do hub | `src/jogos/registro.js` |
| Contratos (catálogo, áudio, mata-mata, chaves locais) | `src/jogos/disco-de-ouro/contrato.js` |
| Textos da interface e aviso de privacidade | `src/jogos/disco-de-ouro/textos.js` |
| Telas | `src/jogos/disco-de-ouro/DiscoDeOuro.tsx`, `telas/`, `mata-mata/MataMata.tsx` |
| Player de prévias do Deezer | `src/jogos/disco-de-ouro/audio/` |
| Imagem 9:16 | `src/jogos/disco-de-ouro/compartilhar/` |
| API | `api/jogos/[rota].js` → `api/_lib/jogos/` ([contrato OpenAPI](api-disco-de-ouro.yaml)) |
| Catálogo publicado | `public/jogos/disco-de-ouro/catalogo.v1.json` (só o pipeline escreve) |
| Páginas das rotas dos jogos no build (`dist/jogos/…/index.html`, para `/jogos/` com barra não dar 404 na Vercel) | `scripts/jogos/paginas.mjs`, chamado pelo `npm run build` |
| Curadoria (CSV) e relatório | `scripts/jogos/disco-de-ouro/dados/` ([critério](curadoria.md)) |

## Variáveis de ambiente (Vercel)

| Nome | Para quê | Sem ela |
|---|---|---|
| `JOGOS_SEGREDO_SESSAO` | Assina o cookie `hdl_jogos` | Produção e prévia: a API dos jogos responde 503. Máquina do dev: segredo de desenvolvimento |
| `TURNSTILE_SECRET_KEY` | Confere o Turnstile no 1º voto | Produção e prévia: votos recusados (503). Máquina do dev: chave de teste do Cloudflare |
| `VITE_TURNSTILE_SITE_KEY` | Widget do Turnstile no navegador (vai no build) | Usa a chave de teste, que a chave secreta real recusa |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` (ou `KV_REST_API_*`) | Já existem (Caderno e CMS). Fora de produção, os jogos usam chaves `jogos-<ambiente>:…`, separadas das de produção | — |
| `CADERNO_SALT` | Já existe; também faz o hash de IP dos jogos | — |

## Catálogo

```bash
npm run jogos:catalogo -- --rascunho    # aceita linhas não revisadas; marca "rascunho": true
npm run jogos:catalogo -- --parcial     # só alguns anos, tudo revisado e com prévia
npm run jogos:catalogo                  # final: 57 anos × 10, tudo revisado e com prévia
npm run jogos:catalogo -- --verificar   # confere se as faixas publicadas ainda têm prévia
```

1. Edite `scripts/jogos/disco-de-ouro/dados/catalogo.csv`. As colunas obrigatórias estão no [PLANO, C1](PLANO.md#c1--catálogo); a coluna `nota` é livre e o pipeline a ignora.
2. Rode o pipeline e abra `scripts/jogos/disco-de-ouro/dados/relatorio.md`.
3. Para cada aviso (coletânea, remaster, ano do álbum, título diferente, letra explícita), confira a faixa no link do relatório. Se não for a gravação original, cole o id certo na coluna `deezer_id`. Faixa só com letra explícita não toca: troque pela próxima do ranking ([critério](curadoria.md), regra 7).
4. A `fonte` é o ranking em que a música aparece, e a `nota` diz a posição. Confirme o ano de lançamento (as notas com "confirmar o lançamento" vieram de um álbum reeditado no Deezer), ouça a prévia nas linhas de funk, rap e trap para conferir a letra e marque `revisado=sim`.
5. Quando os 57 anos estiverem revisados, rode o modo final.

Regras: o id de uma música publicada nunca muda (os votos apontam para ele). Nunca edite o JSON à mão. Em produção, a API recusa votos com o catálogo em rascunho.

**Verificação periódica:** rode `--verificar` uma vez por mês. As faixas que perderem a prévia aparecem no relatório.

## Primeiro Acorde

Minigame em `/jogos/primeiro-acorde/`: uma música por dia, a mesma para todo mundo, que vira à meia-noite de Brasília. A pessoa ouve trechos de 1, 2, 4 e 8 segundos da prévia do Deezer e escolhe entre 4 opções. Errar ou pular aumenta o trecho. A fila de 30 dias vem de um CSV e fica só no servidor.

**O repositório é público.** Por isso a fila vai cifrada para o git, e o CSV e o relatório ficam fora dele. Nunca escreva em documento, PR ou commit quais músicas estão na fila. A fila real de 30 dias já foi gerada cifrada, com estreia em 2026-12-04, e o `.gitignore` ignora tudo em `scripts/jogos/primeiro-acorde/dados/`, menos `fila.exemplo.csv`.

| O quê | Onde |
|---|---|
| Plano e decisões (PA-D1 a PA-D23) | [primeiro-acorde/PLANO.md](primeiro-acorde/PLANO.md), [adr-002-primeiro-acorde.md](adr-002-primeiro-acorde.md) |
| Contrato da API (`GET desafio`, `POST palpite`) | [primeiro-acorde/api.yaml](primeiro-acorde/api.yaml) |
| Critério de curadoria e formato do CSV | [primeiro-acorde/curadoria.md](primeiro-acorde/curadoria.md) |
| Telas, tocador, sequência e compartilhar | `src/jogos/primeiro-acorde/` (contrato em `contrato.js`; [telas.md](primeiro-acorde/telas.md)) |
| API (mesma função dos jogos) | `api/jogos/[rota].js` → `api/_lib/jogos/primeiro-acorde/` |
| Fila cifrada (gerada pelo script) | `api/_lib/jogos/primeiro-acorde/fila.gerada.js` |
| Fila de exemplo (3 dias, músicas públicas) | `api/_lib/jogos/primeiro-acorde/fila.exemplo.js` |
| Script da fila | `scripts/jogos/primeiro-acorde/fila.mjs` |
| CSV e relatório (fora do git) | `scripts/jogos/primeiro-acorde/dados/` |

### Variável de ambiente

| Nome | Para quê | Sem ela |
|---|---|---|
| `PRIMEIRO_ACORDE_CHAVE` | Chave que cifra e decifra a fila (AES-256-GCM) | Produção e prévia: o jogo responde "sem desafio" (`indisponivel`). Máquina do dev: usa a fila de exemplo |

Onde configurar:

1. Rode `npm run jogos:primeiro-acorde -- --gerar-chave`. O script grava a chave no `.env.local` **sem mostrar o valor** no terminal. Se a variável já existir lá, ele recusa. Para gerar outra, apague a linha da variável antes.
2. Copie o valor do `.env.local` para a Vercel, nos ambientes **Production** e **Preview**. A Preview serve para testar na `staging`; dá para retirar a chave da Preview depois. Development não precisa: no computador do dev vale o `.env.local`.
3. Nunca cole a chave em documento, chat, issue, PR ou commit. Sem a chave, a fila cifrada não se recupera: guarde também uma cópia do CSV fora do repositório.

O jogo também usa as variáveis dos outros jogos (`JOGOS_SEGREDO_SESSAO`, `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`, Redis e `CADERNO_SALT`), as mesmas da tabela acima.

### Comandos

```bash
npm run jogos:primeiro-acorde -- --rascunho            # aceita linhas não revisadas; marca "rascunho": true
npm run jogos:primeiro-acorde                          # final: 30 dias revisados, com prévia
npm run jogos:primeiro-acorde -- --ouvir=3             # URL nova da prévia do dia 3, com #t=inicio,inicio+8
npm run jogos:primeiro-acorde -- --verificar           # confere a fila publicada
npm run jogos:primeiro-acorde -- --gerar-chave         # grava PRIMEIRO_ACORDE_CHAVE no .env.local
```

| Opção | O que faz |
|---|---|
| `--rascunho` | Aceita `revisado=nao`, `deezer_id` vazio e menos de 30 dias; marca `rascunho: true`. Em produção, a API recusa fila em rascunho |
| `--inicio=AAAA-MM-DD` | Data de estreia. Sem ela, mantém o `inicio` do módulo atual |
| `--csv=` | Caminho do CSV. Padrão `scripts/jogos/primeiro-acorde/dados/fila.csv` |
| `--saida=` | Caminho do módulo gerado. Padrão `api/_lib/jogos/primeiro-acorde/fila.gerada.js` |
| `--relatorio=` | Caminho do relatório. Padrão `scripts/jogos/primeiro-acorde/dados/relatorio.md` |
| `--sem-distratores` | Não busca os distratores no Deezer |
| `--forcar` | Libera mudar dia já publicado ou mudar o `inicio` depois que ele já passou. Não tem relação com a chave |
| `--verificar` | Decifra a fila publicada e confere no Deezer, de hoje em diante, prévia, `readable`, letra e países. Mostra a data do último dia. Sai com código 1 se houver problema ou se a fila acabar em 7 dias ou menos (ou já tiver acabado) |
| `--ouvir=N` | Imprime uma URL nova da prévia do dia N e a anotação |
| `--gerar-chave` | Gera a chave nova e grava no `.env.local`, sem mostrar o valor |

Sem argumento, roda o modo final. Sem `PRIMEIRO_ACORDE_CHAVE` válida, o script recusa gravar. O script só grava fila cifrada; o servidor ainda lê o formato aberto, mas só para a fila de exemplo. O script nunca baixa áudio: só lê metadados e imprime endereços.

Passo a passo da curadoria (critério, CSV coluna a coluna, como ouvir e ajustar o `inicio`): [primeiro-acorde/curadoria.md](primeiro-acorde/curadoria.md). Dia que já foi ao ar não muda sem `--forcar`.

### Verificação semanal

Rode `--verificar` toda semana e na véspera do fim da fila. As faixas que perderem a prévia, ficarem com letra explícita ou saírem do Brasil ou dos EUA aparecem na saída. Troque só dias futuros.

### Estenda a fila antes do último dia

A fila de lançamento tem 30 dias. Depois do último dia, o jogo mostra "Sem desafio hoje". O `--verificar` (que sai com código 1 nesse caso) e o relatório avisam quando restam 7 dias ou menos. Prepare os dias novos no CSV e gere a fila de novo antes disso.

### Rodar o Primeiro Acorde localmente

- `npm run dev` abre as telas em `http://localhost:5173/jogos/primeiro-acorde/`; sem as funções da Vercel, a API não responde.
- Com a API: `vercel dev`, com as variáveis acima. Sem a chave e sem fila gerada, vale a fila de exemplo, só fora de produção.

## Rodar localmente

- `npm run dev` abre as telas em `http://localhost:5173/jogos/`. Sem as funções da Vercel, a API não responde: o jogo entra no modo "só neste aparelho" (escolhas salvas localmente, sem porcentagens nem rankings).
- Com a API: `vercel dev`, com as variáveis acima e um Redis de teste.
- Testes: `npm test`. A API usa Redis falso em `api/_testes/jogos.test.mjs`; o pipeline usa um Deezer falso em `scripts/jogos/disco-de-ouro/catalogo.test.mjs`.

## Publicar o item no menu

O menu vem do CMS. Depois do deploy em produção, abra o painel `/admin` › Menu principal, adicione **Jogos** → `/jogos/` depois de **Vagas** e publique. O `PADRAO` de `src/cms/esquema.js` já tem o item, para quando o CMS não responde.

## Novo minigame

1. Crie `src/jogos/<slug>/` e uma entrada em `src/jogos/registro.js`.
2. Acrescente a rota em `src/jogos/Jogos.tsx`.
3. Se precisar de servidor, crie as rotas em `api/_lib/jogos/<slug>.js` e registre em `JOGOS` de `api/_lib/jogos/rotas.js`. Use a mesma função; não crie outra, por causa do limite do plano Hobby.
