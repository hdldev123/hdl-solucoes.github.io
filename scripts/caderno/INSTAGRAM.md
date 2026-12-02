# Carrossel do Caderno HDL no Instagram

Cada notícia nova do Caderno vira um carrossel no Instagram da HDL Soluções. O workflow
`.github/workflows/caderno-instagram.yml` roda depois da coleta, usa a "Instagram API with
Instagram Login" (host `graph.instagram.com`, sem Página do Facebook) e publica no máximo
1 notícia por rodada. Os slides são servidos pelo site em `/api/caderno/ig/{slug}.{n}.jpg`.

> Os nomes dos menus no painel da Meta mudam com frequência. Confirme os nomes exatos na
> tela; o que importa é o produto, as permissões e o token descritos abaixo.

## 1. Preparar a conta

1. A conta do Instagram da HDL precisa ser **profissional** (Comercial ou Criador de conteúdo).
   No app: Configurações > Tipo de conta e ferramentas > Mudar para conta profissional.
2. Não é necessário ter Página do Facebook vinculada.

## 2. Criar o app na Meta for Developers

1. Acesse <https://developers.facebook.com/apps> e crie um app do tipo **Business**.
2. Adicione o produto **Instagram** e abra **API setup with Instagram login**.
3. Em funções do app (App roles / Instagram Testers), adicione a conta da HDL como
   **Instagram Tester** (ou role equivalente).
4. No Instagram da HDL, aceite o convite: Configurações > Apps e sites > Convites de testadores.
   Enquanto o app estiver em modo de desenvolvimento, só contas com role conseguem usá-lo,
   o que basta para publicar na própria conta.

## 3. Gerar o token e anotar o user ID

1. Na tela "API setup with Instagram login", use **Generate token** para a conta da HDL e faça
   login/autorize. As permissões necessárias são `instagram_business_basic` e
   `instagram_business_content_publish`.
2. O token gerado ali já é de **longa duração (60 dias)**. Copie-o (aparece uma vez).
3. Anote o **Instagram user ID** da conta (aparece ao lado da conta na mesma tela, ou use
   `GET https://graph.instagram.com/me?fields=user_id,username` com o token).

## 4. Cadastrar no GitHub

Em Settings > Secrets and variables > Actions:

| Tipo | Nome | Valor |
| --- | --- | --- |
| Secret | `INSTAGRAM_ACCESS_TOKEN` | token de longa duração do passo 3 |
| Secret | `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | já existem (usados pelo site) |
| Variável | `INSTAGRAM_USER_ID` | user ID anotado (opcional: se vazio, é descoberto via `/me`) |
| Variável | `INSTAGRAM_ATIVO` | **`false`** no início |
| Variável | `INSTAGRAM_API_VERSION` | opcional, padrão `v24.0` |
| Variável | `SITE_URL` | URL pública do site, sem barra final |

## 5. Testar em dry-run

1. Actions > "Caderno HDL — carrossel no Instagram" > Run workflow, marcando `dry_run`
   (opcionalmente informe um `slug`).
2. Baixe o artifact `instagram-preview`: contém `{slug}-1.jpg` ... e `{slug}-legenda.txt`.
   Revise visual, texto, fontes e hashtags. O dry-run não chama o Instagram nem grava no Redis.

## 6. Ligar

1. Mude a variável `INSTAGRAM_ATIVO` para `true`.
2. A partir da próxima coleta bem-sucedida, a notícia é publicada. Também dá para rodar o
   workflow manualmente (sem dry-run) com um `slug`.
3. Com `INSTAGRAM_ATIVO` diferente de `true`, o workflow só registra no resumo o que seria
   publicado.

## 7. Link na bio

O carrossel diz "link na bio". Configure o link da bio para `{SITE_URL}/caderno`.

## Como pausar

Defina `INSTAGRAM_ATIVO=false`. Nada é publicado e nenhuma chamada à API é feita.

## Token

- O token dura 60 dias. O script o renova automaticamente a cada ~3 dias e guarda o novo no
  Redis (chave `caderno:instagram:token`), que tem prioridade sobre o secret.
- Se o token expirar (erro 190 / "token inválido ou expirado"): gere um novo no painel
  (passo 3), atualize o secret `INSTAGRAM_ACCESS_TOKEN` e **apague a chave
  `caderno:instagram:token` no Redis** (console do Upstash), para o novo secret voltar a valer.

## Idempotência e limites

- Marca de publicada: `caderno:instagram:publicado:{slug}` (sem TTL). Trava de 15 min:
  `caderno:instagram:trava:{slug}`. Para republicar uma notícia, apague a marca dela.
- A Meta limita a **50 publicações por 24h** por conta (um carrossel conta como 1). O volume
  do Caderno (~7 por dia) fica bem abaixo. Ao atingir limite, o workflow avisa e sai sem erro.
