# Telas — Primeiro Acorde

Especificação das telas como foram construídas em 2026-12-04 (tarefa D2 do [PLANO](PLANO.md)). Visual: o mesmo do Disco de Ouro (marca HDL, tokens de `src/estilos/tokens.css`, temas claro e escuro, fontes Sora e Inter), com CSS próprio de prefixo `pa-` em `src/jogos/primeiro-acorde/primeiro-acorde.css`. Textos em `src/jogos/primeiro-acorde/textos.js`. Nada de textos, fontes, paleta ou layout de jogos de terceiros (D13).

O servidor decide tudo (PA-D3, PA-D4). O aparelho mostra o estado devolvido pela API e guarda só a sequência, o volume e a ordem sorteada das opções.

## Regras comuns

- **Foco.** O foco só se move depois da primeira jogada da página. Antes disso, quem abre o jogo não tem o foco levado a lugar nenhum. Depois dela, o foco vai ao botão "Ouvir" quando a etapa muda (tela de jogo) e ao título do resultado quando a partida termina (tela do fim).
- **Anúncios.** O status da jogada ("Não é essa. Agora o trecho tem 2 segundos.", "Pulou…", "Acertou!", "Você desistiu.") fica em `aria-live="polite"`. O título do resultado, na tela do fim, também. A contagem regressiva do próximo desafio **não** é anunciada a cada segundo: o leitor de tela recebe um texto fixo ("Próximo desafio à meia-noite, horário de Brasília").
- **Cor nunca é o único sinal.** As etapas e os quadradinhos têm ícone (✓, ✗, pular, ponto) e texto oculto para leitor de tela ("2 s: errou").
- **Nomes próprios.** Título e artista têm `translate="no"`.
- **Botões.** Mínimo de 44 px de altura. "Ouvir" é o botão grande da tela. Enquanto a jogada é enviada, as opções e "Pular" ficam com `aria-busy` e `aria-disabled` e ignoram novos cliques (duplo clique não pula duas etapas).
- **Opções descartadas.** Ficam desabilitadas e levam o texto oculto "(descartada)".
- **Ordem das opções.** O servidor entrega as 4 opções com `id` de 1 a 4; o aparelho as embaralha com uma semente local (PA-D6). O envio usa o `id` do servidor.
- **Rodapé do jogo.** "Prévias e capas:" + logo do Deezer (link para deezer.com) e o aviso "Privacidade no jogo" em `<details>`, com o link para a seção Contato do site.
- **Movimento reduzido.** Com `prefers-reduced-motion`, a barra do trecho não anima a transição.
- **Mobile.** Testado com Playwright em 360, 390 e 1280 px de largura, sem rolagem horizontal. Em telas de toque (`pointer: coarse`), o controle de volume da página some, porque vale o volume do aparelho (e o iOS ignora o da página). A partir de 640 px, a revelação põe a capa ao lado do texto. O conteúdo tem largura máxima de 680 px.
- **Áudio.** Um único `<audio>` (PA-D11). O toque da pessoa libera o áudio antes de esperar o servidor ou a verificação, por causa do iPhone. O teste no iPhone real continua pendente (E2).

## Telas

| Tela | Onde | Mostra | Ações | Estados |
|---|---|---|---|---|
| Hub | `/jogos/` | Cartão "Primeiro Acorde" (ícone de ondas de áudio) com o resumo "A música do dia em 1 segundo. Errou? O trecho aumenta." | Jogar | Disponível |
| Carregando | `/jogos/primeiro-acorde/` | Indicador de carregamento, com o aviso "O desafio mudou. Carregando o de hoje…" depois da virada do dia | — | Carregando; erro "Não deu para carregar o desafio de hoje." com "Tentar de novo"; limite "Muitas tentativas seguidas. Espere um pouco e tente de novo." |
| Jogo | mesma rota | "Desafio do dia", título "Primeiro Acorde #N", data por extenso, trilha das etapas (1 s, 2 s, 4 s, 8 s), barra do trecho, "Ouvir N s", volume, "Qual é a música?", 4 opções (título e artista), "Pular (+N s)", "Como jogar" | Ouvir/Parar, escolher uma opção, Pular (na etapa de 8 s vira "Desistir e ver a resposta"), ajustar o volume | Carregando o trecho; som bloqueado; opção descartada; enviando; erro de rede, limite, serviço indisponível; partida atualizada em outra aba |
| Verificação | diálogo sobre o jogo | "Só uma confirmação": "Antes da primeira jogada, confirme que você não é um robô." (Turnstile, o mesmo componente do Disco de Ouro) | Fechar, Tentar de novo | Abre direto no primeiro toque em opção ou "Pular" quando a sessão ainda não está verificada. Cancelar descarta a jogada pendente. Falha: "Não deu para confirmar. Tente de novo." |
| Fim | mesma rota | Título "Você acertou em N s!" ou "Não foi dessa vez.", quadradinhos da partida, revelação (capa, "A música era", título, artista, "Lançada em AAAA"), gráfico da comunidade, sequência, compartilhar, contagem até o próximo desafio | Ouvir de novo/Parar, Ouvir no Deezer (link externo), Compartilhar resultado, Copiar, Ver outros jogos | Sem capa: bloco neutro no lugar; gráfico sem dados: "O gráfico da comunidade aparece quando houver mais jogadas."; compartilhado, copiado ou falhou |
| Sem desafio | mesma rota | Título "Primeiro Acorde" e o motivo; sequência, se a pessoa já jogou | Ver outros jogos; Tentar de novo (só no motivo "indisponível") | Antes do início: "O Primeiro Acorde começa em DD/MM." (ou "Em breve." sem data); fila encerrada: "Sem desafio hoje. Volte amanhã."; indisponível: "O desafio de hoje não está disponível. Tente mais tarde." |
| Falha do áudio | no lugar do jogo | "O trecho de hoje não carregou." (sem prévia) ou "O trecho não carregou. Tente de novo." | Tentar de novo | Ver "Áudio" abaixo |

## Jogo

- **Trilha das etapas.** Lista de 4 itens (1 s, 2 s, 4 s, 8 s). Cada um é "etapa atual" (`aria-current="step"`), "errou", "pulou", "acertou" ou "ainda não liberada".
- **Barra do trecho.** Mostra a parte liberada em escala de 8 s, com marcas em 1, 2 e 4 s, e o progresso de quem está tocando. É decorativa (`aria-hidden`).
- **Ouvir.** O botão diz "Ouvir N s". Ao tocar, vira "Parar". Entre o toque e o primeiro som, diz "Carregando o trecho…" (só depois do toque; antes, o texto normal). Um novo toque durante o carregamento cancela.
- **Pular.** Mostra o salto ("Pular (+1 s)", "Pular (+2 s)", "Pular (+4 s)"). Na etapa de 8 s, o texto vira "Desistir e ver a resposta".
- **Como jogar.** `<details>` com 5 itens. Fica aberto só na primeira visita da pessoa (marca guardada no aparelho).
- **Primeira jogada.** Se o `GET desafio` indica que a sessão não está verificada, o primeiro toque em uma opção ou em "Pular" abre o Turnstile sem enviar a jogada. Com o token, a jogada pendente é enviada. Se o cookie vencer com a página aberta e o servidor pedir verificação, o fluxo é o mesmo.
- **Erros da jogada.** Aparecem num bloco com `role="alert"`: sem conexão (com "Tentar de novo"), limite de tentativas (sem botão), serviço indisponível (com botão), erro genérico (com botão). "Tentar de novo" reenvia a última jogada.
- **Meia-noite.** Na virada do dia (Brasília), a página recarrega o desafio sozinha, com um atraso aleatório de 0 a 30 s, para os aparelhos não baterem juntos no servidor. Se uma jogada voltar com `dia_encerrado`, a página recarrega com o aviso "O desafio mudou. Carregando o de hoje…".
- **Duas abas.** Se a partida mudou em outra aba (409), a tela adota o estado do servidor e anuncia "Atualizamos a partida (ela mudou em outra aba)."

## Áudio

- A prévia vem do servidor e vale cerca de 15 minutos. Se a URL está para vencer (menos de 1 minuto) no primeiro toque, a tela pede uma URL nova, mostra "Atualizando o trecho…" e toca sozinha depois do carregamento.
- Um erro de mídia pede uma URL nova uma vez. No segundo erro, aparece "O trecho não carregou. Tente de novo."
- "Tentar de novo" do áudio recarrega a prévia (URL nova ou a atual).
- O trecho começa no `inicio` da música e a tela confere que a mídia não toca antes dele (guarda do início do trecho).
- Prévia com validade fora de `agora + 5 min … agora + 24 h` é tratada como falha pelo servidor, e a tela mostra "O trecho de hoje não carregou."
- Som bloqueado pelo navegador: "O navegador bloqueou o som. Toque para ouvir." (`role="status"`).

## Fim

- **Resultado.** "Você acertou em 1 s!" (ou 2, 4, 8) ou "Não foi dessa vez." O título recebe o foco se já houve jogada nesta página.
- **Revelação.** Capa (500 px; se falhar ou não for do Deezer, bloco neutro), "A música era", título, artista e "Lançada em AAAA". Só aceita capa de `dzcdn.net` e link de `deezer.com`.
- **Ouvir de novo.** Toca a prévia inteira a partir do `inicio` (o trecho restante dos 30 s), com "Parar" enquanto toca.
- **Gráfico da comunidade.** Lista com 5 linhas (1 s, 2 s, 4 s, 8 s, "Não acertou"): percentual, número de pessoas e barra. A linha da pessoa leva "(você)". O texto traz os números; a barra só ajuda. Sob o gráfico: "N pessoas jogaram hoje".
- **Sequência.** "Sua sequência": atual, melhor e dias jogados. Aparece só depois do primeiro dia jogado. Guardada no aparelho; vale o primeiro resultado de cada dia (PA-D16).
- **Compartilhar.** "Compartilhar resultado" usa o compartilhamento do aparelho e, sem ele, copia o texto. "Copiar" só copia. O texto traz o número do desafio e os quadradinhos, sem título, artista, link nem marca da HDL (PA-D13, PA-D14). Mensagens: "Resultado compartilhado.", "Resultado copiado.", "Não deu para compartilhar. Tente copiar."
- **Próximo desafio.** "Próximo desafio em HH:MM:SS", pelo relógio do servidor.
- **Saída.** Link "Ver outros jogos" para `/jogos/`.

## Hub e rotas

- `/jogos/` mostra o cartão do Primeiro Acorde (`src/jogos/registro.js`, status disponível, ícone de ondas de áudio em `Hub.tsx`).
- `/jogos/primeiro-acorde/` abre direto, com barra no fim: o build gera `dist/jogos/primeiro-acorde/index.html` (`scripts/jogos/paginas.mjs`).
- O rodapé de créditos e privacidade do Primeiro Acorde é o `CreditosPrimeiroAcorde`, escolhido em `src/jogos/Jogos.tsx`.

## Aviso de privacidade do jogo

Texto de `textos.js`, em `<details>` no rodapé. Resumo do que ele diz:

- Não pede nome, e-mail nem login.
- O cookie `hdl_jogos` guarda um código aleatório da sessão, é o mesmo dos outros jogos e vale 180 dias desde a última jogada (renovado a cada jogada).
- No servidor, o andamento da partida do dia (etapa, opções descartadas, resultado e horário da primeira jogada) fica ligado a esse código por até 2 dias depois da última jogada. O gráfico da comunidade só soma pessoas por resultado, sem o código.
- Para conter abusos, guarda só um hash do IP, por no máximo um dia. O Cloudflare Turnstile confere a primeira jogada e recebe o IP e dados técnicos do navegador.
- O servidor pede ao Deezer o endereço da prévia, sem enviar dado de quem joga; depois o navegador carrega áudio e capa direto do Deezer, que recebe o IP.
- No aparelho ficam os resultados (para a sequência), o volume e a ordem sorteada das opções.
- Quem trata os dados é a HDL Soluções; o contato é a seção Contato do site.

## Pendências

- Roteiro manual E2 no iPhone real (Safari, com a chave de silêncio ligada).
- Trocar o logo provisório do Deezer pelo arquivo oficial da marca (a mesma pendência do [Disco de Ouro](../telas.md)).
