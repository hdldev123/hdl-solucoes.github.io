# Posts do Instagram da HDL (@hdlsolucoes)

Cada tipo de post tem uma identidade própria (selo sólido com o nome da categoria no canto
superior esquerdo, na cor dela), para que dê para saber do que se trata só de
olhar o feed:

| Tipo | Fundo | Marca visual | Como é gerado |
| --- | --- | --- | --- |
| **Caderno HDL** (notícias) | creme | selo laranja "CADERNO HDL" no topo, foto da notícia na capa, cor da editoria no chip e nos números | automático, pelo workflow `caderno-instagram.yml` (ver `scripts/caderno/INSTAGRAM.md`) |
| **HDL** (Software Studio) | escuro | selo "SOFTWARE STUDIO" e destaques dourados `#E0A53A` | `npm run instagram:post` |
| **Serviços** | escuro | laranja `#F28C28` | idem |
| **Cases** | escuro | azul `#4C8DFF` | idem |
| **Números** | escuro | verde `#3DDC84` | idem |
| **Visão** | escuro | lilás `#B18CFF` | idem |
| **Bastidores** | escuro | coral `#FF7A59` | idem |
| **Produto HDL** | escuro | amarelo `#F5C542` | idem |

Editorias do Caderno (cor do chip "HARDWARE", "SEGURANÇA" etc.): IA laranja, Segurança
vermelho, Desenvolvimento azul, Nuvem & Infra petróleo, Hardware roxo, Mobile verde, Negócios &
Startups âmbar e Ciência & Espaço magenta. As cores ficam em `api/_lib/instagram-base.js`.

## Gerar um post de marca

1. Copie um exemplo de `scripts/instagram/exemplos/` (há um por categoria) e edite o texto.
   Os exemplos são modelos: troque os textos e, em **Números**, use só dados reais.
2. Gere os slides:

   ```bash
   npm run instagram:post -- caminho/do/post.json --saida=instagram-posts
   ```

3. Os JPEGs (1080x1350) saem em `instagram-posts/` (pasta ignorada pelo Git). Publique pelo app.

### Formato do JSON

```json
{
  "categoria": "cases",
  "rotulo": "Case · Nome do cliente",
  "slides": [
    { "tipo": "capa", "titulo": "Luz de *Minas.*", "texto": "Tecnologia a serviço das pessoas.", "botao": "Conheça o app", "imagem": "fotos/app.jpg" },
    { "tipo": "lista", "titulo": "O que *entregamos*", "itens": ["Item 1", "Item 2", "Item 3"] },
    { "tipo": "numero", "numero": "+40%", "titulo": "Mais *agilidade*", "texto": "De onde vem o número." },
    { "tipo": "cta", "titulo": "Vamos *conversar?*", "botao": "Link na bio" }
  ]
}
```

- `categoria`: `hdl`, `servicos`, `cases`, `numeros`, `visao`, `bastidores` ou `produto`.
- `rotulo` (opcional): troca o texto do topo (padrão: o nome da categoria).
- Tipos de slide: `capa`, `lista` (1 a 5 itens), `numero` e `cta`; até 10 slides.
- Trechos entre `*asteriscos*` saem na cor da categoria. Sem asteriscos, a última palavra.
- `imagem` (opcional, em `capa`, `lista` e `cta`): JPEG ou PNG, caminho relativo ao JSON ou URL.
  A foto ocupa a metade de baixo do slide, fundida com o fundo escuro. WebP não é suportado.
- O texto usa a fonte Inter (subset latino): emojis e setas como → são removidos. Use `›`.

## Capas dos Destaques do perfil

As capas dos Destaques (IA, Segurança, Hardware, Espaço, Games, Reels, Newsletter e Sobre a HDL) são
círculos coloridos com um ícone, sobre fundo creme (JPEG 1080x1920). Todo o conteúdo fica no centro, porque o Instagram corta a capa em círculo.

```bash
node scripts/instagram/capas-destaques.mjs --saida=capas-destaques
```

Para subir, no app: perfil › Novo destaque (ou abrir o destaque › Editar) › Editar capa › escolher a
imagem `<id>.jpg` da galeria. O nome do destaque aparece abaixo do círculo, por isso não vai na imagem.
