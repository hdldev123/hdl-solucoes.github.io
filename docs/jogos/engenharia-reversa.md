# Engenharia reversa do saveonegame.com/music e plano da versão brasileira

> Referência de comportamento, fluxo de telas, modelo de dados e API para o **Disco de Ouro**.
> Origem: documento colado pelo dev na conversa de planejamento em 2026-12-03 (o original está em outra organização e não abre deste ambiente). Transcrito sem mudar números nem conclusões; só as tabelas foram refeitas em Markdown.
> Decisões que **mudaram** depois deste documento estão em [PLANO.md](PLANO.md) (hospedagem, fonte de áudio, capas). Onde os dois divergem, vale o PLANO.

3 de dez. de 2026

## Resumo

No saveonegame.com/music você escolhe 1 música entre 10 opções por ano, de 1970 a 2025 (56 anos), e depois põe as 56 escolhas num mata-mata até sobrar uma. É um app de página única em React, servido pela Cloudflare, sem login. O que prende o usuário são três coisas: a prévia de 20 s que toca sozinha, a porcentagem da comunidade que aparece logo depois de cada escolha e os rankings globais.

Números observados em 3 de dezembro de 2026:

- 560 músicas na edição "todos os gêneros" (cerca de 10 por ano) e mais 460 na edição Rap / Pop / R&B (10 por ano, 1980–2025).
- 142.440 votos em 1970 contra 46.944 em 2025: mais ou menos 1 em cada 3 pessoas que começam chega ao último ano.
- 19.595 mata-matas concluídos na edição de música.
- Domínio registrado em 10 de setembro de 2026. Não há contas de usuário, só uma sessão anônima.

Decisões propostas para a versão brasileira (detalhes na seção "Proposta para a versão brasileira"):

- Manter o loop central quase igual: 10 opções por ano de 1970 a 2025, prévia em áudio, porcentagem da comunidade depois de cada voto e mata-mata no final.
- Resolver o áudio por um caminho licenciado, com prévias oficiais via API ou players embutidos. O original hospeda recortes próprios em MP3.
- Lançar só com "Todos os gêneros" e abrir edições por gênero (sertanejo, funk, MPB, rock nacional) depois.
- Marcar títulos e artistas com `translate="no"`. O Google Tradutor do navegador traduziu os nomes no original: "Killer Queen – Queen" virou "Rainha Assassina – Rainha".

## Contexto e números de uso

O site tem menos de 3 meses e cresceu rapidamente com vídeos de YouTube e posts em fóruns. Em 25 dias, os votos de 1970 passaram de 44.438 para 142.440 (3,2 vezes).

- Autor: o rodapé diz "SITE MADE BY KUSHLORD". Não há empresa nem contato.
- Datas: domínio registrado em 10 set 2026 pela Name.com, com dados do dono ocultos (Gridinsoft). A primeira captura no Wayback Machine é de 11 set 2026 (saveonesong.org).
- Divulgação: a /music é usada em séries de YouTube "década por década". A versão de jogos rodou em fóruns como o ResetEra.
- Antecessor: o formato "Save One Song" já existia no Roblox, com 450,7 mil visitas (Bloxodes). Já surgiram clones, como o saveonesong.org.

| Edição | Anos | Observação |
|---|---|---|
| Games | 1980–2025 | Edição original; tem "títulos" de perfil (conquistas) |
| Movies | 1970–2025 | |
| Movies · Black Edition | 1990–2025 | |
| Live Action TV | 1980–2025 | |
| Cartoons | 1980–2025 | Variantes com 5 ou 10 opções por ano |
| Anime | 1980–2025 | Variantes com 5 ou 10 opções por ano |
| Music · All genres | 1970–2025 | Foco deste documento |
| Music · Rap / Pop / R&B | 1980–2025 | Rota /music/rap-pop-rnb |

Dados da API ao vivo em 3 dez 2026, comparados com o arquivo estático `community-snapshot.json`, gerado em 8 nov 2026:

| Métrica (música) | 8 nov 2026 | 3 dez 2026 |
|---|---|---|
| Votos em 1970 | 44.438 | 142.440 |
| Mata-matas concluídos | 3.898 | 19.595 |
| Indicações da comunidade (todas as edições) | – | 1.460 |

A maior perda acontece nos primeiros anos: 31% dos votos somem entre 1970 e 1974. Na versão BR, isso pede um começo rápido, com o modo rápido visível e a % da comunidade já no primeiro ano.

## Mapa de telas e fluxo

Tudo acontece em duas rotas: `/music`, com o menu, as telas de ano e as listas, e `/last-one-standing?edition=music`, com o mata-mata. As demais telas são estados internos do React ou janelas sobrepostas, sem URL própria. Os textos entre aspas são os originais em inglês, lidos no código.

O laço de cima se repete 56 vezes, e o mata-mata só aparece no fim ou para quem chama pelo menu.

| Tela | O que mostra | Controles principais |
|---|---|---|
| Menu da edição | Pílula com GAMES, MOVIES, TV SHOWS e MUSIC; abas "All genres" e "Rap / Pop / R&B"; título "MUSIC" em letreiro retrô | "Continue", New, "Deathmatch results", "Skip to year", "Rankings", "Your picks", "Vote next rotation" |
| Ano | Título do ano e grade 5×2 com 10 cartas: capa, play, título, artista e botão "Save" | Chave "Fast mode", "Previous year", fechar, liga/desliga música ambiente, volume |
| Resultado do ano | As mesmas cartas escurecidas, com a % da comunidade em cada uma e a escolhida destacada; texto "Click to continue" | Clique em qualquer lugar para ir ao próximo ano |
| "Skip to year" | Grade 8×7 com os anos de 1970 a 2025; anos já escolhidos com ✓ e esmaecidos | Clique num ano para abrir |
| "Your picks" | Grade de ano, capa, título e artista de cada escolha | "Save My Results" baixa uma imagem PNG; se falhar, oferece "Save results as text" |
| "Rankings" globais | 6 cartões com o líder de cada década; abaixo, por ano, o top 7 com barra e %, mais "mostrar mais 3"; o seu voto vem marcado | Fechar |
| "Last One Standing" | Duas cartas lado a lado com "VS", "Round N · X remaining" e "Choose the one you want to keep" | "Keep this song", voltar um confronto, "Clear All" |
| Vencedor | Capa grande do campeão e ranking global de mata-mata ("N deathmatches completed") | "Save My Results", "Clear All" |
| "Community picks" | Janela com 3 abas: "Upload a pick", "Vote next rotation" e "Your submissions" | Formulário de envio, votar, tocar clipe de 20 s |

No rodapé de quase todas as telas aparece "Site made by kushlord". A fonte do título é uma "street-fighter-large" e os textos usam Bebas Neue e Limelight. A paleta é preto com amarelo-ouro e discos de vinil desfocados ao fundo.

## Mecânica central: uma música por ano

Cada ano é uma rodada de escolha única entre 10 cartas. A música salva vira um voto público, e o jogo mostra na hora quanto a comunidade concorda com você. Esse retorno imediato é o que leva a pessoa para o ano seguinte.

1. **Entrada.** "New" começa em 1970 e "Continue" retoma no ano salvo na sessão. O código também tem uma tela "Choose your starting year", que não testei na /music.
2. **Carregamento.** Enquanto as capas carregam, aparecem "Loading song covers", "Songs from 1973" e um quadro "DID YOU KNOW?" com dicas de uso ("Click to skip a preview. Hold left click to skip silently.").
3. **Revelação no modo normal.** As cartas aparecem uma por vez, a cada 5 s, e cada uma toca 5 s da prévia. Os botões "Save" ficam desativados até a décima carta, ou seja, uns 50 s por ano. Clicar pula a prévia atual, segurar o clique avança em silêncio e Espaço pausa.
4. **"Fast mode".** Com a chave ligada, as 10 cartas aparecem de uma vez e nada toca sozinho. Clicar na capa toca ou pausa a prévia de 20 s.
5. **Salvar.** O clique em "Save" registra o voto do ano no servidor (`POST /api/votes`). A tela troca para o resultado: as cartas ficam escuras, cada uma mostra sua % (ex.: 1973, "Dream On" com 20,7% e "Free Bird" com 17,6%) e a escolhida fica com borda amarela.
6. **Avançar.** "Click to continue" leva ao ano seguinte, e o servidor guarda a posição (`POST /api/session` com o ano). "Previous year" permite voltar e trocar um voto, e a API aceita `DELETE` para retirar o voto anterior.
7. **Fim.** Depois de 2025, as escolhas viram a lista "Your picks" e a entrada para o mata-mata.

Detalhes que valem copiar:

- **Modo só no aparelho.** Se a API de sessão falha, o jogo não trava. Ele passa a gravar o progresso no localStorage (`save-one-device-only-progress-v1:music`) e continua mostrando porcentagens. Isso apareceu na prática quando bloqueei as chamadas de escrita durante o teste.
- **Áudio pré-carregado.** As prévias são baixadas antes e tocadas como `blob:`, sem atraso ao virar a carta. Mensagens de erro específicas cobrem o bloqueio de autoplay ("A preview could not play automatically…").
- **Dois volumes.** A música ambiente (`/audio/poolside.m4a`, 2 MB, em loop) tem chave própria, e o volume das prévias é separado. Os dois ficam no localStorage.
- **Ordem fixa.** As 10 cartas seguem sempre a ordem do catálogo, sem embaralhar. Isso favorece quem aparece primeiro, e na versão BR vale embaralhar por sessão.

## Mata-mata ("Last One Standing")

O mata-mata é eliminatório simples. As 56 escolhas são embaralhadas em confrontos de duas, e a vencedora de cada um avança. Com 56 músicas são 55 confrontos em 6 rodadas, e o texto da tela resume a regra: "Your top pick from each year gets shuffled into head-to-head rounds. Keep choosing until only one is left standing."

- **Requisito:** escolhas de pelo menos 2 anos ("Save picks from at least two years to start a deathmatch."). Por isso dá para jogar o mata-mata sem terminar todos os anos.
- **Confronto:** duas capas grandes com o ano em cima, "VS" no meio e um botão "Keep this song" embaixo de cada uma. As duas prévias tocam em sequência, e o cabeçalho mostra "Round 6 · 2 remaining".
- **Byes:** o código trata números ímpares de participantes. Quando sobra uma música na rodada, ela passa direto.
- **Desfazer:** "Go back one matchup and choose again" volta um confronto.
- **Estado salvo:** fica no localStorage, na chave `save-one-deathmatch-device-only-v1:music`, com só três campos úteis: `id` (UUID), `order` (as 56 entradas já embaralhadas) e `choices` (a vencedora de cada confronto, em ordem). O chaveamento inteiro é refeito a partir disso, e desfazer é só tirar o último item de `choices`. Vale copiar.
- **Várias abas:** há mensagens para quando o mesmo mata-mata muda em outra aba ("This matchup changed in another tab…").
- **Recomeçar:** se já existe um mata-mata salvo, o jogo pede para retomar ou apagar tudo ("Clear All"), e esse botão limpa todas as edições.
- **Envio do vencedor:** ao terminar, aparece "Saving your winner…" e o resultado vai para `/api/deathmatch`. Uma chave `save-one-deathmatch-confirmed-v1:` marca o envio, pelo jeito para não contar o mesmo mata-mata duas vezes.
- **Ranking global:** `GET /api/deathmatch?edition=music` devolve o total de mata-matas e, por música, vitórias e %. Em 3 dez 2026 eram 19.595 mata-matas, e a lista abaixo dá o topo do ranking.

| # | Música (ano) | Vitórias | % |
|---|---|---|---|
| 1 | Runaway – Kanye West feat. Pusha T (2010) | 533 | 2,7 |
| 2 | Stairway to Heaven – Led Zeppelin (1971) | 414 | 2,1 |
| 3 | Billie Jean – Michael Jackson (1982) | 410 | 2,1 |
| 4 | Purple Rain – Prince and the Revolution (1984) | 354 | 1,8 |
| 5 | Flashing Lights – Kanye West feat. Dwele (2007) | 334 | 1,7 |
| 6 | Bohemian Rhapsody – Queen (1975) | 332 | 1,7 |

O maior campeão só tem 2,7% das vitórias. Isso mostra que o mata-mata é bem pessoal, e por isso funciona como conteúdo para compartilhar.

## Rankings e rotação da comunidade

O catálogo não é fixo. A cada 3 dias, as 2 indicações mais votadas pela comunidade podem entrar no lugar das 2 músicas menos escolhidas. Isso dá motivo para a pessoa voltar mesmo depois de terminar.

### Rankings globais

- `GET /api/rankings?edition=music` devolve, para cada ano, o total de votos e o top 10 dividido em `top` (7 primeiros) e `rest` (3 seguintes), com votos e %. A resposta tem cache de 30 s.
- A tela abre com os líderes de cada década ("Decade leaders by total picks. Rankings and percentages use the current lineup.") e segue com a lista de cada ano, a barra de %, "mostrar mais 3" e a marca "(your vote)".
- Os números na tela batiam com o arquivo estático `/community-snapshot.json` de 8 nov, e não com a API ao vivo. Em 1970, a tela dava Paranoid com 26,9%, e a API, 33%. Tudo indica que o site mostra um retrato congelado para aliviar o servidor, mas isso deixa o ranking desatualizado.

### Indicações e votação ("Community picks")

- **Regra:** "Top 2 must outvote the bottom 2 · Every 3 days". A API expõe `rotationDays: 3`, `rotationSlots: 2` e a data da próxima troca, que era 4 dez 2026, 06h (horário de Brasília).
- **Enviar ("Upload a pick"):** o formulário pede categoria (8 edições), ano, título, artista e uma miniatura (PNG, JPG ou WebP, até 8 MB). Pede também um arquivo de áudio (MP3, WAV, M4A ou OGG, até 25 MB) e o segundo onde o recorte começa. O navegador corta 20 s com um Web Worker (`audio-encoder.worker`), confere o volume ("This clip is still too loud. Choose another section.") e mostra a prévia antes do envio.
- **Normalização:** o servidor guarda o áudio normalizado em −18 LUFS (`audioNormalization.targetLUFS`), com hash SHA-256.
- **Moderação:** cada envio tem status (`approved`, `rotated`) e `approvedAt`, e há um painel "MODERATION" com "Moderator password".
- **Votar ("Vote next rotation"):** cartões com capa, ano · categoria, título, artista, "Play · 20 sec" e "Vote for this pick", com filtros de categoria e ano. A regra é "One vote per pick per day".
- **Volume:** havia 1.460 indicações em 3 dez 2026, sendo 626 de música (todos os gêneros) e 112 de rap/pop/R&B. A indicação de música que li como exemplo ("From The Start", de Laufey) tinha 7 votos.
- **Histórico:** `GET /api/recommendations/catalog` lista as trocas passadas com quem entrou, quem saiu e os votos de cada lado. Mídia enviada fica em `/api/recommendations/media/<edição>/community-<uuid>/audio.mp3` e `cover.webp`.

## Catálogo e assets

O catálogo inteiro vai dentro do JavaScript (um bundle de 1,5 MB que também carrega jogos, filmes e TV). Cada música tem apenas 5 campos, e áudio e capa são arquivos estáticos com cache de 1 ano.

```json
{
  "id": "song-1974-waterloo",
  "title": "Waterloo",
  "artist": "ABBA",
  "audio": "/song-previews/song-1974-waterloo.mp3?v=<hash de 12 caracteres>",
  "poster": "/song-covers/song-1974-waterloo.webp?v=<hash de 12 caracteres>"
}
```

- **Identificador:** `song-<ano>-<título em slug>`. O ano vem do próprio id, e o catálogo é um objeto `{1970: [...], 1971: [...]}`.
- **Três blocos no código:** "todos os gêneros" com 560 músicas (cerca de 10 por ano, 1970–2025) e "Rap / Pop / R&B" com 460 (10 por ano, 1980–2025), das quais 236 se repetem na lista geral. O terceiro bloco tem cerca de 400 músicas com o campo `year` explícito, 283 delas fora das duas listas. Pelo jeito é uma reserva para trocas, mas isso é dedução minha.
- **Curadoria:** mistura sucessos mundiais, clássicos cultuados e peças de outros países. Em 1970 entram "Bridge Over Troubled Water", "Paranoid", "ABC" e "Feliz Navidad". Em 1971 aparece "Dum Maro Dum", da Índia.
- **Prévias:** MP3 de 20 s com uns 240 KB (cerca de 96 kbps), em `/song-previews/<id>.mp3`. Todas são recortes hospedados pelo próprio site, sem Spotify, YouTube ou Deezer.
- **Capas:** WebP de 300×300 px com uns 9 KB, em `/song-covers/<id>.webp`. São as capas dos álbuns ou singles originais.
- **Cache:** `public, max-age=31536000, immutable` nos assets, com o `?v=<hash>` forçando a atualização quando o arquivo muda.
- **Pré-carga:** ao abrir o menu, o site já baixa as capas dos primeiros anos.

Para a versão BR, 560 músicas dão uns 134 MB de prévias e 5 MB de capas, se forem hospedadas do mesmo jeito. O ponto delicado é o direito de usar esses recortes, tratado em "Riscos".

## Arquitetura técnica

A arquitetura é enxuta. O site é uma página React estática na borda da Cloudflare, com uma API JSON pequena para sessão, votos, rankings, mata-mata e indicações. Todo o resto é arquivo estático com cache longo.

Só a caixa da API muda a cada jogada. Todo o resto é arquivo que a CDN serve do cache.

| Camada | O que foi observado | Certeza |
|---|---|---|
| Frontend | React em StrictMode, build do Vite (`/assets/index-<hash>.js` como `type="module"` e `index-<hash>.css`), HTML de 710 bytes, 1 bundle de 1,5 MB sem divisão de código e 1 Web Worker de áudio | Observado |
| Fontes | `street-fighter-large.woff2`, `bebas-neue.woff2` e `limelight.woff2`, todas no próprio domínio | Observado |
| Rotas | `/`, `/movies`, `/tv-shows`, `/music`, `/music/rap-pop-rnb` e `/last-one-standing?edition=music`, atendidas pelo mesmo app de página única | Observado |
| CDN e hospedagem | Cabeçalho `server: cloudflare` e `cf-cache-status: HIT`; os etags de 32 caracteres hexadecimais nos arquivos são típicos de Cloudflare Pages ou R2 | Observado / dedução |
| API | Rotas `/api/*` em JSON no mesmo domínio, com cache de 30 s nos rankings. O mais provável é Cloudflare Workers ou Pages Functions | Dedução |
| Sessão | Anônima, criada por `GET /api/session?edition=music`, sem login. A extensão do navegador bloqueou a leitura do identificador, então o cookie não foi confirmado | Parcial |
| Armazenamento local | Progresso de reserva, mata-mata, volume e música ambiente no localStorage (chaves no Apêndice) | Observado |
| Métricas | Só o Cloudflare Web Analytics (`beacon.min.js` e `POST /cdn-cgi/rum`). Não vi Google Analytics, pixels nem anúncios | Observado |
| Retrato da comunidade | `/community-snapshot.json`: rankings, mata-matas e títulos de todas as edições, gerado em 8 nov 2026 | Observado |

Um detalhe da engenharia: existe um modo "LOCAL PREVIEW" (`/music-preview/catalog.json`, "MUSIC - Local preview") que o autor usa para testar o catálogo antes de publicar. Em produção, esse endereço devolve a página HTML.

## Proposta para a versão brasileira

A recomendação é copiar o loop central do original e mudar três coisas: a origem do áudio, a ordem das cartas e o ranking ao vivo. A arquitetura pode ser a mesma, porque aguentou o pico viral com uma API mínima.

### Escopo do lançamento

- **Jogo:** 1 música brasileira por ano, de 1970 a 2025, com 10 opções por ano (560 músicas). Modo normal com revelação carta a carta, "modo rápido", "ano anterior", "pular para o ano" e "continuar".
- **Comunidade:** % de cada opção logo após o voto e ranking global por ano e por década, os dois calculados ao vivo e com cache curto.
- **Mata-mata:** o mesmo do original, com estado `order` + `choices`, desfazer e ranking global de campeãs.
- **Compartilhar:** imagem vertical (9:16) com as escolhas ou a campeã, pensada para Stories e TikTok. O original só exporta uma imagem de grade.
- **Fica para depois:** edições por gênero, indicações da comunidade com rotação, "títulos" de perfil e outras categorias (novelas, filmes nacionais).

### De onde vem o áudio

| Opção | Prévia | O que as regras dizem | Avaliação |
|---|---|---|---|
| API do Deezer | 30 s em MP3, sem login | Guardar o áudio no aparelho ou offline é proibido, e nenhum áudio pode ficar disponível para download | Melhor opção para o lançamento: tocar direto do Deezer, sem hospedar arquivos. Ler os termos completos antes, por causa do uso comercial |
| Spotify Web API | 30 s, mas indisponível | Apps novos, registrados a partir de 27 nov 2024, perderam acesso aos links de prévia | Descartar |
| iTunes Search API | 30 s | Prévias servem só para promover a loja e "not for entertainment purposes", ao lado de um selo da loja | Arriscado: um jogo é justamente entretenimento |
| Recortes próprios (como o original) | 20 s, controle total | Exige licença das gravadoras e editoras e o recolhimento no ECAD | Melhor experiência, mas o custo e o prazo dependem de advogado e licenciamento |

O Deezer devolve também a capa e o ID de cada faixa. Assim, o catálogo BR pode guardar só `deezerId`, ano, título e artista, e o resto vem da API. As prévias do Deezer têm 30 s, e o jogo pode tocar só um trecho delas, como o original faz com os 5 s do modo normal.

> **Atualização (PLANO.md, 2026-12-03):** a leitura completa dos termos do Deezer (atualizados em 27/10/2026) mostrou cláusulas que conflitam com este uso (III.3, III.1, III.6). O dev decidiu seguir com o Deezer em player próprio, conhecendo esses pontos. Ver "Fonte de áudio e capas" no PLANO.

### Catálogo brasileiro

- **Regra do ano:** ano de lançamento da gravação original, sem regravações. O original anota a mesma regra no código ("First release year used").
- **Mistura por ano:** 10 faixas cobrindo os gêneros fortes daquela época. Nos anos 70 entram MPB, samba e rock; nos 80, rock nacional e brega; nos 90, axé, pagode, sertanejo e rap; de 2000 em diante, funk, sertanejo universitário, pop e trap.
- **Fontes de curadoria:** listas editoriais para os clássicos, como as 100 maiores músicas brasileiras da Rolling Stone Brasil, paradas de fim de ano para os sucessos de cada ano e uma rodada de revisão da equipe.
- **Identificador:** manter o padrão `song-<ano>-<slug>`, que deixa os links e o ranking legíveis.

### Stack sugerida

- **Frontend:** React + Vite, como o original, com o catálogo num JSON separado do JavaScript para atualizar sem novo deploy.
- **Borda e API:** Cloudflare Pages com Workers. Os votos e sessões vão num banco SQL (D1 ou Postgres), e os rankings, num cache de 30–60 s.
- **Tabelas mínimas:** `songs`, `sessions`, `votes` (único por sessão + ano), `deathmatch_results` (único pelo UUID do mata-mata).
- **Antifraude:** um voto por sessão por ano, limite por IP e Cloudflare Turnstile no primeiro voto. O original não mostra nenhuma barreira visível.

> **Atualização (PLANO.md, 2026-12-03):** o jogo roda dentro do site da HDL (Vercel + Upstash Redis). O modelo de dados virou um mapa de chaves no Redis.

### Melhorias sobre o original

- Embaralhar as 10 cartas por sessão, para tirar a vantagem de quem aparece primeiro.
- Mostrar % ao vivo, em vez de um retrato antigo.
- `translate="no"` e `lang="pt-BR"` nos nomes de músicas e artistas.
- Tela final com "você concorda com a maioria em X de 56 anos", calculado dos votos. Esse tipo de resumo de perfil existe no original só para jogos.

## Riscos e plano de construção

O maior risco não é técnico. É o direito de tocar trechos das músicas, e isso deve ser resolvido antes de montar o catálogo. Não sou advogado: os pontos abaixo servem para orientar a conversa com um especialista em direito autoral.

| Risco | Por que importa | Como reduzir |
|---|---|---|
| Áudio das prévias | O original hospeda recortes de gravações comerciais. Fazer igual no Brasil envolve gravadoras, editoras e ECAD | Tocar prévias oficiais via API (Deezer) sem guardar o áudio, ou licenciar com assessoria jurídica |
| Envio de áudio pela comunidade | No original, qualquer pessoa sobe 20 s de qualquer faixa | Na versão BR, a indicação é uma busca no catálogo do Deezer, sem upload de arquivo |
| Capas de discos | São obras protegidas | Usar as capas que a própria API entrega, com crédito à fonte |
| Votos falsos | Sessão anônima facilita votar em massa | Um voto por sessão e ano, limite por IP, Turnstile |
| Pico de acesso viral | O original chegou a mais de 140 mil votos só em 1970 | Assets com cache longo na CDN e rankings com cache de 30–60 s |
| Autoplay bloqueado | Navegadores, principalmente no celular, bloqueiam áudio sem toque | Exigir um toque para começar e mensagens de erro como as do original |
| Polêmica da curadoria | Faltar um gênero ou região gera reclamação | Publicar a regra de seleção e abrir indicações na fase 3 |

### Plano em fases

1. **Validação jurídica e de áudio (1–2 semanas).** Fechar a fonte de áudio, testar a API do Deezer com 20 faixas de anos diferentes e confirmar quantas têm prévia.
2. **Catálogo (2–3 semanas, em paralelo).** Montar a planilha com ano, título, artista, gênero e `deezerId` das 560 faixas e fazer a revisão da equipe.
3. **Jogo e API (2–3 semanas).** Tela de ano, modos normal e rápido, votos, sessão, % ao vivo, "pular para o ano", "suas escolhas" e mata-mata.
4. **Lançamento.** Imagem de compartilhamento 9:16, métricas, antifraude e teste de carga.
5. **Depois do lançamento.** Edições por gênero, indicações com rotação a cada 3 dias e resumo de perfil.

Os prazos são estimativas para uma equipe pequena (1 pessoa de front, 1 de back e 1 de curadoria) e precisam ser ajustados à equipe real.

## Apêndice

Referência técnica lida no site em 3 dez 2026. Nenhum voto ou alteração foi enviado à API durante a análise: bloqueei no navegador todas as chamadas que não eram de leitura e depois restaurei o armazenamento local.

### Endpoints

| Método e rota | Função | Resposta ou corpo |
|---|---|---|
| `GET /api/session?edition=music` | Cria ou lê a sessão anônima | Campos `resumeYear`, `started`, `picks`, `saved`, `isTemporary` |
| `POST /api/session?edition=music` | Salva o ano atual | `{"year":1974}` |
| `POST / DELETE /api/votes` | Registra ou retira o voto de um ano | Ano + id da opção; erros "Choose a valid year." e "Choose a valid option." |
| `GET /api/rankings?edition=music` | Ranking por ano, cache de 30 s | `{years:[{year,total,top:[{id,title,votes,percentage}],rest:[…]}]}` |
| `GET / POST /api/deathmatch?edition=music` | Ranking global e envio do vencedor | `{total, localPrototype, items:[{id,title,year,wins,percentage}]}` |
| `GET /api/titles` | Títulos de perfil (só jogos) | 404 para música |
| `GET /api/recommendations/state` | Indicações, categorias e próxima rotação | `rotationDays`, `rotationSlots`, `nextRotation`, `submissions[]` |
| `GET /api/recommendations/catalog` | Histórico de trocas | `archive[]` com `added`, `removed`, `nominationVotes` |
| `POST /api/recommendations/…` | Enviar indicação e votar | Formulário com imagem e áudio |
| `GET /community-snapshot.json` | Retrato estático de rankings, mata-matas e títulos | `capturedAt` = 8 nov 2026 |

### Chaves no localStorage

| Chave | Conteúdo |
|---|---|
| `save-one-device-only-progress-v1:music` | Progresso de reserva: `{version, localOnly, collection:{picks:{ano:id}, saved:{ano:[ids]}}}` |
| `save-one-deathmatch-device-only-v1:music` | Mata-mata: `{version, id, edition, order:[{key,id,year}], choices:["ano:id"]}` |
| `save-one-deathmatch-confirmed-v1:<edição>` | Marca que o vencedor já foi enviado |
| `save-one-music-preview-volume-v2` | Volume das prévias, de 0 a 100 |
| `save-one-music-ambient-muted` | Música ambiente desligada (true ou false) |
| `recommendation-catalog-v1` | Cópia local do histórico de rotações |

### Textos de interface (originais)

- **Menu:** "Choose what to save", "All genres", "Rap / Pop / R&B", "Continue", "Skip to year", "Your picks", "Rankings", "Deathmatch results", "Vote next rotation".
- **Ano:** "Fast mode", "Previous year", "Save", "Click to continue", "DID YOU KNOW?", "Loading song covers", "Press Space to resume", "Song volume", "Mute music".
- **Mata-mata:** "Start deathmatch", "Resume deathmatch", "Choose the one you want to keep", "Keep this song", "Round ", "WINNER", "Saving your winner…", "Global deathmatch rankings", "Clear All".
- **Resultados:** "Your Results", "Save My Results", "Save results as text", "Your results image has been downloaded."
- **Comunidade:** "Community picks", "UPLOAD YOUR PICK", "Create 20-second preview", "Vote for this pick", "One vote per pick per day.", "Top 2 must outvote the bottom 2 · Every 3 days".

## Fontes

- Análise direta de saveonegame.com/music no navegador: telas, rede, código e armazenamento, em 3 dez 2026.
- saveonesong.org – Who made Save One Song? e Save One Song vs Save One Game
- Gridinsoft – verificação do domínio
- ResetEra – Save One Game (1980 – 2025)
- Bloxodes – Save One Song no Roblox
- Spotify – mudanças na Web API (27 nov 2024)
- Deezer – diretrizes da API
- Apple – iTunes Search API
- Rolling Stone Brasil – As 100 maiores músicas brasileiras

(Os links das fontes não vieram no texto colado.)
