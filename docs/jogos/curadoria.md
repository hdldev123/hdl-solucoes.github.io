# Critério de curadoria — Disco de Ouro

Aprovado pelo dev em 2026-12-03 (tarefa T1.5 do [PLANO](PLANO.md)). Revisto no mesmo dia: as músicas passam a ser **as mais tocadas de cada ano** (D27), o jogo vai até 2026 (D26), letra explícita só entra em versão limpa (D28) e, de 1980 em diante, a escolha é **por grupo de gênero** (D30).

Cada ano de 1970 a 2026 tem **10 músicas brasileiras**. De 1980 em diante, cada ano tem a de mais sucesso de cada grupo de gênero, e as vagas restantes vão para as segundas mais tocadas. De 1970 a 1979, uma mistura das mais tocadas com as mais marcantes do ano. Uma pessoa revisa cada linha antes de ela entrar no jogo.

## Regras

| # | Regra | Exemplo de aplicação |
|---|---|---|
| 1 | **Ano = lançamento da gravação original** (primeiro lançamento comercial: compacto, single ou álbum) | Lançada em 1975 e mais tocada em 1976: entra em 1975 |
| 2 | **Só a gravação original.** Regravação e versão em português de música estrangeira não entram | "Coração Partido (Corazón Partío)" fica fora; "Como Vai Você" entra com Antônio Marcos (1972), não com a regravação de 2005 |
| 3 | **Artista brasileiro**, em qualquer idioma; instrumental vale | Artista estrangeiro, mesmo no topo da lista brasileira, não entra |
| 4 | **No máximo 1 música por artista por ano** e 4 por artista por década | Vale o artista principal do crédito; participação especial não conta |
| 5 | **De 1980 em diante: pelo menos 1 música de cada grupo de gênero** (tabela "Grupos"), a de mais sucesso no ano. As 4 vagas que sobram vão para as segundas mais tocadas, na ordem do ranking (no máximo 2 por grupo); se ainda faltar, para as próximas mais tocadas de qualquer grupo. Se o grupo não aparece no ranking do ano, vale a mais popular dele no Deezer entre as lançadas no ano ou, quando o Deezer só tem a faixa num álbum relançado, um sucesso conhecido da época (a nota da linha diz qual) | Rap/trap quase não aparece no rádio antes de 2000: em 1990 entra "Pânico na Zona Sul", dos Racionais |
| 6 | **De 1970 a 1979: as mais tocadas e as mais marcantes**, escolhidas no ranking do ano (até a 100ª posição), com pelo menos 3 gêneros por ano | "Construção" (63ª em 1971) entra pelo peso que tem; "Detalhes" (1ª) entra por ter sido a mais tocada |
| 7 | **Letra explícita: só a versão limpa** do Deezer; sem versão limpa, vai a próxima da lista | A prévia toca no site da HDL (D28) |
| 8 | **Precisa de prévia no Deezer**, na gravação original | Sem prévia, vai a próxima da lista |
| 9 | **Fonte por linha:** o ranking em que a música aparece; o ano de lançamento vem do álbum original (Deezer ou Wikipédia) e o revisor confirma | Sem fonte, a linha não passa no pipeline |

Gravação ao vivo vale quando ela é a original. Isso é comum no sertanejo e no pagode de 2010 em diante, em que o sucesso sai direto do DVD.

## Rankings

| Anos | Ranking | Onde |
|---|---|---|
| 1970–2015 | Top 100 anual de execução nas rádios das capitais | [maistocadas.mus.br](https://maistocadas.mus.br/anos-70/) (uma página por ano) |
| 2016–2017 | Rádio, como acima | Não há lista anual de streaming completa |
| 2018–2022 | Retrospectiva anual do Spotify Brasil (top 5 ou top 10), completada pelo ranking de rádio do ano | Matérias da Tecnoblog, Canaltech e CNN Brasil citadas no CSV |
| 2023 | Retrospectiva do Spotify (top 5) e as 50 mais tocadas do 1º semestre ([Pro-Música](https://pro-musicabr.org.br/)), completadas pelo rádio | |
| 2024–2025 | As 50 mais tocadas do ano (Pro-Música, soma das plataformas digitais), completadas pelo rádio | |
| 2026 | As 50 mais tocadas do 1º semestre (Pro-Música) | O ano ainda não fechou: rever em janeiro de 2027 com a lista anual |

A música que estoura no ano seguinte ao lançamento entra no ano do lançamento, na posição que teve no ranking em que apareceu.

## O que não entra

- Regravações, versões de música estrangeira, remixes e gravações ao vivo que não são a original (regra 2).
- Jingles, hinos e vinhetas.
- Paródias e músicas feitas para humor (Mamonas Assassinas, Os Virgulóides, Mister Mu e afins).
- Músicas infantis, inclusive discos de programas de TV (decisão do dev, 2026-12-03).
- Medleys, pot-pourris e "sets".
- Músicas cuja letra ofende um grupo de pessoas. Fica com o dev a decisão em caso de dúvida.

## Gêneros e grupos

Cada música tem um gênero (o que a carta mostra). De 1980 em diante, os gêneros se juntam em 6 grupos (decisão do dev, 2026-12-03):

| Grupo | Gêneros |
|---|---|
| Funk/eletrônico | funk (inclui agrofunk e funk melody), eletrônica, soul |
| MPB/Axé | MPB, axé (inclui pagodão baiano), pop, brega, bossa nova, outros |
| Pagode/samba | pagode, samba |
| Sertanejo/forró | sertanejo, forró (inclui piseiro) |
| Rock/blues | rock, reggae |
| Rap/trap | rap, trap |

Gospel fica fora do jogo.

Não há gravação brasileira disponível de **rap/trap de 1980 a 1989, em 1991 e em 1994**, nem de **funk/soul em 1987 e de 1991 a 1993** (lançada no ano e com prévia no Deezer). Nesses anos o grupo fica sem música e a vaga vai para a próxima mais tocada.

## Fluxo

1. A IA rascunha o CSV com `revisado=nao` a partir dos rankings, com a fonte e uma nota por linha.
2. O pipeline busca cada faixa no Deezer e avisa quando a versão achada parece coletânea, remaster ou reedição, ou quando só existe com letra explícita.
3. Uma pessoa revisa ano a ano: confirma o ano de lançamento, resolve os avisos (fixa o `deezer_id` certo quando precisa) e marca `revisado=sim`.
4. O pipeline só aceita o catálogo final quando todas as linhas estão revisadas e com prévia.
