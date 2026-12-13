# Termômetro — telas

A tela usa a `CascaDiaria` (carga, erro, sem desafio, ensaio, verificação, envio, comunidade, sequência, compartilhar e contagem). O jogo desenha o campo, o último palpite, a lista e a revelação. CSS em `src/jogos/termometro/termometro.css`, prefixo `tm-`. As peças puras são `busca.js` (índice do vocabulário e `buscar`), `temperatura.js` e `compartilhar.js`.

## Estados

O vocabulário carrega em paralelo com o desafio.

| Estado | O que aparece |
|---|---|
| Carregando o vocabulário | "Carregando as palavras…" (`role="status"`) |
| Falha ao carregar | "Não deu para carregar a lista de palavras." e o botão "Tentar de novo" |
| Versão do vocabulário desconhecida | "Atualize a página para jogar o desafio de hoje." |
| Jogando | Campo, último palpite em destaque, lista e contadores |
| Fim | Resultado, a palavra do dia, as mais próximas e os seus melhores palpites. Depois, a comunidade, a sequência e o compartilhar da casca |

## Jogando

- **Campo** com rótulo visível "Seu palpite", `autocomplete="off"`, `autocapitalize="none"`, `spellcheck="false"`, `enterkeyhint="send"` e fonte de 16 px ou mais. Botão "Chutar". Os erros ficam abaixo do campo, ligados por `aria-describedby`.
- **Último palpite** em destaque: a palavra, "posição 123", o rótulo de temperatura e a barra.
- **Lista** (`<ol>`) dos palpites em ordem de posição, o melhor primeiro. Mostra os 50 melhores e o botão "Mostrar todos (N)". O nome acessível de cada linha é "<palavra>, posição 123, quente". A dica leva a marca "(dica)".
- **Contadores:** "Palpites: N" e "Dicas: d de 3". Nos últimos 20 palpites, aparece "Restam N palpites".
- **Botões** "Dica" e "Desistir", com 44 px ou mais. "Dica" fica desativado depois da terceira.
- **Desistir:** pede confirmação, "Desistir e ver a palavra? O dia conta como não acertado.", com "Desistir" e "Continuar".

O foco volta ao campo depois de cada palpite, só depois da primeira jogada (nunca na carga da página).

## Mensagens

| Caso | Texto |
|---|---|
| Campo vazio | "Digite uma palavra." |
| Fora do vocabulário | "Não conheço essa palavra. Tente o singular, o masculino ou o verbo no infinitivo." |
| `repetido` | "Você já tentou essa palavra: posição N." |
| Palpite reduzido (plural ou feminino) | "Contou como <lema>." |
| `sem_dica` | "Não há mais dica para hoje." |
| Palpite aceito | "<palavra>: posição 123, quente." |
| Dica | "Dica: <palavra>, posição 123, quente." |
| Acertou | "Você achou a palavra!" |
| Desistiu | "Você desistiu. A palavra aparece abaixo." |
| Limite | "Chegou ao limite de 1.000 palpites. A palavra aparece abaixo." |

O status usa `aria-live="polite"`.

## Temperatura (TM-12)

Cada palpite mostra a temperatura pela posição. A cor nunca é o único sinal: o rótulo, a posição e a largura da barra aparecem juntos. A barra usa escala logarítmica, com largura mínima de 3% e fica cheia na posição 1.

| Posição | Rótulo | Emoji no compartilhar |
|---|---|---|
| 1 | Acertou | — |
| 2 a 10 | Fervendo | 🟥 |
| 11 a 100 | Muito quente | 🟧 |
| 101 a 500 | Quente | 🟨 |
| 501 a 2.000 | Morno | 🟩 |
| 2.001 a 5.000 | Frio | 🟦 |
| Acima de 5.000 | Gelado | ⬜ |

## Busca do palpite (TM-06)

A busca roda no aparelho, fora das regras: digitado vira id pelo vocabulário, e a posição vem do ranking de hoje. Mudar a busca não muda `REGRAS.versao`, porque o servidor só vê o id. A ordem é esta, e vale o primeiro candidato que existe:

1. A forma exata, com acento.
2. A chave sem acento. Se duas palavras têm a mesma chave, vale a primeira do vocabulário (a mais frequente).
3. A redução de plural, sobre a chave sem acento, nesta ordem:
   - `-oes`, `-aes` e `-aos` viram `-ao`;
   - `-ais` vira `-al`;
   - `-eis` vira `-el` e depois `-il`;
   - `-ois` vira `-ol`;
   - `-uis` vira `-ul`;
   - `-is` vira `-il`;
   - `-ns` vira `-m`;
   - `-res`, `-zes` e `-ses` perdem o `-es`;
   - `-s` sai.
4. A redução de feminino, depois do plural: `-a` vira `-o`; `-ora` vira `-or`; `-esa` vira `-es`; e o `-a` final de quem era `ã` vira `-ao`.
5. Senão: "Não conheço essa palavra. Tente o singular, o masculino ou o verbo no infinitivo."

O palpite aceita só letras, com até 40 letras. Quando a palavra do jogo é diferente da digitada (acento, plural ou feminino), a tela avisa "Contou como <lema>."

## Fim

- "Você achou em N palpites!" (mais ", com d dicas", quando houver), ou "Não foi dessa vez." com "Você desistiu do dia." ou "Os 1.000 palpites acabaram.".
- "A palavra era <palavra>".
- "As 10 palavras mais próximas" e "Ver as 100 mais próximas" (`<details>`, recolhido). Ambas saem do ranking e do vocabulário.
- "Seus 5 melhores palpites".

**Vitória:** acertou. Quem desistiu ou chegou a 1.000 palpites conta como "Não acertou", e isso quebra a sequência, como na Tarja Preta.

## Textos

- **Resumo no hub:** "Descubra a palavra secreta: cada palpite diz o quão perto você está."
- **Como jogar:**
  1. "Descubra a palavra secreta do dia. Ela é um substantivo comum."
  2. "Cada palpite ganha uma posição: quanto mais perto do sentido da palavra secreta, menor o número. A palavra secreta é a posição 1."
  3. "A proximidade vem de como as palavras aparecem juntas em textos, então pode surpreender."
  4. "Use palavras de dicionário: singular, masculino e verbo no infinitivo. Acento não importa."
  5. "Você tem até 3 dicas e pode desistir para ver a palavra."
- **Rótulo das fatias do gráfico:** "até 5 palpites", "6 a 10", "11 a 15", e assim por diante até "501 a 1.000" e "Não acertou".
- **Créditos:** "Créditos e licenças" (recolhido), com o texto da CC BY 4.0 e o da lista do PortiLexicon-UD (MIT), mais os links do modelo, da licença, do artigo e do PortiLexicon-UD. No ensaio, o texto diz que as palavras e as posições são inventadas e não vêm do modelo.

## Compartilhar

Uma linha de resultado e uma linha com a contagem de palpites por temperatura, só das faixas que têm palpite, da mais quente à mais fria. O resultado é "Acertei em N palpites" (mais ", com d dicas") ou "Não acertei: N palpites". A casca acrescenta o título, o número e o link. **Sem palavras.**

## 360 px e acessibilidade

- A palavra longa corta com reticências, e a posição fica alinhada à direita. A barra tem altura fixa. Nada rola na horizontal.
- Campo e botões com 44 px de altura ou mais. Fonte do campo de 16 px ou mais, para o iOS não dar zoom ao focar.
- Status em `aria-live="polite"`. Sem animação com `prefers-reduced-motion`.
- O teclado do celular não pode corrigir nem pôr maiúscula sozinho.
- Conferir no teste manual: Android e iOS, NVDA e TalkBack na lista, 360 px e tema escuro.

## Dados no aparelho

| Chave | O que guarda |
|---|---|
| `hdl-jogos:tm:partida` | A partida de hoje: até 1.001 inteiros, menos de 7 KB |
| `hdl-jogos:tm:historico` | O histórico da sequência |
| `hdl-jogos:tm:como-jogar` | Se a pessoa já viu o "Como jogar" |
