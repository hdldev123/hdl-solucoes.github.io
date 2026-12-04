# Telas — Disco de Ouro

Especificação das telas como foram construídas em 2026-12-03 (tarefa T1.4 do [PLANO](PLANO.md)). Visual: marca HDL (tokens de `src/estilos/tokens.css`, temas claro e escuro, fontes Sora e Inter), decisão do dev. Nada de textos, fontes, paleta ou layout do jogo original (D13). Textos em `src/jogos/disco-de-ouro/textos.js`.

## Regras comuns

- **Foco.** Cada tela começa com um `h1` que recebe o foco quando a tela muda, para o leitor de tela anunciar a troca.
- **Nomes próprios.** Título e artista têm `translate="no"` e `lang="pt-BR"`.
- **Botões.** Têm no mínimo 44 px de altura. Os de tocar têm `aria-pressed` e nome com a música; enquanto a prévia carrega, mostram um anel girando (`aria-busy`), e um clique cancela (D29).
- **Status.** Mensagens que mudam (revelação, resultado, cópia) ficam em `aria-live="polite"`.
- **Diálogos.** Têm `role="dialog"` e `aria-modal`, fecham com Esc e levam o foco ao título.
- **Rodapé do jogo.** Traz "Prévias e capas:" + logo do Deezer (link para deezer.com) e o aviso de privacidade em `<details>`.
- **Sem capa.** A carta mostra um disco com cores derivadas do id (arte própria).
- **Movimento reduzido.** Com `prefers-reduced-motion`, o equalizador e o carregamento ficam parados.
- **Cartão de música.** Capa, título (até 2 linhas), artista (1 linha) e uma linha com o gênero e o link "Deezer ↗"; embaixo, o botão "Escolher" ou a barra de %.
- **Barra fixa.** Na tela do ano, "Ano anterior", "Próxima música" (durante a revelação) e "Próximo ano" (depois do voto) ficam presos no pé da tela, para não se perderem no celular.
- **Revelação.** No celular, a tela rola até a carta que está tocando.
- **Confronto.** As duas músicas ficam lado a lado também no celular, para comparar sem rolar.
- **Rankings.** Os anos ainda sem votos aparecem numa linha só, no fim da lista.
- **Imagem 9:16.** A grade se ajusta ao número de escolhas (2 colunas para poucas, até 7 para os 57 anos) e fica centralizada; o texto usa o total de anos do catálogo.

## Telas

| Tela | Onde | Mostra | Ações | Estados |
|---|---|---|---|---|
| Hub | `/jogos/` | Cartões do registro de minigames | Jogar | Jogo "em breve" |
| Menu do jogo | `/jogos/disco-de-ouro/` | Nome, regra, barra "X de N anos escolhidos", "Como escolhemos as músicas" | Começar/Continuar em <ano>, Escolher o ano, Suas escolhas, Rankings, Mata-mata (com 2 anos ou mais), Voltar ao primeiro ano | Catálogo em revisão; modo só neste aparelho; erro ao carregar, com "Tentar de novo" |
| Ano | estado interno | Barra (Menu, Escolher o ano, Modo rápido, volume), ano, instrução, status, 10 cartas | Escolher (liberado depois da revelação), Ouvir/Pausar (depois da revelação ou no modo rápido), Ouvir no Deezer, Próxima música (durante a revelação), Ano anterior | Revelação carta a carta (5 s cada); "O navegador bloqueou o som. Toque para ouvir."; prévia indisponível; salvando; erro (limite, verificação) |
| Verificação | diálogo | Turnstile | Fechar, Tentar de novo | Script não carregou: o voto fica no aparelho |
| Resultado do ano | estado interno | As mesmas cartas com barra de %, a escolhida em destaque | Próximo ano (ou Ver suas escolhas no último) | Sem servidor: "Escolha salva neste aparelho…" |
| Escolher o ano | diálogo | Grade de 8 colunas, 1970–2026 (4 colunas no celular) com ✓ nos anos escolhidos | Abrir o ano, Fechar | — |
| Suas escolhas | estado interno | Lista por ano: capa, título, artista, selo "ainda não contada" nos anos pendentes (D25), Mudar; anos sem escolha com "Escolher" | Compartilhar imagem, Copiar como texto, Ir para o mata-mata | Nenhuma escolha; menos de 2 escolhas |
| Rankings | estado interno | Mais escolhida de cada década; por ano, top 7 com barra e "Mostrar mais 3"; selo "seu voto" | Voltar | Carregando; indisponível, com "Tentar de novo"; sem votos |
| Mata-mata | `/jogos/disco-de-ouro/mata-mata/` | Regra; "Qual fica?", "Rodada N de M · X restantes", 2 cartas com capa grande | Começar, Esta fica, Ouvir, Voltar um confronto, Recomeçar (pede confirmação) | Menos de 2 escolhas; mudou em outra aba; escolhas mudaram desde o início |
| Vencedora | mesma rota | "Sua campeã", capa grande, título, artista, ano, ranking de campeãs | Compartilhar imagem, Ouvir no Deezer, Novo mata-mata, Tentar de novo (se o envio falhar) | Registrando; registrada; já era a sua campeã; ainda não entrou (voto pendente no aparelho); falhou |
| Compartilhar | diálogo | Prévia da imagem 1080×1920 | Compartilhar (Web Share com arquivo, quando o aparelho aceita), Baixar imagem | Gerando; falhou |

## Imagem 9:16

- **Fundo e título.** Marinho em gradiente com detalhe âmbar. Título em Sora 800.
- **Escolhas.** Grade de 7 colunas com as capas e o ano abaixo de cada uma.
- **Campeã.** Capa de 936 px, título em até 2 linhas, artista e ano.
- **Rodapé.** Só "Prévias e capas: Deezer". Sem endereço nem marca da HDL (D23, decisão do dev).

## Pendências

- Trocar o logo provisório do Deezer (`LogoDeezer` em `src/jogos/disco-de-ouro/ui.tsx`) pelo arquivo oficial da marca.
