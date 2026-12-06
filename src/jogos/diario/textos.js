// @ts-check
// Textos comuns da interface dos jogos diários (docs/jogos/diario/PLANO.md, seção 5). Os textos de cada jogo ficam na pasta dele.

export const TEXTOS = {
  geral: {
    eyebrow: 'Desafio do dia',
    verJogos: 'Ver outros jogos',
    tentarDeNovo: 'Tentar de novo',
    carregando: 'Carregando o desafio de hoje…',
    titulo: (/** @type {string} */ jogo, /** @type {number} */ n) => `${jogo} #${n}`,
  },
  comoJogar: { titulo: 'Como jogar' },
  ensaio: {
    selo: 'Ensaio',
    aviso: 'Este é um desafio de ensaio, só para testar o jogo. Ele não é o desafio de verdade.',
    filaReal: {
      ok: (/** @type {number | null} */ dias) => (dias ? `Fila real pronta, com ${dias} dias.` : 'Fila real pronta.'),
      sem_chave: 'Fila real: falta a chave neste ambiente.',
      invalida: 'Fila real: o arquivo não passou na conferência.',
      ausente: 'Fila real: ainda não foi gerada.',
    },
  },
  erros: {
    desafio: 'Não deu para carregar o desafio de hoje.',
    limite: 'Muitas tentativas seguidas. Espere um pouco e tente de novo.',
    rede: 'Sem conexão. Seu resultado ficou guardado neste aparelho.',
    generico: 'Algo deu errado. Tente de novo.',
    indisponivel: 'O servidor está indisponível agora. Seu resultado ficou guardado neste aparelho.',
    verificacao: 'Não deu para confirmar. Tente de novo.',
    invalido: 'Não conseguimos conferir este resultado, então ele não entrou na contagem.',
    diaPassou: 'O dia desta partida já passou, então o resultado não entrou na contagem.',
    comunidade: 'Não deu para carregar o gráfico da comunidade.',
  },
  verificacao: {
    titulo: 'Só uma confirmação',
    texto: 'Para registrar seu resultado, confirme que você não é um robô.',
  },
  envio: {
    enviando: 'Enviando seu resultado…',
    enviado: 'Resultado enviado.',
    repetido: 'O resultado deste dia já tinha sido contado.',
    pendente: 'Seu resultado está guardado neste aparelho e será enviado quando você abrir o jogo de novo.',
    enviarAgora: 'Enviar agora',
  },
  semDesafio: {
    antesDoInicio: (/** @type {string | null} */ data) => (data ? `Estreia em ${data}.` : 'Em breve.'),
    filaEncerrada: 'Sem desafio hoje. Volte amanhã.',
    indisponivel: 'O desafio de hoje não está disponível. Tente mais tarde.',
    pausado: 'Este jogo está em pausa. Volte mais tarde.',
  },
  fim: {
    comunidade: 'O que a comunidade fez hoje',
    voce: 'você',
    pessoas: (/** @type {number} */ n) => (n === 1 ? '1 pessoa' : `${n.toLocaleString('pt-BR')} pessoas`),
    jogaramHoje: (/** @type {number} */ n) => (n === 1 ? '1 pessoa jogou hoje' : `${n.toLocaleString('pt-BR')} pessoas jogaram hoje`),
    carregandoComunidade: 'Carregando o gráfico da comunidade…',
    aguardandoEnvio: 'O gráfico da comunidade aparece depois que o resultado for enviado.',
    percentil: (/** @type {number} */ p) => `Seu resultado foi melhor que o de ${p}% das pessoas.`,
    compartilhar: 'Compartilhar resultado',
    copiar: 'Copiar',
    compartilhado: 'Resultado compartilhado.',
    copiado: 'Resultado copiado.',
    compartilharFalhou: 'Não deu para compartilhar. Tente copiar.',
    proximo: 'Próximo desafio em',
    proximoLeitor: 'Próximo desafio à meia-noite, horário de Brasília',
  },
  sequencia: {
    titulo: 'Sua sequência',
    atual: 'Sequência atual',
    melhor: 'Melhor sequência',
    jogados: 'Dias jogados',
  },
  creditos: {
    privacidade: 'Privacidade no jogo',
    textoPrivacidade: [
      'Não pedimos nome, e-mail nem login. A partida de hoje fica só neste aparelho: o que você jogou, o seu histórico e a sequência. Limpar os dados do navegador apaga tudo isso.',
      'Ao terminar, o servidor recebe as jogadas da partida e calcula o resultado; as jogadas não são guardadas. O gráfico da comunidade soma quantas pessoas tiveram cada resultado, sem identificar ninguém.',
      'Para contar o resultado uma vez por dia, um cookie (hdl_jogos, o mesmo dos outros jogos do site) guarda um código aleatório da sua sessão por 180 dias e se renova a cada envio. O servidor guarda por 2 dias só a marca de que essa sessão já mandou o resultado do dia, e a contagem da comunidade é guardada sem a sessão. Para conter abusos, o servidor também conta as tentativas por sessão e por IP, só na memória, por alguns minutos.',
      'Quando o servidor ainda não conhece a sua sessão, o Cloudflare Turnstile confere que você não é um robô ao final da partida; para isso, o Cloudflare recebe seu IP e dados técnicos do navegador.',
    ],
    controlador: 'Quem trata estes dados é a HDL Soluções. Para dúvidas ou pedidos sobre os seus dados, use a',
    linkContato: 'seção Contato do site',
  },
};
