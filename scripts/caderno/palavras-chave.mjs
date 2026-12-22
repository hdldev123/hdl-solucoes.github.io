// Termos que as pessoas realmente pesquisam (Instagram e Google indexam legenda e texto alternativo).

export const TERMOS_POR_EDITORIA = {
  ia: ['inteligência artificial', 'IA', 'ChatGPT', 'Gemini', 'Claude', 'agentes de IA'],
  seguranca: ['golpe', 'vazamento de dados', 'segurança digital', 'hacker', 'senha', 'Pix'],
  desenvolvimento: ['programação', 'desenvolvedor', 'GitHub', 'código aberto', 'linguagem de programação'],
  nuvem: ['computação em nuvem', 'nuvem', 'servidor', 'data center', 'AWS'],
  hardware: ['processador', 'placa de vídeo', 'chip', 'notebook', 'memória RAM'],
  mobile: ['celular', 'smartphone', 'iPhone', 'Android', 'aplicativo'],
  negocios: ['startup', 'big tech', 'mercado de tecnologia', 'investimento', 'demissões'],
  ciencia: ['espaço', 'NASA', 'astronomia', 'foguete', 'ciência'],
  games: ['games', 'PlayStation', 'Xbox', 'Nintendo', 'lançamento de jogo'],
};

export const ENTIDADES = {
  openai: 'OpenAI', chatgpt: 'ChatGPT', google: 'Google', gemini: 'Gemini', anthropic: 'Anthropic',
  claude: 'Claude', nvidia: 'Nvidia', apple: 'Apple', iphone: 'iPhone', ios: 'iOS', android: 'Android',
  samsung: 'Samsung', galaxy: 'Galaxy', microsoft: 'Microsoft', windows: 'Windows', meta: 'Meta',
  whatsapp: 'WhatsApp', instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', spacex: 'SpaceX',
  starship: 'Starship', tesla: 'Tesla', amazon: 'Amazon', netflix: 'Netflix', playstation: 'PlayStation',
  xbox: 'Xbox', nintendo: 'Nintendo', gta: 'GTA', pix: 'Pix', linkedin: 'LinkedIn', github: 'GitHub',
  intel: 'Intel', amd: 'AMD', tsmc: 'TSMC', deepseek: 'DeepSeek', xiaomi: 'Xiaomi', motorola: 'Motorola',
  nasa: 'NASA', copilot: 'Copilot', telegram: 'Telegram', spotify: 'Spotify', qualcomm: 'Qualcomm',
  huawei: 'Huawei', oracle: 'Oracle', ibm: 'IBM', mistral: 'Mistral', grok: 'Grok', alexa: 'Alexa',
};

const SEM_ACENTO = /[̀-ͯ]/g;
const normalizar = (texto) => String(texto ?? '').normalize('NFD').replace(SEM_ACENTO, '').toLowerCase();
const palavrasDe = (texto) => normalizar(texto).split(/[^a-z0-9]+/).filter(Boolean);
const SEGUINTES_DA_EMPRESA_META = new Set([
  'lanca', 'lancou', 'anuncia', 'anunciou', 'apresenta', 'compra', 'testa', 'remove', 'libera', 'processa',
  'investe', 'adiciona', 'atualiza', 'revela', 'encerra', 'confirma', 'aposta', 'enfrenta', 'cria', 'demite',
  'quer', 'ai', 'platforms', 'quest', 'ray', 'superintelligence',
]);

const tokensDe = (texto) => (String(texto ?? '').match(/[\p{L}\p{N}]+/gu) || [])
  .map((original) => ({ original, norma: normalizar(original).replace(/[^a-z0-9]/g, '') }))
  .filter((t) => t.norma);

function metaEhEmpresa(tokens, i) {
  if (!/^\p{Lu}/u.test(tokens[i].original)) return false;
  if (i > 0) return true;
  return SEGUINTES_DA_EMPRESA_META.has(tokens[1]?.norma);
}

/** Canônica da primeira entidade (palavra inteira) encontrada no texto; "meta" só conta como empresa em contexto. */
export function entidadeNoTexto(texto) {
  const tokens = tokensDe(texto);
  for (let i = 0; i < tokens.length; i++) {
    const chave = tokens[i].norma;
    if (!Object.hasOwn(ENTIDADES, chave)) continue;
    if (chave === 'meta' && !metaEhEmpresa(tokens, i)) continue;
    return ENTIDADES[chave];
  }
  return '';
}

export function palavraChavePrincipal(post) {
  const noTitulo = entidadeNoTexto(post?.titulo);
  if (noTitulo) return noTitulo;
  for (const tag of post?.tags || []) {
    const chave = palavrasDe(tag).join('');
    if (Object.hasOwn(ENTIDADES, chave)) return ENTIDADES[chave];
  }
  return TERMOS_POR_EDITORIA[post?.categoria]?.[0] || 'tecnologia';
}

export function termosParaPrompt() {
  const linhas = Object.entries(TERMOS_POR_EDITORIA).filter(([editoria]) => editoria !== 'games').map(([editoria, termos]) => `${editoria}: ${termos.slice(0, 4).join(', ')}`);
  return `Termos que os leitores pesquisam, por editoria (use quando couberem de forma natural):\n${linhas.join('\n')}`;
}
