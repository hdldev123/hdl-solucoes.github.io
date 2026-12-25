# Monitoramento de erros (Sentry)

O site avisa o [Sentry](https://sentry.io) quando algo quebra. Só erros: sem gravação de tela, sem
rastreio de desempenho e sem estatística de visita. **Sem `SENTRY_DSN`, nada é enviado.**

| Parte | Quando avisa | Onde está |
|---|---|---|
| Navegador (home, Caderno, Jogos, painel) | Erro de JavaScript não tratado | `src/monitoramento/` |
| API (`api/`) | Falha inesperada (resposta 500) ou falha de serviço que a API contorna (Brevo, Blob, fila dos jogos) | `api/_lib/monitoramento.js` |
| Robôs do Caderno (GitHub Actions) | Rodada que termina com falha; o aviso leva o link da execução | `scripts/caderno/encerrar.mjs` |

Não avisam: erros esperados (`ErroHttp`: dado inválido, limite de tentativas), rede do visitante,
extensões do navegador, rodada de robô pulada de propósito, limite de uso do Gemini e recusas passageiras do
Instagram ou da voz natural. Rodada de robô em `dry_run` avisa com o ambiente `ensaio`.

**Limite:** o robô só avisa se chegar a rodar. Se o GitHub não disparar a execução, ou se ela parar
antes (`npm ci`, por exemplo), não há aviso.

## Antes de ativar (LGPD)

Só crie o `SENTRY_DSN` depois destes pontos, com quem cuida de LGPD na HDL. O navegador do visitante conversa
direto com o Sentry, que recebe o IP na conexão, em qualquer página do site.

- Citar o Sentry nos textos "Privacidade no jogo" (`src/jogos/diario`, `disco-de-ouro` e `primeiro-acorde`,
  em `textos.js`): recebe IP e dados técnicos do navegador, só quando há erro.
- Ter um aviso de privacidade que valha para o site inteiro. Hoje a home e o Caderno não têm.
- Definir base legal, prazo de retenção e transferência internacional, e aceitar o contrato de tratamento de
  dados (DPA) do Sentry.
- Escolher a região dos dados ao criar a organização: confira na hora se dá para mudar depois.

## Como ativar

1. No Sentry, crie a organização e um projeto do tipo **Browser JavaScript**. Um projeto só atende as três partes.
2. Em *Settings › Security & Privacy* do projeto, ligue **Prevent Storing of IP Addresses**.
3. Copie o DSN (*Settings › Client Keys*). Ele é um endereço público, não é senha.
4. Na Vercel, crie `SENTRY_DSN` (Production e, se quiser, Preview) e faça um novo deploy: o navegador recebe o DSN no build.
5. No GitHub, em *Settings › Secrets and variables › Actions › Variables*, crie `SENTRY_DSN` com o mesmo valor.
6. Teste: no site publicado, abra o console do navegador e rode
   `setTimeout(() => { throw new Error('Teste do Sentry') })`. O aviso chega em segundos.

## Variáveis de ambiente

| Variável | Onde | Uso |
|---|---|---|
| `SENTRY_DSN` | Vercel e variáveis do GitHub Actions | Liga o monitoramento |
| `SENTRY_AUTH_TOKEN` | Vercel, **secreta** | Opcional. Crie só em Production, com permissão apenas para enviar mapas. Com as duas abaixo, o build envia os mapas do código e a pilha de erros do navegador fica legível |
| `SENTRY_ORG`, `SENTRY_PROJECT` | Vercel | Identificadores (slugs) da organização e do projeto |

Os mapas são apagados do `dist` antes da publicação. Se o Sentry estiver fora do ar, o site é publicado
do mesmo jeito.

## Privacidade

O evento é refeito em `src/monitoramento/limpar.js` por **lista de permitidos**: saem tipo, mensagem limpa,
pilha, página (sem parâmetros), origem, ambiente e versão. Nunca saem cookies, cabeçalhos, corpo da
requisição, usuário nem parâmetros de endereço (os links da newsletter levam o e-mail no `?t=`). E-mails e
tokens na mensagem viram `[e-mail]` e `[token]`, e mensagens que repetem o conteúdo lido são cortadas. Campo novo no aviso precisa entrar nessa lista.

O navegador do visitante conversa direto com o Sentry, que por isso vê o IP na conexão; o aviso pede que ele
não seja guardado.

## Avisar em um ponto novo da API

```js
import { reportarErro } from '../_lib/monitoramento.js';

catch (e) {
  console.error('[parte] o que falhou:', e?.message);
  reportarErro(e, { origem: 'parte:rota' }); // sem await: não atrasa a resposta
}
```

Use `sigiloso: true` se a mensagem do erro puder ter dado pessoal: vão só o tipo, o código e a pilha.
A mesma falha gera no máximo um aviso a cada 10 minutos por instância.
