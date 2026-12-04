# Jogos do site — README

Área `/jogos/` do site da HDL. O primeiro minigame é o **Disco de Ouro**. Plano em [PLANO.md](PLANO.md); decisões técnicas em [adr-001-disco-de-ouro.md](adr-001-disco-de-ouro.md).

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
