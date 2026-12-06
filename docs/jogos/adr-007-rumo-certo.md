# ADR-007 — Rumo Certo: tabela pública no aparelho e servidor sem a tabela

Data: 2026-12-05 · Status: aceita · Produto: site-hdl · Base: [ADR-003](adr-003-motor-desafio-diario.md) · Decisões detalhadas: [rumo-certo/PLANO.md](rumo-certo/PLANO.md#2-decisões)

## Contexto

O Rumo Certo é um jogo diário em que a pessoa descobre uma cidade brasileira com pistas de distância, direção, estado, região, população e litoral, em 6 palpites. Os dados são públicos, do IBGE. O aparelho joga sozinho e o servidor refaz a partida (ADR-003), mas a tabela dos 5.571 municípios tem cerca de 200 KB e não precisa estar na função da Vercel.

## Decisão

1. **O desafio é só o código IBGE da resposta** (`{ resposta }`). Tudo o mais sai da tabela pública, que já está no aparelho.
2. **A tabela é um módulo JS gerado**, `municipios.gerado.js`, com `export default JSON.parse('…')`, em colunas e com os códigos em diferenças. O `Jogo.tsx` a carrega com `import()` de texto literal, num pedaço próprio com hash e cache longo. Foi escolhido no lugar de JSON para não mexer no `tsconfig.app.json` (arquivo comum).
3. **As regras do servidor não usam a tabela.** A jogada é `{ codigo }`; as regras só conferem que o código é plausível (7 dígitos, UF existente e dígito verificador do IBGE, com 9 exceções conhecidas), recusam palpite repetido e contam até 6. Um teste garante que o grafo de imports de `jogo.js` não inclui a tabela.
4. **As contas ficam só no aparelho**: haversine (raio 6.371 km, ao km) e rumo inicial em 8 setores de 45°. O servidor não as usa, então ponto flutuante não afeta o resultado.
5. **Fontes, todas do IBGE:** API de Localidades, Localidades do Brasil 2022 (sedes), Censo 2022 (população, com estimativa só para quem não tem Censo) e Municípios Defrontantes com o Mar 2024 (litoral). A tabela traz fonte, URL e data de coleta, e a tela cita as fontes.
6. **Litoral = defrontante com o mar** (279 municípios), não "zona costeira".
7. **O conjunto de respostas** é capitais ∪ 100 mil habitantes ou mais ∪ lista curada de turísticas (fama nacional, UNESCO ou parque nacional, com dois revisores). A mistura de regiões e o aviso de cidade pouco conhecida são conferidos pelo gancho.
8. **Nenhum arquivo comum muda**, e nenhuma dependência nova: os leitores de ZIP e DBF usam só `node:zlib`.

## Alternativas descartadas

- **Tabela no servidor para validar o município:** carrega 200 KB na função e não protege nada que o código plausível já não proteja.
- **JSON importado:** exigiria `resolveJsonModule` (arquivo comum) ou `with { type: 'json' }` nos scripts.
- **Zona costeira do Ministério do Meio Ambiente:** lista maior e menos intuitiva.

## Consequências

- O pedaço da tabela é baixado uma vez por quem abre o jogo e guardado por 1 ano; ele só muda de hash quando a tabela muda.
- A tabela precisa ser atualizada (`--atualizar-municipios`) antes de cada fila nova; a tela trata resposta fora da tabela.
- Um código com dígito verificador fora da regra, que o IBGE crie no futuro, faz o script de atualização parar até `EXCECOES_DV` ser atualizada.

## Pendência

Os termos de uso dos produtos do IBGE usados (API de Localidades, Localidades do Brasil 2022, Censo 2022 e Estimativas no SIDRA, Municípios Defrontantes com o Mar 2024) precisam ser conferidos pelo dev em `https://www.ibge.gov.br/acesso-informacao/institucional/termo-de-uso.html`: em 2026-12-05 o acesso automático a essa página foi recusado (403) e a conferência não foi feita. A citação da fonte está no arquivo gerado e nos créditos da tela.
