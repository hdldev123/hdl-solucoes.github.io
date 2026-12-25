// Deixa o aviso legível no Sentry: título com o lugar do problema, mensagem em português e um resumo
// com impacto e próximo passo. A mensagem técnica original continua no aviso.
// Usado pelo navegador, pela API e pelos robôs. Ver README.md.
import { limparEvento, limparTexto } from './limpar.js';

const MAX_LINHAS = 25;

// ---------- tradução ----------
// Mensagens comuns do Chrome, Firefox, Safari e Node.
const TRADUCOES = [
  [/^Cannot (read|set) propert(?:y|ies) of (undefined|null)(?: \((?:reading|setting) '([^']+)'\))?/, (m) => `O código tentou ${m[1] === 'read' ? 'ler' : 'gravar'} ${m[3] ? `"${m[3]}"` : 'um campo'} de um dado que não existe (${m[2]})`],
  [/^can't access property "?([^",]+)"?, .* is (undefined|null)/, (m) => `O código tentou ler "${m[1]}" de um dado que não existe (${m[2]})`],
  [/^(undefined|null) is not an object(?: \(evaluating '([^']+)'\))?/, (m) => `O código tentou usar um dado que não existe (${m[2] || m[1]})`],
  [/^(.+?) is not a function/, (m) => `O código chamou "${m[1]}" como função, mas não é uma`],
  [/^(?:(\S+) is not defined|Can't find variable: (\S+))$/, (m) => `O código usou "${m[1] || m[2]}", que não foi definido`],
  [/^Cannot access '(.+?)' before initialization/, (m) => `O código usou "${m[1]}" antes de estar pronto`],
  [/^(.+?) is not iterable/, (m) => `O código esperava uma lista em "${m[1]}", mas veio outra coisa`],
  [/^(?:Maximum call stack size exceeded|too much recursion)/, () => 'O código entrou em repetição sem fim'],
  [/^(?:Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed)/, () => 'Uma parte do site não carregou'],
  [/^Unable to preload CSS/, () => 'Um arquivo de estilo do site não carregou'],
  [/^Minified React error #(\d+)/, (m) => `A tela quebrou ao ser montada (erro ${m[1]} do React, explicado em react.dev/errors/${m[1]})`],
  [/^Failed to execute '(?:removeChild|insertBefore)' on 'Node'|^The object can not be found here/, () => 'A página foi alterada por fora, em geral pelo tradutor automático do navegador, e a tela não conseguiu se atualizar'],
  [/not valid JSON|^JSON Parse error|^Unexpected end of JSON input|^JSON\.parse:/, () => 'A resposta veio em um formato que o código não consegue ler'],
  [/max requests limit exceeded/i, () => 'O limite de uso do Redis (Upstash) acabou'],
  [/WRONGPASS|^Unauthorized/, () => 'A senha do serviço foi recusada'],
  [/^(?:fetch failed|Failed to fetch|Load failed|NetworkError when attempting)|ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN/, () => 'Não foi possível conectar ao serviço'],
  [/aborted due to timeout|timed? ?out|ETIMEDOUT/i, () => 'O serviço demorou demais para responder'],
  [/^Cannot find (?:module|package)/, () => 'Falta um arquivo ou pacote no servidor'],
  [/quota has been exceeded|exceeded the quota/i, () => 'O espaço de armazenamento do navegador acabou'],
];

const POR_TIPO = {
  TypeError: 'O código recebeu um dado diferente do esperado',
  ReferenceError: 'O código usou algo que não foi definido',
  SyntaxError: 'O código ou a resposta veio em um formato inválido',
  RangeError: 'Um valor ficou fora do limite aceito',
  TimeoutError: 'O serviço demorou demais para responder',
  AbortError: 'A operação foi cancelada antes de terminar',
  NotAllowedError: 'O navegador não deu permissão para a ação',
  SecurityError: 'O navegador bloqueou a ação por segurança',
  QuotaExceededError: 'O espaço de armazenamento do navegador acabou',
  UpstashError: 'O Redis (Upstash) recusou o comando',
};

const EM_PORTUGUES = /[ãõçáéíóúâêô]|\b(?:de|da|dos|das|para|sem|que|foi|uma|falha|falhou|respondeu|ausente|recusou)\b/i;

/** Mensagem em português; `original` só vem quando houve tradução. */
export function traduzir(tipo, mensagem) {
  const original = String(mensagem || '');
  if (tipo === 'Aviso') return { texto: original }; // texto escrito pelo próprio site
  for (const [formato, texto] of TRADUCOES) {
    const m = original.match(formato);
    if (m) return { texto: texto(m), original };
  }
  if (EM_PORTUGUES.test(original.replaceAll('[conteúdo]', ''))) return { texto: original };
  return { texto: POR_TIPO[tipo] || 'Erro inesperado', original };
}

// ---------- onde foi ----------
const AREAS = [
  ['/admin/', 'Painel de edição'],
  ['/jogos/', 'Jogos'],
  ['/caderno/', 'Caderno HDL'],
  ['/privacidade/', 'Aviso de privacidade'],
  ['/rotaluzdeminas/', 'Páginas do Luz de Minas'],
];

const areaDaPagina = (pagina) => AREAS.find(([inicio]) => `${pagina}/`.startsWith(inicio))?.[1] || 'Página inicial';

// origem → [nome, impacto]. Vale a entrada mais longa que casar com o começo da origem.
const LUGARES = {
  contato: ['Formulário de contato', 'Uma pessoa tentou falar com a HDL e a mensagem não chegou.'],
  'contato:copia': ['Cadastro do contato no Brevo', 'A pessoa não entrou na lista de contatos do Brevo. A mensagem dela vai por e-mail, à parte.'],
  servidor: ['Resposta do servidor', 'O servidor caiu ou demorou demais; a parte da página que dependia dele não funcionou.'],
  recurso: ['Arquivo do site', 'A página abriu incompleta: sem uma imagem, estilo ou função.'],
  'caderno:lista': ['Lista de notícias do Caderno', 'O visitante não viu as notícias do Caderno.'],
  'jogos:catalogo': ['Catálogo do Disco de Ouro', 'O Disco de Ouro não abre ou não recebe votos.'],
  'caderno:leitura': ['Curtidas e comentários do Caderno', 'Curtidas e comentários não aparecem nas notícias.'],
  'caderno:curtir': ['Curtir notícia', 'A curtida não foi registrada.'],
  'caderno:comentar': ['Comentar notícia', 'O comentário não foi publicado.'],
  'caderno:denunciar': ['Denunciar comentário', 'A denúncia não foi registrada.'],
  'caderno:moderacao': ['Moderação de comentários por IA', 'O comentário passou só pelo filtro de palavras, sem a revisão da IA.'],
  'caderno:newsletter-preferencias': ['Preferências da newsletter', 'O assinante não conseguiu ver ou mudar as preferências.'],
  'caderno:newsletter-confirmar': ['Confirmação da newsletter', 'A inscrição ou o cancelamento não foi concluído.'],
  'caderno:newsletter': ['Inscrição na newsletter', 'O e-mail de confirmação não foi enviado.'],
  'caderno:contato': ['Formulário de contato', 'Uma pessoa tentou falar com a HDL e a mensagem não chegou à caixa de e-mail.'],
  'caderno:voz': ['Voz das notícias', 'O áudio natural não tocou; o leitor usa a voz do navegador.'],
  'caderno:ig': ['Imagens para o Instagram', 'A arte da notícia não foi gerada e a postagem pode atrasar.'],
  caderno: ['Caderno HDL', 'Uma função do Caderno não respondeu.'],
  'cms:publico': ['Conteúdo da página inicial', 'A página inicial usa a última versão guardada ou o texto padrão.'],
  'cms:midia': ['Imagens do painel', 'O envio, a troca ou a exibição de uma imagem falhou.'],
  'cms:radar': ['Radar de assuntos do painel', 'O radar não carregou ou não gerou o kit.'],
  'cms:registro': ['Histórico do painel', 'Uma ação foi feita, mas não entrou no histórico.'],
  cms: ['Painel de edição', 'Uma ação do painel não foi concluída.'],
  'caderno:config': ['Configuração do Caderno', 'O site segue no ar, mas com uma proteção mais fraca.'],
  'jogos:turnstile': ['Verificação antirrobô dos jogos', 'Um voto ou jogada foi recusado porque a verificação não respondeu.'],
  'jogos:config': ['Configuração dos jogos', 'Os jogos não aceitam jogadas ou votos.'],
  'jogos:primeiro-acorde': ['Primeiro Acorde', 'O jogo do dia pode ficar indisponível.'],
  jogos: ['Jogos', 'Um jogo não respondeu ou ficou sem o desafio do dia.'],
  agendador: ['Agendador do Caderno', 'O robô não foi iniciado nesse horário.'],
  redis: ['Banco de dados (Redis)', 'Comentários, curtidas, painel e jogos ficam sem funcionar.'],
  'robo:caderno-coleta': ['Coleta de notícias', 'Notícias podem não ter sido publicadas nesta rodada.'],
  'robo:caderno-newsletter': ['Envio da newsletter', 'Assinantes podem não ter recebido o e-mail de hoje.'],
  'robo:caderno-instagram': ['Postagem no Instagram', 'A postagem pode não ter saído; a próxima rodada tenta de novo.'],
  'robo:instagram-metricas': ['Métricas do Instagram', 'Os números do Instagram podem estar desatualizados.'],
};

function descreverLugar({ parte, origem = '', pagina = '/' }) {
  const chave = Object.keys(LUGARES).filter((c) => origem.startsWith(c)).sort((a, b) => b.length - a.length)[0];
  const [nome, impacto] = LUGARES[chave] || [];
  if (parte === 'navegador') {
    const area = areaDaPagina(pagina);
    return {
      titulo: `[Site] ${nome || area}`,
      area,
      onde: `Página ${pagina} (${area}), no navegador de um visitante`,
      impacto: impacto || 'Parte da página pode ter parado de funcionar para um visitante.',
    };
  }
  const robo = parte === 'robos';
  return {
    titulo: `[${robo ? 'Robô' : 'API'}] ${nome || origem}`,
    area: nome || origem,
    onde: robo ? `Robô ${origem.replace('robo:', '')}, no GitHub Actions` : `API do site, em ${origem}`,
    impacto: impacto || 'Uma função do site não respondeu.',
  };
}

// ---------- o que fazer ----------
const ORIENTACOES = [
  [/^A fonte de notícias/, 'Caso isolado pode ser ignorado: as outras fontes seguem valendo. Se durar dias, o site da fonte mudou ou passou a bloquear a coleta; revise-a em scripts/caderno/fontes.mjs.'],
  [/^O servidor (?:caiu|demorou)/, 'Abra os logs da função na Vercel, no mesmo horário deste aviso.'],
  [/Brevo recusou os campos/, 'Em geral é erro de preenchimento. Se repetir, confira no Brevo se os campos do formulário mudaram.'],
  [/^O Brevo recusou o cadastro|^O reCAPTCHA do formulário/, 'A mensagem segue por e-mail mesmo assim. Se repetir, confira no Brevo o formulário de inscrição e o reCAPTCHA dele.'],
  [/^A mensagem do formulário de contato/, 'Faça um envio de teste pelo site e confira se chegou à caixa de e-mail. No Brevo, veja os envios transacionais.'],
  [/do site não carregou \(/, 'Confira se o arquivo existe no último deploy. Se for imagem do painel, envie de novo.'],
  [/dynamically imported module|module script failed|preload CSS/, 'Confira se o último deploy na Vercel terminou bem. Se foi um caso isolado logo depois de uma publicação, o visitante estava com a versão antiga aberta e pode ser ignorado.'],
  [/ausente|não (?:foi |está )?(?:definid|configurad)/i, 'Confira a variável de ambiente ou a configuração citada: na Vercel para o site e a API, no GitHub Actions para os robôs. Depois, publique ou rode de novo.'],
  [/\b(?:401|403|190)\b|WRONGPASS|Unauthorized|token.*(?:expirad|inválid|rejeitad)/i, 'A chave do serviço foi recusada ou venceu. Gere outra no serviço e atualize a variável de ambiente.'],
  [/\b(?:402|429)\b|limite|max requests|cota/i, 'Um limite de uso foi atingido. Confira o consumo no serviço; se for diário, volta sozinho.'],
  [/\b50\d\b|timeout|timed out|fetch failed|ECONN|ENOTFOUND|tempo esgotado|falha de rede|sem tempo/i, 'O serviço está fora do ar ou lento. Se repetir, veja a página de status dele e os logs da mesma hora.'],
];

function orientar({ parte, status }, original) {
  const achada = ORIENTACOES.find(([formato]) => formato.test(`${original} ${status || ''}`));
  if (achada) return achada[1];
  if (parte === 'robos') return 'Veja as últimas linhas do log neste aviso. O log completo está no link da execução.';
  return 'Veja na pilha (stack trace) o arquivo e a linha, e o que mudou na versão indicada em "release".';
}

// ---------- evento ----------
const comOriginal = ({ texto, original }) => (original ? `${texto} (mensagem original: ${original})` : texto);

/** beforeSend dos dois SDKs: limpa o evento e escreve o aviso em português. */
export function prepararEvento(evento) {
  const limpo = limparEvento(evento);
  const excecoes = limpo.exception?.values;
  if (!excecoes?.length) return limpo;

  const ultima = excecoes.length - 1; // a última é o erro avisado; as anteriores são as causas
  const { type: tipo, value: original } = excecoes[ultima];
  const lugar = descreverLugar(limpo.tags);
  const linhas = (evento.extra?.registro || []).slice(-MAX_LINHAS).map(limparTexto);

  return {
    ...limpo,
    tags: { ...limpo.tags, area: lugar.area, tipo_tecnico: tipo },
    exception: {
      values: excecoes.map((x, i) => ({
        ...x,
        type: i === ultima ? lugar.titulo : x.type,
        value: comOriginal(traduzir(x.type, x.value)),
      })),
    },
    contexts: {
      Resumo: {
        'O que aconteceu': traduzir(tipo, original).texto,
        Onde: lugar.onde,
        Impacto: lugar.impacto,
        'O que fazer': orientar(limpo.tags, original),
        'Mensagem original': `${tipo}: ${original}`,
      },
      ...(linhas.length > 0 && { 'Últimas linhas do log': Object.fromEntries(linhas.map((l, i) => [`linha ${String(i + 1).padStart(2, '0')}`, l])) }),
    },
  };
}
