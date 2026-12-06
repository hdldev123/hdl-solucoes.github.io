# Tarja Preta — telas

A tela usa a `CascaDiaria` (carga, erro, sem desafio, ensaio, verificação, envio, comunidade, sequência, compartilhar e contagem). O jogo desenha o tabuleiro e a revelação. CSS em `src/jogos/tarja-preta/tarja-preta.css`, prefixo `tp-`.

## Tabuleiro

- Linha de situação (`role="status"`, lida só depois de cada palpite): "Palpites: N de 400", "Título: 1 de 2 palavras" e "Texto: N% revelado" (só conta as palavras que não são comuns). A partir de 380 palpites aparece "Restam N palpites."
- Última jogada: "rio: 12 ocorrências." (ou "nenhuma ocorrência") e, se achou, o botão "Próxima ocorrência", que rola até a seguinte (de novo do começo a cada palpite novo).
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

## Revelação

- "Você revelou o título em N palpites!" ou "Não foi dessa vez." (com "Você desistiu. Este era o artigo." ou "Os 400 palpites acabaram. Este era o artigo.").
- O título, grande, e o texto todo aberto. As palavras que a pessoa não revelou aparecem sublinhadas com pontos e com o texto oculto "(não revelada)".
- "Ler o artigo na Wikipédia" (link da revisão, nova aba, `rel="noopener noreferrer"` e "(abre em nova aba)" para o leitor de tela).
- **Atribuição CC BY-SA** no fim da revelação (a `CascaDiaria` tem um `creditos` estático, que não conhece o artigo do dia): "Trecho adaptado de “<Título da página>”, da Wikipédia em português (revisão de DD/MM/AAAA), escrito pelos autores listados no histórico do artigo. Licença CC BY-SA 4.0. Mudanças: …", com links da revisão, do histórico e da licença.

## Compartilhar

"Revelei o título em N palpites" (ou "Não revelei o título") e "Texto revelado: N%". Não leva palavra nenhuma.

## 360 px e acessibilidade

- Texto com 16 px e `overflow-wrap: anywhere`; o campo sticky não cobre a última linha; nada rola na horizontal. O balão escolhe o lado (esquerda ou direita) pela posição da tarja, para não sair da tela.
- Tarjas com no mínimo 0,7 em e, no máximo, a largura da linha. Botões e campo com pelo menos 44 px de altura.
- Destaque e pulso sem animação com `prefers-reduced-motion`.
- Manual a fazer na staging: teclado do Android e do iOS (sem correção automática), campo com o teclado aberto, NVDA e TalkBack lendo as tarjas.
