# Plano — Rumo Certo

Planejamento de 2026-12-05 · branch `feature/jogo-rumo-certo`, a partir da base dos jogos diários (D-29) · produto `site-hdl` · **sem bump de versão** (D-33) · base: [../diario/PLANO.md](../diario/PLANO.md) e [ADR-003](../adr-003-motor-desafio-diario.md) · ADR reservada: `adr-007-rumo-certo.md` (o PR escreve a partir da seção 2).

Decisões deste jogo: **RC-01**, **RC-02** e assim por diante. **Sigilo (D-28):** este documento não traz município da fila, da lista de turísticas nem da fila de exemplo. Os exemplos usam marcadores como `<Município> (UF)`.

## 1. Entendimento

O jogo pede a cidade brasileira do dia. A resposta sai de um conjunto de cerca de 400 municípios: as capitais, os que têm 100 mil habitantes ou mais e uma lista curada de cidades turísticas. O palpite aceita qualquer um dos municípios do país, escolhido num campo com autocompletar. Cada palpite mostra a distância e a direção até a cidade do dia e se ela fica no mesmo estado, na mesma região, se tem mais ou menos habitantes e se fica no litoral. Os dados são públicos, do IBGE, com a fonte citada. A fila tem 30 dias curados, mais reservas.

## 2. Decisões

| # | Decisão | Origem | Por quê |
|---|---|---|---|
| RC-01 | O aparelho recebe só `{ resposta: <código IBGE de 7 dígitos> }` | Base §12 | O resto sai da tabela pública que já está no aparelho |
| RC-02 | **Tabela de municípios em módulo JS gerado**, `src/jogos/rumo-certo/municipios.gerado.js`, com `export default JSON.parse('…')`. O `Jogo.tsx` a carrega com `import('./municipios.gerado.js')` (texto literal), num pedaço próprio que o Vite nomeia com hash e a regra de `/assets/` guarda por 1 ano (D-31) | Arquiteto; ajusta a letra da D-04 ("JSON gerado"), não a intenção | O `tsconfig.app.json` (arquivo comum) não tem `resolveJsonModule`, e o Node dos scripts e testes pediria `with { type: 'json' }`. `JSON.parse` de um texto é mais rápido de carregar que um objeto literal grande, e o TypeScript vê `any`. O pedaço da tabela só muda de hash quando a tabela muda |
| RC-03 | **Campos da tabela**, em colunas: código (diferença para o anterior, em ordem crescente), nome, latitude e longitude da sede (inteiros, graus × 1.000, ~110 m), população e a lista de códigos no litoral. UF e região saem do código: os 2 primeiros dígitos são a UF, e o 1º é a região (1 Norte, 2 Nordeste, 3 Sudeste, 4 Sul, 5 Centro-Oeste). As 27 capitais ficam numa constante (`CAPITAIS`) em `geo.js` | Arquiteto | É o mínimo para as 6 pistas e o autocompletar. Colunas comprimem melhor que linhas (medido: 77,5 contra 104 KB em gzip) |
| RC-04 | **Fontes, todas do IBGE** (seção 6.2): API de Localidades (nomes e UF), Localidades do Brasil 2022 (coordenadas das sedes), Censo 2022 no SIDRA (população), estimativa mais recente no SIDRA só para quem não tem Censo, e Municípios Defrontantes com o Mar 2024 (litoral) | Dev ("dados públicos do IBGE") + arquiteto | Fonte oficial e citável para cada pista |
| RC-05 | **Litoral = defrontante com o mar** (lista do IBGE, 279 municípios em 2024), e não "zona costeira" (lista do Ministério do Meio Ambiente, maior) | Arquiteto | É o sentido comum de "fica no litoral" e é a lista que o IBGE define |
| RC-06 | **Distância** em linha reta entre as sedes (haversine, raio 6.371 km), arredondada ao km. **Direção**: rumo inicial do palpite para a resposta, em 8 setores de 45° (N, NE, L, SE, S, SO, O, NO). Palpite certo mostra 🎯. As contas ficam em `geo.js` e rodam só no aparelho | Arquiteto | O servidor não precisa delas para refazer a partida (seção 4), então ponto flutuante não afeta o resultado |
| RC-07 | **Pistas por palpite**, no formato de atributos: o valor do palpite com a marca "igual" ou "diferente" (estado: a UF; região: o nome; litoral: sim ou não) e, na população, uma seta que diz se a cidade do dia tem **mais** ou **menos** habitantes | Arquiteto | Junta as 6 pistas pedidas pelo dev num cartão que cabe em 360 px |
| RC-08 | **Regras sem a tabela.** A jogada é `{ codigo }`. As regras conferem que o código é plausível: 7 dígitos, UF existente e dígito verificador do IBGE, com as 9 exceções conhecidas da regra (conferidas na lista atual em 2026-12-05). Palpite repetido é recusado (`repetido`) e não gasta tentativa | Base §12 + arquiteto | O servidor não carrega 200 KB de tabela, e um registro com código inventado é recusado |
| RC-09 | **6 palpites** (RC-Q1, decidido pelo dev). Códigos da comunidade `['1', '2', '3', '4', '5', '6', 'x']`, em categorias | Dev (RC-Q1) + base §12 | Confirma a sugestão da base |
| RC-10 | **Autocompletar:** a busca ignora acento, maiúscula, apóstrofo e hífen. Casa o começo do nome ou o começo de qualquer palavra do nome. Ordem: nomes que começam com o texto, depois os que têm uma palavra que começa com ele; empate pela população, da maior para a menor. Até 8 sugestões, no formato "Nome (UF)". Só vale um item da lista | Arquiteto | Há 232 nomes repetidos entre UFs; a UF desfaz a dúvida. Uma varredura linear dos 5.571 nomes leva menos de 1 ms |
| RC-11 | **Conjunto de respostas** = capitais ∪ municípios com 100 mil habitantes ou mais no Censo 2022 ∪ `scripts/jogos/rumo-certo/dados/turisticas.csv` (curada por agentes, com 2 revisores, fora do git). Hoje: 319 municípios com 100 mil ou mais (as 27 capitais estão entre eles) mais cerca de 80 turísticas | Dev (~400) + arquiteto | Capital e 100 mil saem da tabela, sem opinião. Só a lista turística é curada |
| RC-12 | **Turística** = destino conhecido nacionalmente, com justificativa por linha e revisão de dois agentes. Critério usado: fama nacional, patrimônio mundial da UNESCO ou parque nacional. O Ministério do Turismo trocou as categorias A e B do Mapa do Turismo Brasileiro por uma nova classificação, então essas categorias deixaram de ser referência. Critério completo em `curadoria.md` | Arquiteto (critério de curadoria), ajustado na curadoria | O risco "critério de turística" da base §12 fica explícito e revisável |
| RC-13 | **Mistura de regiões** conferida pelo gancho (seção 7): nada de 2 dias seguidos na mesma UF nem de 3 seguidos na mesma região, e um mínimo por região nos 30 dias | Dev ("mistura de regiões") | Regra mecânica, sem depender só da revisão |
| RC-14 | **"Sem cidade obscura demais":** município de 100 mil ou mais que não é capital, não dá nome a uma região imediata ou intermediária do IBGE (não é polo) e tem menos de 200 mil habitantes gera **aviso**. A justificativa vai na coluna `nota`, e os 2 revisores decidem. A lista de polos é pública e fica em `scripts/jogos/rumo-certo/polos.json`, gerada junto com a tabela | Dev + arquiteto | Cidade-dormitório de região metropolitana é o caso típico de "obscura" |
| RC-15 | **Fila de exemplo** com 3 a 5 municípios pequenos e reais, com menos de 10 mil habitantes e fora do conjunto de respostas | Arquiteto | Não dá para inventar município: a tabela é real. Município fora do conjunto nunca coincide com um dia real |
| RC-16 | **Compartilhar:** "N/6" (ou "X/6") e uma linha por palpite, com a seta da direção e a distância. O acerto vira 🎯. Não leva nome de município | Arquiteto | Sem o palpite, seta e distância não dizem qual é a cidade |
| RC-17 | **Atualizar a tabela:** `npm run jogos:fila -- rumo-certo --atualizar-municipios` baixa as fontes para `scripts/jogos/rumo-certo/fontes/` (fora do git, D-26). Lê ZIP e DBF com leitores mínimos escritos no script (`zlib.inflateRawSync`, sem dependência nova), grava `municipios.gerado.js` e `polos.json` e mostra só contagens | Arquiteto | Dado público, gerado uma vez e versionado. É um passo separado da fila |

## 3. Impacto

| Área | O que muda |
|---|---|
| Dados | Redis da base: `{prefixo}:rc:r:{dia}:{sid}` e `{prefixo}:rc:c:{dia}`, com os campos `1` a `6` e `x`. No aparelho: `hdl-jogos:rc:partida`, `:historico` e `:como-jogar` |
| Contratos | Nenhum contrato comum muda. `conteudo` e `jogadas` vão em `docs/jogos/rumo-certo/api.yaml` |
| Segurança | Fila cifrada com o AAD `rumo-certo:fila:v1`. A tabela é pública. O conteúdo do dia é um código e não vai para log. O script acessa a rede só na máquina de quem gera |
| Pacote | Um pedaço JS novo, com cerca de 65 KB em brotli (seção 6.3), baixado só por quem abre o Rumo Certo e guardado por 1 ano. A função da Vercel não importa a tabela (teste da seção 11) |
| Outros produtos | Nenhum. A meta continua: até 4 comandos por partida |

## 4. Regras puras — `src/jogos/rumo-certo/regras.js`

Exporta `REGRAS` (`versao: 1`) e `MAX_PALPITES = 6`. Importa só `codigoPlausivel` de `geo.js`, **nunca** a tabela. Usa só ES2020.

- **`estadoInicial()`**: `{ palpites: [] }`.
- **`lerJogada(bruta)`**: objeto com `codigo` inteiro e `codigoPlausivel(codigo)` verdadeiro. Devolve `{ codigo }`; qualquer outra coisa devolve `null`.
- **`aplicar(estado, { codigo }, conteudo)`**:

| Caso | Resultado |
|---|---|
| `codigo` já está em `palpites` | `{ ok: false, codigo: 'repetido' }` |
| `codigo === conteudo.resposta` | `fim = { codigo: String(n) }`, com `n` igual ao número de palpites; `ultimaAcao: 'acertou'` |
| Errou e ainda tem palpite | `ultimaAcao: 'errou'` |
| Errou o 6º | `ultimaAcao: 'errou'`, com `fim = { codigo: 'x' }` |

- **`codigoPlausivel(c)`** (em `geo.js`, puro): inteiro de 7 dígitos; os 2 primeiros dígitos estão nas 27 UFs; o 7º dígito confere pela regra do IBGE (pesos 1 e 2 alternados nos 6 primeiros dígitos, produto acima de 9 perde 9, DV = (10 − soma mod 10) mod 10) **ou** o código está em `EXCECOES_DV` (9 códigos que fogem da regra, conferidos contra a API de Localidades em 2026-12-05; a constante tem um teste próprio).
- **`maxJogadas`**: 6.
- **O servidor recusa** (400 `resultado_invalido`): código ilegível ou implausível, repetido, jogada depois do fim, mais de 6 jogadas e registro sem fim.

## 5. Servidor — `api/_lib/jogos/rumo-certo/`

- **Dia na fila cifrada:** `{ dia, codigo }`.
- **`validar-fila.js`** exporta `validarFila(fila, { modo })` e `paraOAparelho`. Confere só a forma:
  - `codigo` com `codigoPlausivel`;
  - nenhum código repetido na fila;
  - no modo `final`, pelo menos 30 dias.
- **`paraOAparelho(d)`**: `{ resposta: d.codigo }`, com menos de 100 bytes.
- **`comunidade`**: `{ tipo: 'categorias', codigos: ['1', '2', '3', '4', '5', '6', 'x'] }`.
- **`jogo.js`**: como nos jogos da 1ª onda (`fila.gerada.js` nasce `null`). Não importa `municipios.gerado.js`.

## 6. Tabela pública de municípios

### 6.1 Formato de `src/jogos/rumo-certo/municipios.gerado.js`

```js
// Gerado por npm run jogos:fila -- rumo-certo --atualizar-municipios. Não edite à mão.
// Fonte: IBGE (seção 6.2 de docs/jogos/rumo-certo/PLANO.md). Dados públicos, uso com citação da fonte.
export default JSON.parse('{"versao":1,"geradoEm":"…","fontes":[…],"codigo":[…],"nome":[…],"lat":[…],"lon":[…],"pop":[…],"litoral":[…]}');
```

- `codigo[i]` é a diferença para o código anterior (o primeiro é o próprio código). Os municípios ficam em ordem crescente de código.
- `lat` e `lon` são inteiros, em graus × 1.000.
- `pop` é inteiro. `litoral` é a lista dos códigos completos.
- `fontes` traz nome, URL e data da coleta de cada fonte.
- O texto entre aspas simples escapa `\` e `'`. Há nomes com apóstrofo.

`src/jogos/rumo-certo/tabela.js` (puro) monta, uma vez, o índice que o jogo usa: `porCodigo` (`Map` com nome, UF, região, latitude, longitude, população e litoral) e a lista de busca, com os nomes normalizados.

### 6.2 Fontes e licença (conferidas em 2026-12-05)

| Campo | Fonte | Endereço |
|---|---|---|
| Código, nome, UF | API de Localidades do IBGE (5.571 municípios hoje; inclui Boa Esperança do Norte, MT, instalado depois do Censo) | `https://servicodados.ibge.gov.br/api/v1/localidades/municipios?view=nivelado` |
| Latitude e longitude da sede | Localidades do Brasil 2022 (IBGE), arquivo `BR_localidades_2022.dbf`. A sede é `SCT_LOCALI = 'Sede Municipal'` (5.569). A capital federal vem de `'Capital Federal'`, e o distrito estadual (sem sede municipal) de `CT_LOCALID` começando com `'Distrito Estadual'`. Campos `CD_MUN`, `LAT_LOCALI` e `LONG_LOCAL` | `https://geoftp.ibge.gov.br/organizacao_do_territorio/estrutura_territorial/localidades/Localidades_do_Brasil/2022/Localidades_Brasil_shp.zip` (4,3 MB) |
| População | Censo Demográfico 2022, SIDRA tabela 4714, variável 93 (5.570 municípios; 319 com 100 mil ou mais) | `https://apisidra.ibge.gov.br/values/t/4714/n6/all/v/93/p/2022` |
| População de quem não tem Censo | Estimativa mais recente, SIDRA tabela 6579, variável 9324 (hoje só 1 município). Gera aviso | `https://apisidra.ibge.gov.br/values/t/6579/n6/all/v/9324/p/last%201` |
| Litoral | Sedes dos Municípios Defrontantes com o Mar 2024 (IBGE), campo `CD_MUN` (279) | `https://geoftp.ibge.gov.br/organizacao_do_territorio/estrutura_territorial/municipios_defrontantes_com_o_mar/2024/Sedes_Municipios_Defrontantes_com_o_Mar_2024_shp.zip` |
| Polos (só para o gancho, RC-14) | Nome da região imediata e da intermediária, na mesma API de Localidades | (acima) |

**Licença:** dados públicos do IBGE, com uso livre e citação da fonte. O PR confere o termo de uso de cada produto na página do IBGE e grava a citação no arquivo gerado e nos créditos da tela (seção 9). Se algum produto tiver termo diferente, o PR para e leva a questão ao dev.

### 6.3 Tamanho (protótipo medido em 2026-12-05 com os dados reais)

| Forma | Bruto | gzip | brotli |
|---|---|---|---|
| Colunas, código em diferenças, coordenadas × 1.000 | 208 KB | 77,5 KB | 64,6 KB |
| Uma linha por município (descartada) | 256 KB | 104 KB | 82 KB |

O módulo JS fica alguns KB maior que o JSON, pelo escape. É baixado uma vez e guardado (D-31). O `GET desafio` continua com menos de 100 bytes.

### 6.4 Script `scripts/jogos/rumo-certo/municipios.mjs` (`--atualizar-municipios`)

1. Baixa as 5 fontes para `fontes/`, com tempo limite de 120 s por arquivo e `User-Agent` genérico (são servidores do governo, como no QC-08).
2. Extrai os DBF dos ZIP com um leitor mínimo: diretório central e `inflateRawSync`. Lê os DBF com outro leitor mínimo: cabeçalho, campos e registros, em UTF-8 (arquivo `.cpg`).
3. Junta tudo pelo código e confere:
   - de 5.560 a 5.600 municípios;
   - todo código com `codigoPlausivel`;
   - as 27 capitais presentes;
   - coordenada dentro do Brasil (latitude de −34 a 6, longitude de −74 a −28);
   - população maior que 0;
   - de 270 a 290 municípios no litoral;
   - nenhum nome vazio.
4. Grava `municipios.gerado.js` e `polos.json` e mostra só contagens (por exemplo, "5.571 municípios, 279 no litoral, 1 com população estimada"). Qualquer falha de conferência sai com 1, sem gravar nada.

## 7. Gancho da fila — `scripts/jogos/rumo-certo/fila.mjs`

Opções próprias, tratadas antes de `executarFilaDiaria`, como o `--atualizar-ipca` do Quanto Custava?:

- `--atualizar-municipios` (seção 6.4);
- `--respostas`: mostra só a contagem do conjunto de respostas, por exemplo "Respostas possíveis: N (27 capitais, N com 100 mil+, N turísticas)".

As outras opções são as da base.

**`dados/turisticas.csv`** (fora do git): `codigo`, `municipio`, `uf`, `justificativa` (de 10 a 200 caracteres) e `revisado` (`sim` ou `nao`).

- O código precisa existir na tabela e conferir com o nome e a UF.
- Município que já está no conjunto por capital ou por 100 mil gera aviso: a linha sobra.
- Município com menos de 5 mil habitantes gera aviso.

**`dados/fila.csv`**:

| Coluna | Regra (erro, salvo quando diz aviso) |
|---|---|
| `id` | Inteiro ≥ 1, único |
| `dia` | Vazio (reserva) ou inteiro de 1 a 400, único |
| `codigo` | 7 dígitos, existe na tabela |
| `municipio`, `uf` | Conferem com o código na tabela (nome normalizado). Protege contra código digitado errado |
| `criterio` | `capital` (está em `CAPITAIS`), `100mil` (população ≥ 100.000 na tabela) ou `turistica` (está em `turisticas.csv` com `revisado = sim`) |
| `revisado` | `sim` ou `nao`; o modo final exige `sim` |
| `nota` | Opcional; justificativa do aviso da RC-14 |

- **Entre linhas** (fila e reservas):
  - código repetido é erro;
  - a mesma UF em 2 dias seguidos é erro;
  - a mesma região em 3 dias seguidos é erro.
- **Modo final:** dias de 1 a N sem lacuna, com N ≥ 30, e um mínimo por região nos 30 primeiros dias (Norte 3, Nordeste 6, Sudeste 6, Sul 4, Centro-Oeste 3); faltar é erro.
- **Avisos:**
  - mais de 10 capitais em 30 dias;
  - menos de 3 ou mais de 10 turísticas em 30 dias;
  - RC-14.
- **Mensagens** citam linha e coluna, nunca o valor. Exemplo: `linha 7, coluna codigo: o código não confere com o município e a UF`.
- **`montarDia(linha)`**: `{ dia, codigo }`.
- **`itensDoDia(d)`**: `codigo:<n>`.
- **`relatorioDia(d)`**: nome, UF, região, população e critério. Só vai para o relatório.

## 8. Fila de exemplo — `api/_lib/jogos/rumo-certo/fila.exemplo.js`

De 3 a 5 dias com municípios reais pequenos, com menos de 10 mil habitantes, que não são capitais nem estão em `turisticas.csv` (RC-15), de regiões diferentes. Um teste confere que nenhum código do exemplo está no conjunto de respostas.

## 9. Telas — `src/jogos/rumo-certo/Jogo.tsx` sobre a `CascaDiaria`

CSS em `rumo-certo.css`, com o prefixo `rc-`. Funções puras em `geo.js` (`distanciaKm`, `rumo`, `ufDoCodigo`, `regiaoDoCodigo`, `codigoPlausivel`, `CAPITAIS`), `tabela.js` (índice) e `busca.js` (`normalizarNome`, `buscar(indice, texto, 8)`). Formatação: população como "8.123", "345 mil" ou "1,2 milhão"; distância com `Intl.NumberFormat('pt-BR')`.

**Estados do tabuleiro:**

| Estado | O que aparece |
|---|---|
| Carregando a tabela | "Carregando a lista de municípios…" (`role="status"`) |
| Falha ao carregar | "Não deu para carregar a lista de municípios." e o botão "Tentar de novo" |
| Resposta fora da tabela (versões diferentes) | "Atualize a página para jogar o desafio de hoje." |
| Jogando | Campo, palpites e "Palpites: N de 6" |

**Campo** no padrão combobox da ARIA 1.2:

- Rótulo visível "Seu palpite" e texto de exemplo "Nome do município".
- `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded`, `aria-controls` e `aria-activedescendant`.
- Lista com `role="listbox"`, opções de pelo menos 44 px e o texto "Nome (UF)".
- Teclado: setas, Enter escolhe, Esc fecha. Fonte de 16 px ou mais.
- Botão "Chutar".
- Erros abaixo do campo, com `aria-describedby`:

| Caso | Mensagem |
|---|---|
| Texto sem item escolhido na lista | "Escolha um município da lista." |
| `repetido` | "Você já tentou esse município." |
| Nenhum resultado | "Nenhum município com esse nome." |

**Cartão de cada palpite** (lista `<ol>`, o mais recente em cima):

- Linha 1: "`<Município>` (UF)", a distância ("1.234 km") e a seta da direção girada, com o texto "nordeste" visível. O acerto mostra 🎯 e "Na mosca!".
- Linha 2: 4 marcas com ícone e texto, nunca só cor:
  - "Estado: UF ✓" ou "✗";
  - "Região: Sul ✓" ou "✗";
  - "População: maior ⬆" ou "menor ⬇", com o `aria-label` "a cidade do dia tem mais habitantes";
  - "Litoral: sim ✓" ou "✗".
- Anúncio (`textoDaAcao`): "`<Município>` (UF): 1.234 km a nordeste. Outro estado, mesma região. A cidade do dia tem mais habitantes e não fica no litoral."

**Fim:**

- "Acertou em N palpites!" ou "Não foi dessa vez."
- "A cidade do dia era `<Município>` (UF)", com região, população (Censo 2022, ou "estimativa" quando for o caso) e litoral sim ou não.
- A lista dos palpites com as pistas.

**Textos:**

- Resumo no hub: "Descubra a cidade brasileira do dia pela distância e pela direção."
- "Como jogar":
  1. "Descubra a cidade do dia: uma capital, uma cidade com 100 mil habitantes ou mais ou um destino turístico conhecido."
  2. "Digite o nome de qualquer município do Brasil e escolha na lista."
  3. "Cada palpite mostra a distância e a direção até a cidade do dia, se ela fica no mesmo estado e na mesma região, se tem mais ou menos habitantes e se fica no litoral."
  4. "Você tem 6 palpites."
- `ehVitoria`: `codigo !== 'x'`.
- `rotuloDaFatia`: `1` "1 palpite", de `2` a `6` "N palpites", `x` "Não acertou".
- `creditos`: "Dados dos municípios: IBGE — Localidades do Brasil 2022 (sedes), Censo Demográfico 2022 (população), Municípios Defrontantes com o Mar 2024 (litoral). Distâncias em linha reta entre as sedes."

**Compartilhar** (`compartilhar.js`): "3/6" ou "X/6" e uma linha por palpite, como "↗️ 1.234 km", com 🎯 no acerto. Não leva nome.

**360 px e acessibilidade:** a lista de sugestões ocupa a largura toda; o cartão quebra as marcas em 2 linhas; nada rola na horizontal. O foco volta ao campo depois de cada palpite, só depois da primeira jogada. A seta respeita `prefers-reduced-motion` (sem animação de giro).

## 10. Tarefas

| Id | Agente | O quê | Pronto quando | Depende |
|---|---|---|---|---|
| T1 | `hdl:implementador` | `geo.js`, `regras.js`, `busca.js`, `tabela.js` e os testes deles | Seção 11.1 | — |
| T2 | `hdl:implementador` (scripts) | `municipios.mjs` (com os leitores de ZIP e DBF), `--atualizar-municipios`; gerar `municipios.gerado.js` e `polos.json` | Seção 11.2; a saída mostra só contagens | T1 (`codigoPlausivel`, `CAPITAIS`) |
| T3 | `hdl:implementador` (servidor) | `validar-fila.js`, `jogo.js`, `fila.exemplo.js`, `fila.gerada.js` (`null`) e `api/_testes/rumo-certo.test.mjs` | Seção 11.3 | T1. **Paralela** a T2 e T4 |
| T4 | `hdl:implementador` (cliente) | `Jogo.tsx`, `textos.js`, `compartilhar.js` com teste e `rumo-certo.css` | Seção 9 em 360, 390 e 1280 px | T1; usa a tabela de T2 (pode começar com uma tabela de teste) |
| T5 | `hdl:implementador` (scripts) | `fila.mjs` (gancho, `--respostas`) e o teste | Seção 11.2 | T2 e T3 |
| T6 | Curadoria (quem orquestra, mais 2 revisores) | `turisticas.csv` (cerca de 80) e `fila.csv` (30 dias mais reservas); `--rascunho` e depois o final | O terminal mostra só contagens; 30 dias; `inicio: null` | T5 |
| T7 | `hdl:implementador` | `meta.js` (resumo e `pronto: true`) junto com `REGRAS` e a definição | Teste de consistência verde | T3 e T4 |
| T8 | `hdl:redator` | README, `api.yaml`, `curadoria.md` (turísticas, mistura, polos, exemplo), `telas.md` e `adr-007-rumo-certo.md` | Sem conteúdo real | T4. **Paralela** a T6 |
| T9 | `hdl:testador`, depois `hdl:revisor` e `hdl:seguranca` | Seção 13 da base, passos 6 e 7, e a revisão (tamanho do pedaço, função sem a tabela, leitores de ZIP e DBF com entrada hostil) | Tudo verde | T1 a T8 |

## 11. Testes

1. **Regras e geo:**
   - `codigoPlausivel` aceita todos os códigos da tabela gerada e recusa DV errado, UF inexistente, 6 ou 8 dígitos, texto e número decimal;
   - as 9 exceções de DV são exatamente as da tabela atual;
   - repetido é recusado; acerto no 1º e no 6º; derrota no 6º;
   - 300 partidas legais sorteadas com semente fixa são aceitas por `refazerPartida` com o mesmo fim; recusa jogada depois do fim, 7 jogadas e registro sem fim;
   - `distanciaKm` e `rumo` com coordenadas sintéticas (pontos sobre o mesmo meridiano e o mesmo paralelo; os 8 setores; as bordas de 22,5°);
   - `buscar`: sem acento, apóstrofo e hífen; homônimos trazem a UF; a ordem segue a RC-10; 8 no máximo; uma busca nos 5.571 nomes leva menos de 5 ms.
2. **Scripts**, com arquivos falsos pequenos:
   - leitor de ZIP com entradas *deflate* e *stored*; recusa arquivo corrompido sem travar;
   - leitor de DBF com campo UTF-8 e registro apagado;
   - a junção acusa município sem sede, sem população e fora do Brasil;
   - nenhuma marca da fila no terminal;
   - `municipio` e `uf` que não conferem com o código; critério errado; UF em 2 dias seguidos; região em 3 dias seguidos; mínimo por região no modo final;
   - reservas e exemplo conferidos.
3. **Servidor:**
   - definição válida, com o mesmo `REGRAS`; todo fim possível está nos `codigos`;
   - `paraOAparelho` traz só `resposta`;
   - o exemplo é válido, e nenhum código dele está no conjunto de respostas;
   - **o grafo de imports de `api/_lib/jogos/rumo-certo/jogo.js` não inclui `municipios.gerado.js`**;
   - partida pelo handler em ensaio: legal dá 200; ilegal dá 400 com 0 comandos.
4. **Tabela gerada** (`src/jogos/rumo-certo/tabela.test.mjs`): contagem, ordem crescente, sem código repetido, as 27 capitais, coordenadas no Brasil e litoral contido na tabela.
5. **Build:** o pedaço da tabela sai separado do `Jogo` e fica com menos de 90 KB em gzip.
6. **Manual:** autocompletar no teclado do Android e do iOS, leitor de tela (NVDA e TalkBack) na lista de sugestões e 360 px.

## 12. Riscos e dúvidas

| Risco | Como reduzir |
|---|---|
| Distância e direção juntas cercam a resposta rápido | Parte do gênero. Com 6 palpites e mais de 5 mil opções, o cerco ainda pede conhecimento. A comunidade mostra a dificuldade real |
| Cidade de 100 mil pouco conhecida (cidade-dormitório) | RC-14 (aviso e justificativa) e os 2 revisores |
| Desempenho do autocompletar em celular antigo | Índice montado uma vez; varredura linear; 8 sugestões; teste de tempo |
| Tabela velha (município novo ou mudança de nome) | `--atualizar-municipios` antes de cada fila nova; o gancho confere cada código contra a tabela da mesma branch; a tela trata resposta fora da tabela |
| Termo de uso de algum produto do IBGE diferente do esperado | Conferência no PR (seção 6.2); se divergir, vai ao dev |
| Pesquisar no mapa durante o jogo | Trapaça aceita (base, R5) |

**Dúvida de produto (para o dev):**

- **RC-Q1 (respondida pelo dev): 6 palpites.** Os códigos da comunidade são `1` a `6` e `x`.

**Decisões técnicas tomadas aqui** (registradas; o dev pode pedir mudança): litoral pela lista de defrontantes com o mar (RC-05); critério de turística (RC-12); mínimos por região (seção 7); aviso de cidade pouco conhecida (RC-14); formato do compartilhar (RC-16); tabela como módulo JS (RC-02).

## 13. Cabe no checklist da base (seção 13) sem tocar em arquivo comum

**Sim.** O PR cria e edita só arquivos de:

- `src/jogos/rumo-certo/`;
- `api/_lib/jogos/rumo-certo/`;
- `scripts/jogos/rumo-certo/`;
- `docs/jogos/rumo-certo/`;
- `docs/jogos/adr-007-rumo-certo.md`;
- `api/_testes/rumo-certo.test.mjs`.

Não usa dependência nova: os leitores de ZIP e DBF usam só `node:zlib`. O `.gitignore` da base já cobre `dados/` e `fontes/`. A RC-02 evita mexer no `tsconfig.app.json`. Nenhum ajuste de base é necessário para este jogo.

## 14. Versão

Sem bump (D-33). Entra na 1.17.0 (minor) do PR de release.

## 15. Ajustes feitos na construção

- **RC-Q1:** 6 palpites, como recomendado (RC-09).
- **RC-12:** o critério de turística passou a ser fama nacional, patrimônio da UNESCO ou parque nacional (o Ministério do Turismo trocou as categorias A e B).
- **Tabela (RC-03):** ganhou a coluna `estimada` (códigos com população estimada, hoje 1), para a tela dizer "estimativa" no fim. `polos.json` fica versionado em `scripts/jogos/rumo-certo/` (dado público, fora de `dados/`).
- **Script (RC-17):** `--sem-baixar` usa os arquivos de `fontes/` sem acessar a rede. Os leitores de ZIP e DBF ficam em `leitores.mjs`.
- **Cliente:** as pistas de cada palpite ficam em `pistas.js` (puro), fora de `geo.js`.
- **`--respostas`:** conta como turísticas só as revisadas que não são capital nem têm 100 mil habitantes ou mais.
- **RC-14:** o aviso some quando a coluna `nota` tem justificativa.
- **Termos de uso do IBGE (seção 6.2):** em 2026-12-05 a página de termos do IBGE (`https://www.ibge.gov.br/acesso-informacao/institucional/termo-de-uso.html`) respondeu 403 a um acesso automático, então a conferência **não foi feita pelo agente** e fica pendente para o dev, que confere cada produto (API de Localidades, Localidades do Brasil 2022, Censo 2022 e Estimativas no SIDRA, Municípios Defrontantes com o Mar 2024). A citação da fonte já está no arquivo gerado e nos créditos da tela.
- **Sigilo nos testes:** os testes e a documentação não trazem município do conjunto de respostas. Usam os códigos da fila de exemplo e as listas completas (`CAPITAIS`, `polos.json`, `municipios.gerado.js`). `sigilo.test.mjs` varre os arquivos versionados do jogo, só quando `dados/` existe, e mostra só contagens.
- **Autocompletar:** o nome igual ao texto vem primeiro, para o nome inteiro sempre sugerir o município (teste sobre todos os 5.571).
- **Download:** só redireciona para `https`, com teto de 100 MB.
