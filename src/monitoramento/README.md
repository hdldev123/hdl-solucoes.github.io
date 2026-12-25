# Monitoramento de erros (Sentry)

O site avisa o [Sentry](https://sentry.io) quando algo quebra. Só erros: sem gravação de tela, sem
rastreio de desempenho e sem estatística de visita. **Sem `SENTRY_DSN`, nada é enviado.**

| Parte | Quando avisa | Onde está |
|---|---|---|
| Navegador (home, Caderno, Jogos, painel) | Erro de JavaScript; função da API que caiu ou estourou o tempo; imagem, estilo ou código do site que não existe; formulário de contato que não foi enviado | `navegador.js` |
| API (`api/`) | Falha inesperada, serviço fora do ar ou variável de ambiente ausente | `api/_lib/monitoramento.js` |
| Robôs do Caderno (GitHub Actions) | Rodada que falha ou termina com ressalva, com o motivo e as últimas linhas do log | `scripts/caderno/encerrar.mjs` |

**Nível:** `error` é algo que não funcionou; `warning` é algo que o site contornou (voz natural, revisão por IA,
trecho do Deezer) ou uma ressalva do robô.

Não avisam: dado inválido, limite de tentativas, página que não existe, internet do visitante (só o formulário de
contato avisa, como alerta), extensões do
navegador, rodada de robô pulada de propósito e as páginas estáticas do app Luz de Minas (`public/rotaluzdeminas/`).
Rodada de robô em `dry_run` avisa com o ambiente `ensaio`.

**Limites:** até 5 avisos por página aberta; na API, a mesma falha avisa a cada 10 minutos (alerta, a cada hora) por
instância. O robô só avisa se chegar a rodar: se o GitHub não disparar a execução, ou se ela parar antes
(`npm ci`, por exemplo), não há aviso.

## Como ler um aviso

O texto é escrito em `avisos.js`. A tela do Sentry continua em inglês; o conteúdo do aviso vem em português:

- **Título:** `[Site]`, `[API]` ou `[Robô]` e o lugar. Ex.: `[Robô] Envio da newsletter`.
- **Mensagem:** o que houve, com a mensagem técnica original entre parênteses quando ela foi traduzida.
- **Resumo:** o que aconteceu, onde, impacto, o que fazer e a mensagem original.
- **Últimas linhas do log:** só nos robôs.

Etiquetas para filtrar: `parte` (`navegador`, `api`, `robos`), `area`, `pagina`, `origem`, `status`, `tipo_tecnico` e
`execucao` (link do log no GitHub). Ex.: `parte:navegador area:Jogos`.

Origem nova? Dê um nome e um impacto a ela em `LUGARES`. Mensagem comum ainda em inglês? Inclua em `TRADUCOES`.

## Privacidade (LGPD)

O aviso de privacidade do site (`/privacidade/`, texto em `src/privacidade/textos.js`) e os textos "Privacidade no
jogo" citam o Sentry. Eles descrevem o que o código faz e ainda precisam de validação jurídica. Faltam definir:
encarregado de dados, base legal, prazos de guarda e transferência internacional, além de aceitar o contrato de
tratamento de dados (DPA) do Sentry.

## Como ativar

1. No Sentry, crie a organização e um projeto do tipo **Browser JavaScript**. Um projeto só atende as três partes.
2. Em *Settings › Security & Privacy* do projeto, ligue **Prevent Storing of IP Addresses**.
3. Copie o DSN (*Settings › Client Keys*). Ele é um endereço público, não é senha.
4. Na Vercel, crie `SENTRY_DSN` (Production e, se quiser, Preview) e faça um novo deploy: o navegador recebe o DSN no build.
5. No GitHub, em *Settings › Secrets and variables › Actions*, crie (em Variables ou em Secrets) `SENTRY_DSN` com o mesmo valor.
6. Teste: no site publicado, abra o console do navegador e rode
   `setTimeout(() => { throw new Error('Teste do Sentry') })`. O aviso chega em segundos.

## Variáveis de ambiente

| Variável | Onde | Uso |
|---|---|---|
| `SENTRY_DSN` | Vercel e GitHub Actions | Liga o monitoramento |
| `SENTRY_AUTH_TOKEN` | Vercel, **secreta** | Opcional. Crie só em Production, com permissão apenas para enviar mapas. Com as duas abaixo, o build envia os mapas do código e a pilha de erros do navegador fica legível |
| `SENTRY_ORG`, `SENTRY_PROJECT` | Vercel | Identificadores (slugs) da organização e do projeto |

Os mapas são apagados do `dist` antes da publicação. Se o Sentry estiver fora do ar, o site é publicado
do mesmo jeito.

## O que sai no aviso

O evento do SDK é refeito em `limpar.js` por **lista de permitidos**: tipo, mensagem limpa, pilha, página (sem
parâmetros), etiquetas, ambiente e versão. Nunca saem cookies, cabeçalhos, corpo da requisição, usuário nem
parâmetros de endereço (os links da newsletter levam o e-mail no `?t=`). E-mails e tokens viram `[e-mail]` e
`[token]`, e mensagens que repetem o conteúdo lido são cortadas. O log dos robôs passa pela mesma limpeza e perde
o valor das variáveis secretas. Campo novo do SDK precisa entrar nessa lista.

O navegador do visitante conversa direto com o Sentry, que por isso vê o IP na conexão; o aviso pede que ele
não seja guardado.

## Avisar em um ponto novo

```js
import { reportarErro } from '../_lib/monitoramento.js';

catch (e) {
  console.error('[parte] o que falhou:', e?.message);
  reportarErro(e, { origem: 'parte:rota' }); // sem await: não atrasa a resposta
}
```

Use `sigiloso: true` se a mensagem do erro puder ter dado pessoal: vão só o tipo, o código e a pilha. Use
`nivel: 'warning'` se o site contornou a falha.

No navegador, para uma falha que a tela já tratou:

```js
import { avisar } from '../monitoramento/navegador.js';

avisar('A mensagem do formulário de contato não foi enviada.', { origem: 'contato' });
```

Nos robôs, basta escrever `ERRO: …` (falhou) ou `AVISO: …` (contornou) no console.
