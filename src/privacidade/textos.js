// Aviso de privacidade do site (/privacidade/). Descreve só o que o código faz: ao mudar um dado, um
// prazo ou um serviço externo, mude aqui também e atualize a data.
export const ATUALIZADO_EM = '25 de dezembro de 2026';

export const INTRO = 'Este aviso explica quais dados o site da HDL Soluções usa, para quê e com quem eles são compartilhados. Vale para a página inicial, o Caderno HDL, a newsletter e os Jogos. Você pode ler tudo e jogar sem criar conta. Não usamos anúncios nem ferramentas de estatística de visitas.';

export const SECOES = [
  {
    titulo: 'Dados que usamos',
    itens: [
      ['Formulário de contato', 'A descrição e o e-mail que você escreve, para responder à sua mensagem. Eles chegam à nossa caixa de e-mail e ficam também na lista de contatos do Brevo.'],
      ['Newsletter', 'Seu e-mail, suas preferências (assuntos, relevância, resumo mensal e pausa), quantas vezes você marcou “Isso não me interessou” em cada assunto e a data do último envio, para mandar as notícias que combinam com você. A inscrição só vale depois que você confirma pelo link; antes disso, o Brevo recebe o e-mail só para enviar esse link.'],
      ['Comentários no Caderno', 'O nome e o texto que você escreve ficam públicos na notícia, com a data. Antes de publicar, um filtro automático e uma inteligência artificial (Google Gemini) procuram ofensas no texto. O nome não vai para a inteligência artificial. O Google pode usar o texto para melhorar os serviços dele, então não escreva dados pessoais no comentário.'],
      ['Curtidas e denúncias', 'Um código aleatório criado no seu navegador, para contar uma vez por pessoa. Nas denúncias, guardamos também uma versão embaralhada (hash) do seu IP.'],
      ['Jogos', 'Um código aleatório de sessão, no cookie hdl_jogos, e o que cada jogo precisa para funcionar. O detalhe está em “Privacidade no jogo”, dentro de cada um.'],
      ['Proteção contra abuso', 'Uma versão embaralhada (hash) do seu IP, para limitar tentativas repetidas.'],
      ['Aviso de erro', 'Quando algo falha em uma página ou no nosso servidor, um aviso técnico é enviado: a mensagem do erro, a parte do código e a página. Retiramos e-mails e códigos de acesso, e não mandamos o que você digita. Sem erro, nada é enviado.'],
    ],
  },
  {
    titulo: 'Com quem compartilhamos',
    texto: 'Estes serviços recebem dados para o site funcionar. Todo serviço que o seu navegador acessa direto recebe também o seu IP e dados técnicos do navegador. Alguns podem tratar os dados fora do Brasil.',
    itens: [
      ['Vercel', 'Hospeda o site e recebe a mensagem do formulário de contato para enviá-la.'],
      ['Upstash', 'Guarda comentários, curtidas e o andamento dos jogos.'],
      ['Brevo', 'Recebe o formulário de contato e entrega a mensagem na nossa caixa de e-mail, guarda a lista da newsletter e envia os e-mails.'],
      ['GitHub', 'Executa o envio da newsletter e, nesse momento, processa os e-mails dos assinantes.'],
      ['Google', 'Fornece as fontes do site, o reCAPTCHA (que confere se você não é um robô e carrega na página inicial) e o Gemini, que revisa os comentários.'],
      ['Cloudflare', 'O Turnstile confere, nos jogos, se você não é um robô.'],
      ['Deezer', 'Fornece as músicas e as capas dos jogos.'],
      ['Sites de notícias e Wikimedia', 'As imagens das notícias do Caderno vêm direto dos sites de origem. Não informamos a eles qual página você está lendo.'],
      ['Sentry', 'Recebe os avisos de erro. Pedimos que ele não guarde o seu IP.'],
    ],
  },
  {
    titulo: 'O que fica no seu aparelho',
    texto: 'O tema escolhido, uma cópia dos textos da página inicial, o tamanho da letra, o nome que você usou para comentar, o código e as marcas de curtidas e denúncias do Caderno e, nos jogos, seus resultados e preferências. O cookie dos jogos vale por 180 dias desde a última jogada ou voto. Limpar os dados do navegador apaga tudo isso.',
  },
  {
    titulo: 'Por quanto tempo guardamos',
    itens: [
      ['Contato e newsletter', 'Não há prazo automático. Ao cancelar a newsletter você deixa de receber, mas o e-mail continua no Brevo até você pedir a exclusão.'],
      ['“Isso não me interessou”', 'O registro de cada clique guarda uma versão embaralhada do seu e-mail por 400 dias. A contagem por assunto fica com o seu cadastro no Brevo, sem prazo automático.'],
      ['Comentários, curtidas e denúncias', 'Não há prazo automático. Cada notícia guarda os 500 comentários mais recentes.'],
      ['Limite de tentativas', 'A versão embaralhada do IP fica por até um dia.'],
      ['Jogos', 'De 2 a 180 dias, conforme o jogo.'],
    ],
  },
  {
    titulo: 'Seus direitos',
    texto: 'Pela Lei Geral de Proteção de Dados (LGPD), você pode saber se temos dados seus, ver, corrigir ou pedir para apagar esses dados, perguntar com quem foram compartilhados e voltar atrás em um consentimento. Também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).',
  },
];

export const CONTATO = 'Quem decide sobre o uso destes dados é a HDL Soluções. Para dúvidas ou pedidos, escreva para';
