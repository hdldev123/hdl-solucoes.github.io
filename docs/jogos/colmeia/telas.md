# Colmeia — telas

A tela usa a `CascaDiaria` (carga, erro, sem desafio, ensaio, verificação, envio, comunidade, sequência, compartilhar e contagem). O jogo desenha a colmeia, a palavra em montagem, o progresso e a revelação. CSS em `src/jogos/colmeia/colmeia.css`, prefixo `cm-`. As peças puras ficam em `letras.js`, `regras.js` e `tela.js` (embaralhar a ordem das 6 letras de fora, montar a palavra digitada e formatar pontos).

## Tabuleiro

| Parte | O que aparece |
|---|---|
| Colmeia | 7 hexágonos. A central tem outra cor **e** borda dupla, e o rótulo acessível "letra central" |
| Hexágono | Um `<button>` com `aria-label` "Letra E" (ou "Letra central A") e pelo menos 64 px a 360 px de largura da tela |
| Palavra em montagem | Acima da colmeia, com `aria-live="off"`. O leitor de tela ouve a letra pelo botão |
| Botões | "Apagar", "Embaralhar" (só muda a ordem das letras na tela) e "Enviar", com 44 px ou mais |
| Progresso | Barra com o nível atual, os pontos ("38 pontos") e a marca do próximo nível ("faltam 12 para Muito bom"), com texto além da cor |
| Palavras achadas | "Palavras achadas: N" e a lista em ordem alfabética, recolhida a 360 px ("Ver as N palavras") |
| Encerrar | Botão "Encerrar o dia", que aparece depois da 1ª palavra |

As letras aparecem sem acento. A pessoa pode digitar com ou sem acento e cedilha: o que conta é a chave.

## Teclado físico

| Tecla | O que faz |
|---|---|
| Letras | Entram na palavra. Letra fora da colmeia é ignorada, com o aviso "Use só as letras da colmeia." |
| Backspace | Apaga a última letra |
| Enter | Envia |
| Espaço | Embaralha as 6 letras de fora |

## Mensagens

O status usa `aria-live="polite"`.

| Código | Texto |
|---|---|
| `curta` | "Use pelo menos 4 letras." |
| `letra_fora` | "Use só as letras da colmeia." |
| `sem_centro` | "Use a letra central (X)." |
| `nao_esta` | "Essa palavra não está na lista de hoje." |
| `repetida` | "Você já achou essa palavra." |
| achou | "Boa! +N pontos." |
| pangrama | "Pangrama! +N pontos." |
| novo nível | "Você chegou ao nível <Nível>." |

O aparelho avalia a tentativa com `avaliarTentativa`, nesta ordem: `curta`, `letra_fora`, `sem_centro`, `nao_esta` e `repetida`. Nada disso é enviado ao servidor. A mensagem diz "não está na lista de hoje", e não "não existe", porque a lista tem corte de frequência.

## Níveis

O nível vem do percentual da pontuação máxima do dia, arredondado para baixo.

| Nível | A partir de |
|---|---|
| Começando | 0% |
| Bom começo | 2% |
| Avançando | 5% |
| Bom | 8% |
| Firme | 15% |
| Muito bom | 25% |
| Ótimo | 40% |
| Incrível | 50% |
| Genial | 70% |
| Rainha | 100% |

Os nomes mudam sem mexer nas regras, só no texto. Os mínimos são das regras.

## Encerrar o dia

O botão abre a confirmação: "Encerrar a partida de hoje? Você não vai poder achar mais palavras hoje, e sua pontuação vai para a comunidade." Os botões são "Encerrar" e "Continuar jogando". O encerramento é definitivo, e exige pelo menos 1 palavra achada. Achar a última palavra da lista encerra sozinho, no nível Rainha.

### Encerramento automático da partida de ontem (CM-Q2)

Quem não encerra não fica sem resultado. Na próxima abertura, e de novo na virada do dia, `src/jogos/colmeia/fechar-ontem.js`:

1. Lê `hdl-jogos:cm:dia`, que guarda o dia, o número e o conteúdo do último dia aberto (menos de 1 KB).
2. Lê a partida de ontem.
3. Se ela não terminou e tem pelo menos 1 palavra, acrescenta `{ "encerrar": true }`, refaz a partida e grava com envio pendente.
4. Registra o dia na sequência e no histórico.

A casca move essa partida para os pendentes e a envia na abertura, se o aparelho já passou pelo Turnstile alguma vez. Partida de ontem sem nenhuma palavra não conta. O módulo usa só funções que a base exporta.

## Fim

Depois do fim, a casca mostra a comunidade, a sequência e o compartilhar. O jogo mostra:

- "Nível <Nível>" e "N de M pontos (P%)".
- "Você achou N de M palavras" e "Pangramas: n de m".
- A lista do dia, com "✓ achou" nas achadas e "não achou" no resto. O pangrama leva ★ e a palavra "pangrama" no texto.

**Vitória (CM-Q3):** vale toda partida encerrada, e ela sempre tem pelo menos 1 palavra. A sequência passa a contar "dias jogados", e todo mundo vê o próprio percentil.

## Textos

- **Resumo no hub:** "Forme palavras com as 7 letras da colmeia, sempre com a do centro."
- **Como jogar:**
  1. "Forme palavras de 4 letras ou mais com as letras da colmeia. A letra do centro entra em todas, e as letras podem se repetir."
  2. "Valem palavras de dicionário: substantivo e adjetivo no masculino singular e verbo no infinitivo. Nomes próprios não valem."
  3. "Acento e cedilha não contam: digite sem eles, se quiser."
  4. "Palavra de 4 letras vale 1 ponto; maior, 1 por letra. O pangrama usa as 7 letras e vale 7 a mais."
  5. "Quando quiser, encerre o dia para ver como foi a comunidade."
- **Rótulo das fatias do gráfico:** os nomes dos níveis.
- **Créditos:** "Palavras do PortiLexicon-UD (NILC/C4AI-USP; Copyright (c) 2023 Lucelene Lopes; licença MIT). Palavras comuns escolhidas pela frequência do NILC-Embeddings (Hartmann et al., 2017; licença CC BY 4.0). A frequência foi usada só para escolher as palavras mais comuns. Letras e lista geradas por algoritmo para o dia." Com links para o PortiLexicon-UD, para a licença MIT, para o NILC-Embeddings e para a licença CC BY 4.0. O texto MIT completo fica no cabeçalho de `dicionario.gerado.js` e no README.

## Compartilhar

Duas linhas e uma barra, mais o título, o número e o link da casca: nível e percentual, número de palavras e de pangramas, e uma barra de 10 casas, uma por nível alcançado. **Sem letras e sem palavras**, porque as letras do dia já entregariam o desafio a quem não jogou.

## Dados no aparelho

| Chave | O que guarda |
|---|---|
| `hdl-jogos:cm:partida` | A partida de hoje (índices achados) |
| `hdl-jogos:cm:dia` | O conteúdo do último dia aberto, para encerrar a partida de ontem |
| `hdl-jogos:cm:historico` | O histórico da sequência |
| `hdl-jogos:cm:como-jogar` | Se a pessoa já viu o "Como jogar" |

## 360 px e acessibilidade

- A colmeia tem uns 220 px de largura. Os botões ficam em uma linha, a lista fica recolhida e nada rola na horizontal.
- O nível e o progresso têm texto, nunca só cor. A letra central se distingue por cor, borda dupla e rótulo.
- Embaralhar não anima com `prefers-reduced-motion`.
- Não há campo de texto, então o teclado do celular não abre e não há autocorreção: no celular se joga tocando nos hexágonos (conferir no teste manual, no Android e no iOS, que os toques seguidos não dão zoom nem selecionam texto).
- Conferir também o tema escuro e o leitor de tela (NVDA).
