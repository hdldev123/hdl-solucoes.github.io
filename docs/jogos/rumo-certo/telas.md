# Rumo Certo — telas e textos

Tela sobre a `CascaDiaria` (`src/jogos/rumo-certo/Jogo.tsx`), com o CSS `rc-`. Os textos estão em `src/jogos/rumo-certo/textos.js`. A tabela de municípios vem de um pedaço JS próprio, carregado por `import()`.

## Estados do tabuleiro

- Carregando: "Carregando a lista de municípios…".
- Falha: "Não deu para carregar a lista de municípios." e o botão "Tentar de novo".
- Resposta fora da tabela: "Atualize a página para jogar o desafio de hoje.".
- Jogando: campo, palpites e "Palpites: N de 6".

## Campo

Combobox da ARIA 1.2: rótulo "Seu palpite", exemplo "Nome do município", `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded`, `aria-controls` e `aria-activedescendant`; lista `role="listbox"` com opções de pelo menos 44 px ("Nome (UF)"), até 8. Setas movem, Enter escolhe, Esc fecha. Fonte de 18 px (o iOS não dá zoom). Só vale um item escolhido da lista. Erros: "Escolha um município da lista.", "Você já tentou esse município." e "Nenhum município com esse nome.". Um aviso para o leitor de tela diz quantas sugestões há.

## Cartão do palpite

Linha 1: nome e UF, distância ("1.234 km"), seta girada e a direção por extenso. O acerto mostra "Na mosca!". Linha 2: marcas com ícone e texto: Estado, Região, População (maior ou menor, com `aria-label` "a cidade do dia tem mais habitantes") e Litoral (sim ou não). O leitor de tela ouve também "igual" ou "diferente".

## Fim

"Acertou em N palpites!" ou "Não foi dessa vez.", a cidade do dia com região, população (Censo 2022 ou estimativa) e litoral, e a lista dos palpites. Créditos: IBGE (Localidades do Brasil 2022, Censo 2022 e Municípios Defrontantes com o Mar 2024). Compartilhar: "N/6" ou "X/6" e uma linha por palpite, sem nome de município.

## 360 px

Sem rolagem horizontal: o campo e o botão quebram em duas linhas, a lista de sugestões ocupa a largura do campo e as marcas quebram em várias linhas.
