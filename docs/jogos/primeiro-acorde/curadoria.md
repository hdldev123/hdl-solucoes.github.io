# Critério de curadoria — Primeiro Acorde

Fonte: [PLANO](PLANO.md), seção 4.4 e decisões PA-D12, PA-D20 e PA-D21. Fila de 30 dias, uma música por dia, com 4 opções. Uma pessoa revisa cada linha antes de ela entrar no jogo.

**O repositório é público.** O CSV da fila e o relatório ficam só na máquina do dev e estão no `.gitignore`. Nunca os commite, nem cole a lista de músicas em issue, PR, commit, chat público ou documento do repositório. O que vai para o git é o `fila.gerada.js`, que sai cifrado ([ADR-002](../adr-002-primeiro-acorde.md)).

## Regras

| # | Regra | Observação |
|---|---|---|
| 1 | **As respostas são músicas famosas**, de 2010 até o ano corrente | Fama conferida em ranking (seção "Fontes aceitas"). A coluna `fonte` do CSV registra onde |
| 2 | **Metade brasileiras, metade internacionais**: a diferença entre `br` e `int` é de no máximo 1 | Vale o artista principal do crédito (o primeiro). O modo final recusa a fila fora dessa conta |
| 3 | **Os 3 distratores têm o mesmo idioma e o mesmo grupo de estilo da resposta** | As 4 opções têm o mesmo `idioma` e o mesmo `estilo` |
| 4 | **Distratores com ano a até 3 anos do da resposta** | O script recusa `\|dN_ano − ano\| > 3` |
| 5 | **Sem resposta repetida** na fila | Nem o mesmo par título e artista, nem o mesmo `deezer_id` |
| 6 | **Letra explícita só na versão limpa** | A prévia toca no site da HDL. Sem versão limpa, troque a música |
| 7 | **Faixa disponível no Brasil e nos EUA** | A função da Vercel roda nos EUA e a API do Deezer responde conforme o país de quem pede |
| 8 | **Precisa de prévia no Deezer**, na gravação original, com `readable` verdadeiro | Sem prévia, troque a música |
| 9 | **Só a gravação original** como resposta | Regravação, remix e versão em outro idioma ficam de fora |
| 10 | **Fonte por linha** | Sem `fonte`, a linha não passa |

Cuidados de variedade (o script só avisa, não impede): não repita a mesma `origem` por 3 dias seguidos, não repita o mesmo artista em dias seguidos e evite o mesmo distrator em mais de 2 dias.

O que não entra: o mesmo que no [Disco de Ouro](../curadoria.md) (jingles, paródias, músicas infantis, medleys e letras que ofendem um grupo de pessoas). Em caso de dúvida, quem decide é o dev.

## Fontes aceitas para "as mais famosas"

Use a lista do ano da música, não a do ano em que ela voltou a tocar. Anote o link na coluna `fonte`.

- Rankings anuais de streaming e de execução em rádio.
- Pro-Música Brasil: as mais tocadas do ano.
- Listas anuais do Spotify (retrospectiva do ano).
- Billboard Year-End, para as internacionais.

## Formato do CSV

Arquivo: `scripts/jogos/primeiro-acorde/dados/fila.csv`. UTF-8, vírgula como separador, aspas duplas quando o campo tem vírgula. Uma linha por dia. O modelo está em `scripts/jogos/primeiro-acorde/dados/fila.exemplo.csv` (3 linhas, com músicas públicas). É o único arquivo da pasta `dados/` que o git acompanha: o `.gitignore` ignora todo o resto.

Cabeçalho, nesta ordem:

```
dia,origem,titulo,artista,ano,idioma,estilo,deezer_id,inicio,anotacao,d1_titulo,d1_artista,d1_ano,d2_titulo,d2_artista,d2_ano,d3_titulo,d3_artista,d3_ano,fonte,revisado,nota
```

| Coluna | Obrigatória | Regra |
|---|---|---|
| `dia` | sim | 1, 2, 3…: sem lacuna nem repetição. A data de cada linha é `inicio + dia − 1` |
| `origem` | sim | `br` ou `int`: origem do artista principal (o primeiro do crédito) |
| `titulo` | sim | A resposta como aparece na tela; 1 a 120 caracteres, sem espaço nas pontas |
| `artista` | sim | Como aparece na tela (participações como no lançamento); 1 a 120 caracteres |
| `ano` | sim | Lançamento da gravação: de 2010 até o ano corrente |
| `idioma` | sim | `pt`, `en`, `es` ou `outro`. Vale para os 4 (resposta e distratores) |
| `estilo` | sim | Grupo de estilo, que vale para os 4: `pop`, `rock`, `rap-trap`, `rnb-soul`, `eletronica`, `latina`, `funk`, `sertanejo`, `pagode-samba`, `forro-piseiro`, `mpb`, `axe`, `gospel`, `outros` |
| `deezer_id` | no modo final | Faixa exata do Deezer (versão limpa). Vazio só no rascunho: o script busca e sugere no relatório |
| `inicio` | não | Segundo da prévia em que o trecho começa: 0 a 22, até 1 casa decimal, com **ponto** (`12.5`). Vazio vale 0 |
| `anotacao` | não | Onde está o refrão ou o gancho na prévia, para quem ajusta o `inicio`. Não vai para o jogo |
| `d1_titulo`, `d1_artista`, `d1_ano` (e `d2_…`, `d3_…`) | sim | Os 3 distratores. Mesmo idioma e mesmo grupo de estilo da resposta; ano a até 3 da resposta |
| `fonte` | sim | Onde a fama foi conferida (ranking anual ou lista de mais tocadas; link) |
| `revisado` | sim | `sim` ou `nao`. O modo final recusa `nao` |
| `nota` | não | Livre; o script ignora |

Por que o `inicio` vai até 22: o trecho mais longo tem 8 segundos e a prévia tem 30.

### O que impede a geração (erros)

- Cabeçalho sem coluna obrigatória ou com coluna desconhecida.
- Campo fora da regra da tabela.
- Ano de distrator a mais de 3 anos do da resposta.
- Duas opções iguais no mesmo dia.
- Resposta repetida entre dias.
- No modo final: menos de 30 dias, `revisado=nao`, `deezer_id` vazio ou diferença entre `br` e `int` maior que 1.
- No Deezer, para a resposta: faixa inexistente; sem prévia ou com `readable` falso; letra explícita; indisponível no Brasil ou nos EUA.
- Mudança em dia que já foi ao ar, sem `--forcar` (regra "Não mude dia já publicado").

### O que vira aviso no relatório

Avisos não impedem a geração, mas peça uma segunda olhada:

- título ou artista diferente do Deezer;
- ano do álbum diferente de `ano`;
- capa ausente;
- distrator não encontrado na busca do Deezer (confira a grafia);
- distrator que é a resposta de outro dia;
- distrator usado em mais de 2 dias;
- 3 dias seguidos com a mesma `origem`, ou o mesmo artista em dias seguidos;
- `inicio = 0` com `anotacao` vazia (você já ouviu a prévia?);
- resposta igual a uma da fila de exemplo;
- a fila acaba em 7 dias ou menos.

## Fluxo

1. Monte o CSV com `revisado=nao`, `fonte` por linha e os distratores.
2. Rode em modo rascunho:

   ```bash
   npm run jogos:primeiro-acorde -- --rascunho
   ```

   O script consulta o Deezer, sugere o `deezer_id` quando falta e escreve `scripts/jogos/primeiro-acorde/dados/relatorio.md`. Ele nunca baixa áudio: só lê metadados e imprime endereços.
3. Resolva cada aviso e cada erro. Fixe na coluna `deezer_id` a faixa certa (versão limpa, gravação original).
4. Ouça e ajuste o `inicio` (próxima seção).
5. Marque `revisado=sim` nas linhas conferidas.
6. Rode o modo final, sem argumento:

   ```bash
   npm run jogos:primeiro-acorde
   ```

   Ele exige a variável `PRIMEIRO_ACORDE_CHAVE` e 30 dias revisados. Gera o `api/_lib/jogos/primeiro-acorde/fila.gerada.js` cifrado. O script só grava fila cifrada. Sem a chave, rode antes `npm run jogos:primeiro-acorde -- --gerar-chave`: ela vai para o `.env.local` sem aparecer no terminal, e o script recusa se a variável já existir (apague a linha para gerar outra).

## Como ouvir e ajustar o `inicio`

O trecho que a pessoa ouve começa no `inicio` da prévia e dura 1, 2, 4 e 8 segundos. O primeiro segundo precisa ser reconhecível, mas sem entregar a música de graça.

1. O relatório traz, por dia, o endereço da prévia com `#t=inicio,inicio+8`. Abra no navegador: ele toca só os 8 segundos do trecho.
2. O endereço vale cerca de 15 minutos. Se venceu, peça um novo do dia N:

   ```bash
   npm run jogos:primeiro-acorde -- --ouvir=N
   ```

   Ele imprime a URL nova com `#t=inicio,inicio+8` e a `anotacao` da linha.
3. Ouça. Se o trecho não serve (silêncio, introdução sem gancho, voz que entrega o título), mude o `inicio` no CSV (de 0 a 22, com ponto) e anote em `anotacao` onde está o gancho.
4. Rode `--ouvir=N` de novo até ficar bom. Depois gere a fila.

Para mudar só a data de estreia, use `--inicio=AAAA-MM-DD`. Antes da estreia, o `inicio` da fila também pode ser editado à mão no `fila.gerada.js` (é a única linha editável; ele fica em texto aberto, fora da cifra).

## Não mude dia já publicado

Partidas em andamento e o gráfico do dia guardam o id da opção por posição. Por isso:

- O script recusa mudar um dia que já foi ao ar (data de hoje ou anterior) em relação à fila publicada.
- O script recusa mudar o `inicio` da fila depois que ela já começou.
- Só dias futuros podem ser trocados (por exemplo, quando uma faixa perde a prévia).
- Quando for inevitável, `--forcar` libera (serve só para isso: dia já publicado ou `inicio` já passado; não tem relação com a chave). Use com o dev ciente: quem já jogou o dia pode ver o resultado quebrado.

## Verificação semanal

Uma faixa pode perder a prévia ou sair do Deezer. Toda semana, e na véspera do fim da fila, rode:

```bash
npm run jogos:primeiro-acorde -- --verificar
```

O script decifra a fila publicada (precisa da `PRIMEIRO_ACORDE_CHAVE`) e confere no Deezer, para cada dia de hoje em diante: prévia, `readable`, letra explícita e países. Mostra também a data do último dia. Sai com código 1 se houver problema ou se a fila acabar em 7 dias ou menos (ou já tiver acabado).

Se um dia futuro tem problema, troque a música no CSV, ouça o novo `inicio`, revise e gere de novo. Dia que já foi ao ar não se troca sem `--forcar`.

## Estenda a fila antes do fim

A fila de lançamento tem 30 dias. Quando acabar, `GET desafio` responde "sem desafio" todo dia. O relatório e o `--verificar` avisam quando restam 7 dias ou menos. Comece a nova curadoria com folga. As linhas novas seguem a numeração do `dia` (31, 32…) e não mudam as já publicadas. Para estender, acrescente as linhas no fim do CSV, revise, rode o modo final (sem `--inicio`, que mantém a data de estreia) e commite o `fila.gerada.js` novo: dias acrescentados no fim não pedem `--forcar`; só mudar um dia que já foi ao ar pede.

## O que fica fora do git

| Arquivo | Onde | Por quê |
|---|---|---|
| `fila.csv` e qualquer outro `.csv` da pasta (menos `fila.exemplo.csv`) | `scripts/jogos/primeiro-acorde/dados/` | Tem as respostas dos próximos dias |
| `relatorio.md` | `scripts/jogos/primeiro-acorde/dados/` | Lista as respostas e as prévias |
| `PRIMEIRO_ACORDE_CHAVE` | `.env.local` e Vercel | É a chave da cifra. Nunca vai para documento, chat ou commit |

Confira antes de commitar: `git check-ignore scripts/jogos/primeiro-acorde/dados/fila.csv` precisa imprimir o caminho. Guarde uma cópia do CSV fora do repositório (o OneDrive já faz isso na máquina do dev). Sem o CSV e sem a chave, a fila cifrada não se recupera.
