# Tarja Preta — telas

A tela usa a `CascaDiaria` (carga, erro, sem desafio, ensaio, verificação, envio, comunidade, sequência, compartilhar e contagem). O jogo desenha o tabuleiro e a revelação. CSS em `src/jogos/tarja-preta/tarja-preta.css`, prefixo `tp-`.

## Tabuleiro

- Linha de situação (`role="status"`, lida só depois de cada palpite): "Palpites: N de 400", "Título: 1 de 2 palavras" e "Texto: N% revelado" (só conta as palavras que não são comuns). Com dicas abertas, o N é a contagem e a linha mostra de onde ela vem: "Palpites: 47 de 400 (37 + 10 das dicas)". A partir da contagem 380 aparece "Restam N palpites."
- Última jogada: "rio: 12 ocorrências." (ou "nenhuma ocorrência") e, se achou, o botão "Próxima ocorrência", que rola até a seguinte (de novo do começo a cada palpite novo).
- **Bloco de dicas**, entre o último palpite e o título, só nos dias que têm dicas (`section.tp-dicas`, nomeada pelo próprio título). Veja a seção "Dicas".
- "Título:" e as tarjas, e o texto em parágrafos com 16 px (17 px a partir de 600 px).
- **Tarja:** bloco escuro com largura de cerca de 0,62 em por letra (a cor é a tinta do tema, então vale nos dois temas), com texto oculto "tapada, 7 letras" para o leitor de tela. Tocar mostra um balão "7 letras" por 2 segundos, alinhado para dentro da tela.
- **Palavras comuns** já vêm abertas. As reveladas por palpite têm fundo suave; as do **último** palpite ganham contorno e negrito (não só cor), com um pulso que some com `prefers-reduced-motion`.
- Embaixo do texto: "Trecho de um artigo da Wikipédia em português (CC BY-SA 4.0). Título, autores e link aparecem no fim." No ensaio com a fila de exemplo o aviso é o mesmo durante o jogo, e a revelação mostra "Texto inventado para o ensaio.".
- **Campo de palpite** colado no pé da tela (`position: sticky`, termina junto do tabuleiro e por isso nunca cobre a última linha): rótulo "Seu palpite", botão "Revelar", `autocapitalize="none"`, `autocorrect="off"`, `spellcheck` desligado, `enterkeyhint="send"` e fonte de 16 px. A mensagem de erro fica em `aria-describedby`.

| Caso | Mensagem |
|---|---|
| Campo vazio | "Digite uma palavra." |
| Mais de uma palavra ou símbolo | "Digite uma palavra só, sem espaço." |
| Mais de 24 letras | "Palavra longa demais (até 24 letras)." |
| Letra fora de a–z (depois de tirar acento) | "Use só letras de A a Z e números." |
| `comum` | "Essa palavra já vem aberta." |
| `repetido` | "Você já tentou essa palavra." |

- **Seus palpites (N):** lista que abre e fecha, mais recentes primeiro, "rio · 12", com o filtro "Só os que acharam".
- **Desistir e ver o artigo:** pede confirmação ("Desistir mostra o artigo e encerra a partida de hoje.", com "Desistir" e "Continuar jogando"). Conta como "Não revelou" e quebra a sequência.

| Palpite | Anúncio (tela e leitor de tela) |
|---|---|
| Achou | "rio: 12 ocorrências." |
| Não achou | "rio: nenhuma ocorrência." |
| Revelou o título | "Você revelou o título!" |
| 400º palpite | "Acabaram os palpites. O artigo vai aparecer." |
| Desistência | "Você desistiu. O artigo vai aparecer." |
| Dica aberta | "Dica 3 de 5: <texto da dica>" |

## Dicas

Em dia sem dicas, o bloco não aparece. Em dia com dicas, ele traz:

- O título "Dicas: 2 de 5", em tamanho de texto.
- A lista numerada das dicas abertas, na ordem (só aparece com 1 ou mais). Texto puro, nunca HTML.
- O botão "Pedir dica (+5 palpites)" com o ícone de lâmpada, com pelo menos 44 px de altura. **Não pede confirmação** (TPD-Q1): o custo já está escrito no botão. Cada clique abre a próxima dica.
- No lugar do botão, quando não dá mais: "Você já abriu as 5 dicas." ou "Restam menos de 6 palpites: não cabe outra dica."
- Se abrir a dica falhar (raro, por exemplo duas abas abertas): "Não deu para abrir a dica.", no próprio bloco, com `role="alert"`.

| Caso | Texto |
|---|---|
| Como jogar (5º item) | "Nos dias com dicas, você pode pedir até 5, uma por vez, da mais vaga à mais específica. Cada dica soma 5 palpites à sua contagem." |
| Título do bloco | "Dicas: 2 de 5" |
| Botão | "Pedir dica (+5 palpites)" |
| Dica aberta (anúncio) | "Dica 3 de 5: <texto da dica>" |
| Cinco abertas | "Você já abriu as 5 dicas." |
| Sem saldo | "Restam menos de 6 palpites: não cabe outra dica." |
| Erro | "Não deu para abrir a dica." |

- **Foco:** depois de abrir uma dica, o foco fica no botão. Se o botão sumir (5ª dica ou sem saldo), o foco vai para a última dica.
- **Leitor de tela:** a dica nova é lida pela região `aria-live="polite"` da casca ("Dica 3 de 5: …"). A lista não tem `aria-live` própria, para não ler duas vezes. A linha de situação continua lida depois de cada jogada.
- **Contagem:** a dica soma 5 palpites, mas não entra em "Seus palpites" nem no filtro "Só os que acharam". O teto de 400 vale para a contagem.

## Revelação

- "Você revelou o título em N palpites!" ou "Não foi dessa vez." (com "Você desistiu. Este era o artigo." ou "Os 400 palpites acabaram. Este era o artigo."). Com dicas usadas, o N é a contagem e o título diz quantas: "Você revelou o título em 47 palpites, com 2 dicas!" (com 1, "com 1 dica"). "Os 400 palpites acabaram." vale quando a contagem chega a 400.
- **Dicas usadas** (só se a pessoa abriu alguma), depois do texto e antes de "Ler o artigo na Wikipédia": "Dicas usadas: 2 de 5 (+10 palpites)." e a lista das dicas abertas. As que ela não abriu não aparecem.
- O título, grande, e o texto todo aberto. As palavras que a pessoa não revelou aparecem sublinhadas com pontos e com o texto oculto "(não revelada)".
- "Ler o artigo na Wikipédia" (link da revisão, nova aba, `rel="noopener noreferrer"` e "(abre em nova aba)" para o leitor de tela).
- **Atribuição CC BY-SA** no fim da revelação (a `CascaDiaria` tem um `creditos` estático, que não conhece o artigo do dia): "Trecho adaptado de “<Título da página>”, da Wikipédia em português (revisão de DD/MM/AAAA), escrito pelos autores listados no histórico do artigo. Licença CC BY-SA 4.0. Mudanças: …", com links da revisão, do histórico e da licença.

## Compartilhar

"Revelei o título em N palpites" (ou "Não revelei o título") e "Texto revelado: N%". Não leva palavra nenhuma, nem o texto de uma dica.

Com dicas usadas, o compartilhar diz quantas, contadas pelas jogadas `{ "dica": true }`:

| Resultado | Sem dica | Com dicas |
|---|---|---|
| Revelou | "Revelei o título em 47 palpites" | "Revelei o título em 47 palpites, com 2 dicas" |
| Não revelou | "Não revelei o título" | "Não revelei o título (usei 2 dicas)" |

## 360 px e acessibilidade

- Texto com 16 px e `overflow-wrap: anywhere`; o campo sticky não cobre a última linha; nada rola na horizontal. O balão escolhe o lado (esquerda ou direita) pela posição da tarja, para não sair da tela.
- Tarjas com no mínimo 0,7 em e, no máximo, a largura da linha. Botões e campo com pelo menos 44 px de altura.
- Bloco de dicas na largura toda, texto de 16 px com `overflow-wrap: anywhere` e lista numerada com recuo pequeno. Com as 5 abertas, ocupa cerca de 15 linhas acima do título (a pessoa escolheu abri-las). Sem animação na dica nova.
- Destaque e pulso sem animação com `prefers-reduced-motion`.
- Manual a fazer na staging: teclado do Android e do iOS (sem correção automática), campo com o teclado aberto, NVDA e TalkBack lendo as tarjas e a frase "Dica 3 de 5: …". A fila real só tem dicas a partir da `DICAS_DESDE`; antes disso, ensaie com a fila de exemplo (dois dias com dicas inventadas e um sem).
