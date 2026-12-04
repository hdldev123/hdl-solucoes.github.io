// Esquema de conteúdo do CMS da HDL (inspirado na Field API do Drupal).
//
// Cada SEÇÃO equivale a um "bloco"/"tipo de conteúdo" do Drupal: tem um id estável,
// um grupo do menu administrativo e uma lista de CAMPOS tipados. O painel monta os
// formulários a partir daqui e a API valida tudo contra este mesmo arquivo, então
// adicionar um campo novo é: declarar aqui + usar no site. Nada mais.
//
// Este arquivo é compartilhado por src/ (site e painel) e api/ (validação). Mantenha-o
// puro: sem React, sem Node, sem efeitos colaterais.
//
// Tipos de campo:
//   texto       linha única (max)
//   textoLongo  várias linhas (max); quebras de linha viram <br /> no site
//   booleano    liga/desliga
//   selecao     uma das `opcoes` ([{ valor, rotulo }])
//   link        URL relativa ("/..."), âncora ("#..."), https:// ou mailto:
//   email       endereço de e-mail
//   imagem      URL https:// (ou caminho "/...") de uma imagem; vazio = usar a padrão
//   listaTexto  lista de textos curtos (maxItens, max por item)
//   lista       lista de itens com `campos` próprios (minItens, maxItens, rotuloItem)
//
// `vinculados` (opcional): campos de OUTRA seção que também aparecem no editor desta, para editar
// no lugar onde a pessoa procura (ex.: o e-mail de contato dentro de "Contato"). O valor continua
// num lugar só. Marcadores como {email} podem ser usados em textos e links (ver src/cms/tokens.js).

export const VERSAO_ESQUEMA = 1;

// Ícones do lucide-react liberados para escolha no painel. O site mapeia nome -> componente.
export const ICONES = [
  'Smartphone', 'Wind', 'Map', 'Utensils', 'Code2', 'Briefcase', 'BookOpen', 'Mail',
  'Globe', 'Shield', 'Database', 'Cpu', 'Rocket', 'Users', 'Layers', 'Zap', 'Heart',
  'Cloud', 'BarChart3', 'ShoppingCart', 'Truck', 'Stethoscope', 'GraduationCap', 'Leaf',
];

const OPCOES_ICONE = ICONES.map((valor) => ({ valor, rotulo: valor }));

export const OPCOES_VISUAL = [
  { valor: 'mobile', rotulo: 'Mockup financeiro (imagem padrão)' },
  { valor: 'breathe', rotulo: 'Animação de respiração' },
  { valor: 'routes', rotulo: 'Mapa de rotas (imagem padrão)' },
  { valor: 'food', rotulo: 'Cartão de cardápio' },
  { valor: 'imagem', rotulo: 'Imagem personalizada (campo Imagem)' },
];

export const GRUPOS = [
  { id: 'conteudo', rotulo: 'Conteúdo da página inicial', descricao: 'Textos, listas e chamadas de cada seção da home.' },
  { id: 'estrutura', rotulo: 'Estrutura', descricao: 'Menu principal, aviso global e janelas (modais).' },
  { id: 'configuracao', rotulo: 'Configuração', descricao: 'Informações do site, SEO e modo de manutenção.' },
];

const visivel = { chave: 'visivel', rotulo: 'Exibir esta seção no site', tipo: 'booleano' };
const eyebrow = (max = 80) => ({ chave: 'eyebrow', rotulo: 'Chamada (texto pequeno acima do título)', tipo: 'texto', max });

export const SECOES = [
  /* ---------------- Configuração ---------------- */
  {
    id: 'site',
    grupo: 'configuracao',
    rotulo: 'Informações do site',
    descricao: 'Nome, título da aba, descrição para buscadores e contato principal.',
    campos: [
      { chave: 'nome', rotulo: 'Nome do site', tipo: 'texto', max: 80, obrigatorio: true },
      { chave: 'tituloAba', rotulo: 'Título da aba do navegador', tipo: 'texto', max: 120, obrigatorio: true },
      { chave: 'descricaoMeta', rotulo: 'Descrição para buscadores (meta description)', tipo: 'textoLongo', max: 300, ajuda: 'Até ~160 caracteres aparecem no Google.' },
      {
        chave: 'emailContato', rotulo: 'E-mail de contato (usado em todo o site)', tipo: 'email', obrigatorio: true,
        ajuda: 'Aparece no Contato, na janela "Fale com a HDL", em "Trabalhe com a gente", na manutenção e em todo texto ou link com {email}.',
      },
      { chave: 'fraseRodape', rotulo: 'Frase do rodapé', tipo: 'texto', max: 160 },
    ],
  },
  {
    id: 'manutencao',
    grupo: 'configuracao',
    rotulo: 'Modo de manutenção',
    descricao: 'Troca a página inicial por um aviso. O Caderno e o painel continuam no ar.',
    campos: [
      { chave: 'ativo', rotulo: 'Ativar modo de manutenção', tipo: 'booleano' },
      { chave: 'titulo', rotulo: 'Título', tipo: 'texto', max: 120 },
      { chave: 'mensagem', rotulo: 'Mensagem', tipo: 'textoLongo', max: 600, ajuda: 'Escreva {email} para usar o e-mail de contato do site.' },
    ],
    vinculados: [{ secao: 'site', chave: 'emailContato' }],
  },

  /* ---------------- Estrutura ---------------- */
  {
    id: 'menu',
    grupo: 'estrutura',
    rotulo: 'Menu principal',
    descricao: 'Links do cabeçalho, na ordem em que aparecem.',
    campos: [
      {
        chave: 'itens', rotulo: 'Links', tipo: 'lista', rotuloItem: 'Link', maxItens: 8,
        campos: [
          { chave: 'rotulo', rotulo: 'Texto', tipo: 'texto', max: 40, obrigatorio: true },
          { chave: 'href', rotulo: 'Destino', tipo: 'link', obrigatorio: true, ajuda: 'Ex.: #projetos, /caderno/ ou https://…' },
        ],
      },
    ],
  },
  {
    id: 'avisoGlobal',
    grupo: 'estrutura',
    rotulo: 'Aviso global',
    descricao: 'Faixa exibida no topo da página inicial (comunicados, instabilidades, novidades).',
    campos: [
      { chave: 'ativo', rotulo: 'Exibir aviso', tipo: 'booleano' },
      {
        chave: 'tom', rotulo: 'Tom', tipo: 'selecao',
        opcoes: [{ valor: 'info', rotulo: 'Informativo' }, { valor: 'alerta', rotulo: 'Alerta' }],
      },
      { chave: 'texto', rotulo: 'Texto', tipo: 'texto', max: 200 },
      { chave: 'rotuloLink', rotulo: 'Texto do link (opcional)', tipo: 'texto', max: 40 },
      { chave: 'link', rotulo: 'Destino do link (opcional)', tipo: 'link' },
    ],
  },
  {
    id: 'modalContato',
    grupo: 'estrutura',
    rotulo: 'Janela "Fale com a HDL"',
    descricao: 'Textos da janela do formulário de contato.',
    campos: [
      { chave: 'kicker', rotulo: 'Chamada', tipo: 'texto', max: 60 },
      { chave: 'titulo', rotulo: 'Título', tipo: 'texto', max: 120, obrigatorio: true },
      { chave: 'texto', rotulo: 'Texto', tipo: 'textoLongo', max: 300 },
      { chave: 'tituloFormulario', rotulo: 'Título do formulário', tipo: 'texto', max: 60 },
      { chave: 'textoFormulario', rotulo: 'Texto do formulário', tipo: 'texto', max: 200 },
    ],
    vinculados: [{ secao: 'site', chave: 'emailContato' }],
  },
  {
    id: 'suporte',
    grupo: 'estrutura',
    rotulo: 'Janela de suporte (Rota Luz de Minas)',
    descricao: 'Aberta pelos botões de ação do tipo "Suporte" nos projetos.',
    campos: [
      { chave: 'kicker', rotulo: 'Chamada', tipo: 'texto', max: 60 },
      { chave: 'titulo', rotulo: 'Título', tipo: 'texto', max: 120, obrigatorio: true },
      { chave: 'texto', rotulo: 'Texto', tipo: 'textoLongo', max: 300 },
      {
        chave: 'links', rotulo: 'Itens de suporte', tipo: 'lista', rotuloItem: 'Item', maxItens: 8,
        campos: [
          { chave: 'rotulo', rotulo: 'Título', tipo: 'texto', max: 60, obrigatorio: true },
          { chave: 'descricao', rotulo: 'Descrição', tipo: 'textoLongo', max: 240 },
          { chave: 'href', rotulo: 'Link (vazio = só informativo)', tipo: 'link' },
        ],
      },
    ],
  },

  /* ---------------- Conteúdo da home ---------------- */
  {
    id: 'hero',
    grupo: 'conteudo',
    rotulo: 'Destaque principal (hero)',
    descricao: 'Primeira dobra da página.',
    campos: [
      eyebrow(),
      { chave: 'titulo', rotulo: 'Título', tipo: 'textoLongo', max: 160, obrigatorio: true },
      { chave: 'texto', rotulo: 'Texto', tipo: 'textoLongo', max: 400 },
      { chave: 'ctaPrimarioRotulo', rotulo: 'Botão principal: texto', tipo: 'texto', max: 40 },
      { chave: 'ctaPrimarioHref', rotulo: 'Botão principal: destino', tipo: 'link' },
      { chave: 'ctaSecundarioRotulo', rotulo: 'Link secundário: texto', tipo: 'texto', max: 40 },
      { chave: 'ctaSecundarioHref', rotulo: 'Link secundário: destino', tipo: 'link', ajuda: 'Ex.: mailto:{email}?subject=Oi. Escreva {email} para usar o e-mail de contato do site.' },
      { chave: 'cardRotulo', rotulo: 'Cartão: etiqueta', tipo: 'texto', max: 40 },
      { chave: 'cardLinha', rotulo: 'Cartão: linha de apoio', tipo: 'texto', max: 40 },
      { chave: 'cardTitulo', rotulo: 'Cartão: título', tipo: 'textoLongo', max: 60 },
      { chave: 'cardEtapas', rotulo: 'Cartão: etapas', tipo: 'listaTexto', max: 20, maxItens: 4 },
      { chave: 'seloTitulo', rotulo: 'Selo: título', tipo: 'texto', max: 12 },
      { chave: 'seloSubtitulo', rotulo: 'Selo: subtítulo', tipo: 'texto', max: 60 },
    ],
  },
  {
    id: 'valor',
    grupo: 'conteudo',
    rotulo: 'O que isso significa para você',
    descricao: 'Proposta de valor em cartões numerados.',
    campos: [
      visivel,
      eyebrow(),
      { chave: 'titulo', rotulo: 'Título', tipo: 'textoLongo', max: 160, obrigatorio: true },
      { chave: 'texto', rotulo: 'Texto', tipo: 'textoLongo', max: 400 },
      {
        chave: 'itens', rotulo: 'Cartões', tipo: 'lista', rotuloItem: 'Cartão', maxItens: 8,
        campos: [
          { chave: 'titulo', rotulo: 'Título', tipo: 'texto', max: 60, obrigatorio: true },
          { chave: 'texto', rotulo: 'Texto', tipo: 'textoLongo', max: 240 },
        ],
      },
    ],
  },
  {
    id: 'projetos',
    grupo: 'conteudo',
    rotulo: 'Projetos',
    descricao: 'Portfólio de produtos. A ordem da lista é a ordem no site.',
    campos: [
      visivel,
      eyebrow(),
      { chave: 'titulo', rotulo: 'Título', tipo: 'texto', max: 120, obrigatorio: true },
      { chave: 'texto', rotulo: 'Texto', tipo: 'textoLongo', max: 400 },
      { chave: 'aviso', rotulo: 'Aviso acima dos projetos (vazio = oculto)', tipo: 'texto', max: 200 },
      {
        chave: 'itens', rotulo: 'Projetos', tipo: 'lista', rotuloItem: 'Projeto', maxItens: 12,
        campos: [
          { chave: 'nome', rotulo: 'Nome', tipo: 'texto', max: 60, obrigatorio: true },
          { chave: 'descricao', rotulo: 'Descrição', tipo: 'textoLongo', max: 300 },
          { chave: 'status', rotulo: 'Plataforma / status', tipo: 'texto', max: 40 },
          { chave: 'icone', rotulo: 'Ícone', tipo: 'selecao', opcoes: OPCOES_ICONE },
          { chave: 'visual', rotulo: 'Visual do cartão', tipo: 'selecao', opcoes: OPCOES_VISUAL },
          { chave: 'imagem', rotulo: 'Imagem (usada no visual "Imagem personalizada")', tipo: 'imagem' },
          { chave: 'textoSemAcoes', rotulo: 'Texto quando não há botões', tipo: 'texto', max: 60 },
          {
            chave: 'acoes', rotulo: 'Botões', tipo: 'lista', rotuloItem: 'Botão', maxItens: 3,
            campos: [
              { chave: 'rotulo', rotulo: 'Texto', tipo: 'texto', max: 40, obrigatorio: true },
              {
                chave: 'tipo', rotulo: 'Ação', tipo: 'selecao',
                opcoes: [{ valor: 'link', rotulo: 'Abrir link' }, { valor: 'suporte', rotulo: 'Abrir janela de suporte' }],
              },
              { chave: 'href', rotulo: 'Destino (para "Abrir link")', tipo: 'link' },
              {
                chave: 'variante', rotulo: 'Estilo', tipo: 'selecao',
                opcoes: [{ valor: 'primary', rotulo: 'Principal' }, { valor: 'secondary', rotulo: 'Secundário' }],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'processo',
    grupo: 'conteudo',
    rotulo: 'Como fazemos',
    descricao: 'Etapas do processo de trabalho.',
    campos: [
      visivel,
      eyebrow(),
      { chave: 'titulo', rotulo: 'Título', tipo: 'textoLongo', max: 120, obrigatorio: true },
      { chave: 'texto', rotulo: 'Texto', tipo: 'textoLongo', max: 400 },
      {
        chave: 'passos', rotulo: 'Etapas', tipo: 'lista', rotuloItem: 'Etapa', maxItens: 8,
        campos: [
          { chave: 'titulo', rotulo: 'Título', tipo: 'texto', max: 40, obrigatorio: true },
          { chave: 'texto', rotulo: 'Texto', tipo: 'texto', max: 160 },
        ],
      },
    ],
  },
  {
    id: 'sobre',
    grupo: 'conteudo',
    rotulo: 'Quem somos',
    descricao: 'Apresentação da equipe.',
    campos: [
      visivel,
      eyebrow(),
      { chave: 'titulo', rotulo: 'Título', tipo: 'textoLongo', max: 160, obrigatorio: true },
      { chave: 'paragrafos', rotulo: 'Parágrafos', tipo: 'listaTexto', max: 800, maxItens: 6, multilinha: true },
      { chave: 'destaques', rotulo: 'Destaques (etiquetas)', tipo: 'listaTexto', max: 40, maxItens: 6 },
    ],
  },
  {
    id: 'caderno',
    grupo: 'conteudo',
    rotulo: 'Chamada do Caderno',
    descricao: 'Bloco com as últimas notícias do Caderno e a newsletter.',
    campos: [
      visivel,
      eyebrow(),
      { chave: 'titulo', rotulo: 'Título', tipo: 'texto', max: 120, obrigatorio: true },
      { chave: 'rotuloAtualizacao', rotulo: 'Etiqueta de atualização', tipo: 'texto', max: 40 },
      { chave: 'rotuloLink', rotulo: 'Texto do link', tipo: 'texto', max: 40 },
    ],
  },
  {
    id: 'vagas',
    grupo: 'conteudo',
    rotulo: 'Trabalhe com a gente',
    descricao: 'Chamada de vagas.',
    campos: [
      visivel,
      eyebrow(),
      { chave: 'titulo', rotulo: 'Título', tipo: 'texto', max: 120, obrigatorio: true },
      { chave: 'rotuloBotao', rotulo: 'Texto do botão', tipo: 'texto', max: 40 },
      { chave: 'emailAssunto', rotulo: 'Assunto do e-mail', tipo: 'texto', max: 80 },
    ],
    vinculados: [{ secao: 'site', chave: 'emailContato' }],
  },
  {
    id: 'contato',
    grupo: 'conteudo',
    rotulo: 'Contato',
    descricao: 'Chamada final para contato.',
    campos: [
      visivel,
      { chave: 'kicker', rotulo: 'Chamada', tipo: 'texto', max: 80 },
      { chave: 'titulo', rotulo: 'Título', tipo: 'texto', max: 120, obrigatorio: true },
      { chave: 'texto', rotulo: 'Texto', tipo: 'textoLongo', max: 300 },
      { chave: 'rotuloBotao', rotulo: 'Texto do botão', tipo: 'texto', max: 40 },
      { chave: 'emailAssunto', rotulo: 'Assunto do e-mail', tipo: 'texto', max: 80 },
    ],
    vinculados: [{ secao: 'site', chave: 'emailContato' }],
  },
];

export const SECOES_POR_ID = Object.fromEntries(SECOES.map((s) => [s.id, s]));

// Conteúdo padrão = o conteúdo que estava fixo no código antes do CMS. É usado quando a API
// está fora do ar e para preencher campos novos que ainda não foram salvos no CMS.
export const PADRAO = {
  site: {
    nome: 'HDL Soluções',
    tituloAba: 'HDL Soluções | Produtos digitais que funcionam',
    descricaoMeta: 'A HDL cria produtos digitais web e mobile, da estratégia ao software em operação.',
    emailContato: 'suportehdlsolucoes@hdlsolucoes.dev.br',
    fraseRodape: 'Produtos digitais pensados para funcionar.',
  },
  manutencao: {
    ativo: false,
    titulo: 'Voltamos em instantes',
    mensagem: 'Estamos fazendo uma manutenção programada. Enquanto isso, fale com a gente pelo e-mail {email}.',
  },
  menu: {
    itens: [
      { rotulo: 'Projetos', href: '#projetos' },
      { rotulo: 'Como fazemos', href: '#processo' },
      { rotulo: 'Quem somos', href: '#sobre' },
      { rotulo: 'Caderno', href: '/caderno/' },
      { rotulo: 'Vagas', href: '#vagas' },
      { rotulo: 'Jogos', href: '/jogos/' },
    ],
  },
  avisoGlobal: { ativo: false, tom: 'info', texto: '', rotuloLink: '', link: '' },
  modalContato: {
    kicker: 'Fale com a HDL',
    titulo: 'Vamos entender o seu projeto.',
    texto: 'Preencha o formulário para deixarmos o retorno no seu melhor e-mail.',
    tituloFormulario: 'Fale com a HDL',
    textoFormulario: 'Conte-nos sobre sua ideia e entraremos em contato em breve.',
  },
  suporte: {
    kicker: 'Rota Luz de Minas',
    titulo: 'Suporte e páginas públicas do produto.',
    texto: 'Escolha abaixo a página que deseja abrir no domínio oficial da HDL Soluções.',
    links: [
      {
        rotulo: 'Resetar senha',
        descricao: 'Recuperação de acesso para usuários do aplicativo. Solicite o link de alteração de senha pelo aplicativo.',
        href: '',
      },
      {
        rotulo: 'Exclusão de conta',
        descricao: 'Solicitação pública de remoção de conta e dados do produto.',
        href: '/rotaluzdeminas/exclusao-conta/',
      },
      {
        rotulo: 'Política de privacidade',
        descricao: 'Como os dados pessoais são tratados no Rota Luz de Minas.',
        href: '/rotaluzdeminas/politica-privacidade/',
      },
    ],
  },
  hero: {
    eyebrow: 'Software que chega ao mundo real',
    titulo: 'Produtos digitais claros, úteis e prontos para rodar.',
    texto: 'A HDL transforma problemas de negócio em experiências web e mobile, da primeira decisão ao produto em operação.',
    ctaPrimarioRotulo: 'Ver projetos',
    ctaPrimarioHref: '#projetos',
    ctaSecundarioRotulo: 'Tenho uma ideia',
    ctaSecundarioHref: 'mailto:{email}?subject=Quero%20conversar%20com%20a%20HDL',
    cardRotulo: 'produto em operação',
    cardLinha: 'Ideia validada',
    cardTitulo: 'Produto\nentregue.',
    cardEtapas: ['Estratégia', 'Design', 'Código'],
    seloTitulo: 'HDL',
    seloSubtitulo: 'pensar · construir · evoluir',
  },
  valor: {
    visivel: true,
    eyebrow: 'O que isso significa para você',
    titulo: 'Capacidade completa para colocar uma boa ideia em movimento.',
    texto: 'Você não contrata apenas código. A HDL conecta visão de negócio, experiência e engenharia para entregar algo que as pessoas consigam usar.',
    itens: [
      { titulo: 'Produtos reais', texto: 'Software pensado para ser usado, medido e evoluído, não apenas apresentado.' },
      { titulo: 'Web + mobile', texto: 'Experiências consistentes no navegador e no bolso de quem usa.' },
      { titulo: 'Do escopo à evolução', texto: 'Estratégia, design, código, publicação e melhoria contínua no mesmo fluxo.' },
      { titulo: 'Time próximo', texto: 'Contato direto com quem decide e constrói, sem ruído entre você e a entrega.' },
    ],
  },
  projetos: {
    visivel: true,
    eyebrow: 'Projetos selecionados',
    titulo: 'O trabalho fala primeiro.',
    texto: 'Produtos criados para contextos diferentes, com a mesma atenção ao que precisa funcionar de verdade.',
    aviso: 'Nomes, textos e acessos abaixo são provisórios e aguardam validação da equipe.',
    itens: [
      {
        nome: 'Minha Gestão Financeira',
        descricao: 'Receitas, despesas e objetivos financeiros organizados em uma experiência simples de acompanhar.',
        status: 'Web + mobile',
        icone: 'Smartphone',
        visual: 'mobile',
        imagem: '',
        textoSemAcoes: 'Acesso em validação',
        acoes: [],
      },
      {
        nome: 'Respire',
        descricao: 'Meditação e exercícios respiratórios com a técnica 4-7-8 para alívio rápido da ansiedade e relaxamento.',
        status: 'App mobile',
        icone: 'Wind',
        visual: 'breathe',
        imagem: '',
        textoSemAcoes: 'Acesso em validação',
        acoes: [],
      },
      {
        nome: 'Rota Luz de Minas',
        descricao: 'Rotas e pontos de atendimento organizados para apoiar decisões em campo.',
        status: 'App mobile',
        icone: 'Map',
        visual: 'routes',
        imagem: '',
        textoSemAcoes: 'Acesso em validação',
        acoes: [
          { rotulo: 'Ver produto', tipo: 'link', href: 'https://rotaluzdeminas.vercel.app/', variante: 'primary' },
          { rotulo: 'Precisando de suporte?', tipo: 'suporte', href: '', variante: 'secondary' },
        ],
      },
      {
        nome: 'Rangô',
        descricao: 'Gestão completa para fábrica de salgados com pedidos via WhatsApp, IA de negócios e logística inteligente.',
        status: 'Web + WhatsApp',
        icone: 'Utensils',
        visual: 'food',
        imagem: '',
        textoSemAcoes: 'Acesso em validação',
        acoes: [],
      },
    ],
  },
  processo: {
    visivel: true,
    eyebrow: 'Como fazemos',
    titulo: 'Menos cerimônia.\nMais produto.',
    texto: 'Entramos no problema, priorizamos o essencial e construímos em ciclos curtos, com decisões visíveis do início ao pós-lançamento.',
    passos: [
      { titulo: 'Entender', texto: 'Objetivo, contexto e medida de sucesso.' },
      { titulo: 'Resolver', texto: 'Experiência, tecnologia e entrega lado a lado.' },
      { titulo: 'Evoluir', texto: 'Produto no ar, aprendizado e próximo ciclo.' },
    ],
  },
  sobre: {
    visivel: true,
    eyebrow: 'Quem somos',
    titulo: 'Tecnologia feita por gente que entende o peso da entrega.',
    paragrafos: [
      'Somos cinco desenvolvedores full-stack com experiência em energia, finanças e infraestrutura. Reunimos diferentes especialidades para resolver problemas de negócio sem separar estratégia de execução.',
      'Na HDL, quem participa da conversa também participa da construção. Isso mantém as decisões claras, o projeto próximo e a tecnologia a serviço do que realmente precisa funcionar.',
    ],
    destaques: ['5 especialistas', 'Web · Mobile · Infra', 'Uma equipe, ponta a ponta'],
  },
  caderno: {
    visivel: true,
    eyebrow: 'Caderno HDL',
    titulo: 'Ideias para construir melhor.',
    rotuloAtualizacao: 'Atualizado a cada 4h',
    rotuloLink: 'Ver Caderno completo',
  },
  vagas: {
    visivel: true,
    eyebrow: 'Trabalhe com a gente',
    titulo: 'Gosta de transformar problemas em produto?',
    rotuloBotao: 'Apresente-se',
    emailAssunto: 'Quero trabalhar com a HDL',
  },
  contato: {
    visivel: true,
    kicker: 'Um canal direto, sem etapas desnecessárias.',
    titulo: 'Tem um problema que merece uma boa solução?',
    texto: 'Abra o formulário e deixe seu e-mail para contato ou fale direto com o time da HDL.',
    rotuloBotao: 'Abrir formulário',
    emailAssunto: 'Novo projeto com a HDL',
  },
};

/** Valor vazio de um campo (usado ao adicionar itens novos em listas no painel). */
export function valorVazio(campo) {
  switch (campo.tipo) {
    case 'booleano': return false;
    case 'selecao': return campo.opcoes?.[0]?.valor ?? '';
    case 'listaTexto':
    case 'lista': return [];
    default: return '';
  }
}

/** Item vazio de uma lista (objeto com todos os subcampos). */
export function itemVazio(campoLista) {
  return Object.fromEntries((campoLista.campos || []).map((c) => [c.chave, valorVazio(c)]));
}
