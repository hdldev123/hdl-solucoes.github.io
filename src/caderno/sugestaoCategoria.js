/*
 * Motor de sugestão de categoria para a busca do Caderno.
 *
 * Dado o texto digitado, aponta as categorias mais prováveis combinando três sinais:
 *  - nome da categoria (com tolerância a erro de digitação: "seguransa" → Segurança);
 *  - palavras-chave da categoria ("chatgpt" → Inteligência Artificial);
 *  - notícias da categoria que contêm todos os termos digitados.
 *
 * Cada sugestão traz uma ação:
 *  - 'categoria': o termo descreve a categoria em si → abrir a categoria sem texto;
 *  - 'buscar': o termo é um assunto dentro da categoria → buscar o termo nela.
 */

const STOPWORDS = new Set([
  'a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'no', 'na', 'nos', 'nas',
  'um', 'uma', 'para', 'pra', 'por', 'com', 'sem', 'que', 'se', 'ao', 'aos', 'the', 'of', 'and',
]);

/** Palavras-chave por id de categoria (mesmos ids de CATEGORIAS em dados.js). */
export const PALAVRAS_CHAVE = {
  ia: [
    'IA', 'AI', 'inteligência artificial', 'LLM', 'GPT', 'ChatGPT', 'OpenAI', 'Claude', 'Anthropic',
    'Gemini', 'Copilot', 'modelo de linguagem', 'machine learning', 'aprendizado de máquina',
    'deep learning', 'rede neural', 'agente', 'IA generativa', 'prompt',
  ],
  seguranca: [
    'segurança', 'cibersegurança', 'hacker', 'ataque', 'vazamento', 'dados vazados', 'malware',
    'ransomware', 'phishing', 'golpe', 'vulnerabilidade', 'falha', 'CVE', 'senha', 'privacidade',
    'criptografia', 'LGPD', 'invasão',
  ],
  desenvolvimento: [
    'desenvolvimento', 'programação', 'código', 'software', 'desenvolvedor', 'dev', 'GitHub',
    'linguagem de programação', 'JavaScript', 'TypeScript', 'Python', 'Rust', 'framework',
    'open source', 'código aberto', 'API', 'banco de dados',
  ],
  nuvem: [
    'nuvem', 'cloud', 'infraestrutura', 'servidor', 'data center', 'AWS', 'Azure', 'Google Cloud',
    'Kubernetes', 'Docker', 'DevOps', 'computação em nuvem', 'hospedagem',
  ],
  hardware: [
    'hardware', 'chip', 'processador', 'CPU', 'GPU', 'placa de vídeo', 'Nvidia', 'AMD', 'Intel',
    'Qualcomm', 'memória', 'RAM', 'SSD', 'notebook', 'PC', 'semicondutor', 'console',
  ],
  mobile: [
    'mobile', 'celular', 'smartphone', 'Android', 'iOS', 'iPhone', 'aplicativo', 'app', 'Samsung',
    'Galaxy', 'Pixel', 'Xiaomi', 'Motorola', 'tablet',
  ],
  negocios: [
    'negócios', 'startup', 'investimento', 'aporte', 'rodada', 'venture capital', 'IPO', 'aquisição',
    'fusão', 'mercado', 'demissão', 'layoff', 'receita', 'lucro', 'big tech', 'unicórnio',
  ],
  ciencia: [
    'ciência', 'espaço', 'NASA', 'SpaceX', 'foguete', 'satélite', 'astronomia', 'telescópio',
    'pesquisa', 'física', 'Lua', 'Marte', 'quântico', 'computação quântica',
  ],
};

/** Minúsculas, sem acento, só letras/dígitos separados por um espaço. */
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(texto) {
  return normalizar(texto).split(' ').filter((t) => t && !STOPWORDS.has(t));
}

/** Distância de Levenshtein com corte: devolve limite+1 assim que passar do limite. */
export function distancia(a, b, limite = 2) {
  if (Math.abs(a.length - b.length) > limite) return limite + 1;
  let anterior = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const atual = [i];
    let menor = i;
    for (let j = 1; j <= b.length; j += 1) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + custo);
      menor = Math.min(menor, atual[j]);
    }
    if (menor > limite) return limite + 1;
    anterior = atual;
  }
  return anterior[b.length];
}

/** Quão bem o termo digitado casa com um alvo (0 a 1). */
function pontuarTermo(termo, alvo) {
  if (!termo || !alvo) return 0;
  if (alvo === termo) return 1;
  if (alvo.startsWith(termo)) return termo.length >= 3 ? 0.88 : 0.75;
  if (alvo.includes(` ${termo}`)) return termo.length >= 3 ? 0.8 : 0.6;
  if (termo.length >= 4 && alvo.includes(termo)) return 0.65;
  if (termo.length >= 4) {
    const d = Math.min(
      distancia(termo, alvo.slice(0, termo.length)),
      distancia(termo, alvo.slice(0, termo.length + 1)),
      distancia(termo, alvo),
    );
    if (d === 1) return 0.6;
    if (d === 2 && termo.length >= 7) return 0.5;
  }
  return 0;
}

function expandirAlvos(alvos) {
  const conjunto = new Set();
  alvos.forEach((alvo) => {
    conjunto.add(alvo);
    alvo.split(' ').forEach((p) => { if (p && !STOPWORDS.has(p)) conjunto.add(p); });
  });
  return [...conjunto];
}

function pontuarConsulta(consulta, alvos) {
  if (!alvos.length) return 0;
  const expandidos = expandirAlvos(alvos);
  let frase = 0;
  expandidos.forEach((alvo) => { frase = Math.max(frase, pontuarTermo(consulta.texto, alvo)); });
  if (consulta.tokens.length <= 1) return frase;
  const porToken = consulta.tokens.map(
    (t) => expandidos.reduce((m, alvo) => Math.max(m, pontuarTermo(t, alvo)), 0),
  );
  const melhor = Math.max(...porToken);
  const media = porToken.reduce((s, v) => s + v, 0) / porToken.length;
  return Math.max(frase, 0.7 * melhor + 0.3 * media);
}

/**
 * Pré-processa categorias e notícias.
 * @param {{id: string, rotulo: string, total?: number, palavras?: string[]}[]} categorias
 * @param {{categoria: string, titulo: string, resumo?: string, tags?: string[]}[]} posts
 */
export function montarIndiceSugestao(categorias, posts = []) {
  return {
    categorias: categorias.map((c) => ({
      categoria: c,
      nome: normalizar(c.rotulo),
      palavras: (c.palavras ?? PALAVRAS_CHAVE[c.id] ?? []).map(normalizar).filter(Boolean),
    })),
    posts: posts.map((p) => ({
      categoria: p.categoria,
      palavras: [...new Set(tokens([p.titulo, p.resumo ?? '', ...(p.tags ?? [])].join(' ')))],
    })),
  };
}

/**
 * Sugere categorias para o texto digitado, da mais provável para a menos.
 * @returns {{categoria: object, pontuacao: number, acertos: number, motivo: string, acao: 'categoria'|'buscar'}[]}
 */
export function sugerirCategorias(indice, texto, { limite = 3, corte = 0.45 } = {}) {
  const textoNormal = normalizar(texto);
  const termos = tokens(texto);
  if (!textoNormal || !termos.length) return [];
  const consulta = { texto: textoNormal, tokens: termos };

  const acertosPorCategoria = new Map();
  indice.posts.forEach((post) => {
    const casa = termos.every((t) => post.palavras.some((p) => (t.length >= 3 ? p.startsWith(t) : p === t)));
    if (casa) acertosPorCategoria.set(post.categoria, (acertosPorCategoria.get(post.categoria) ?? 0) + 1);
  });

  const sugestoes = [];
  indice.categorias.forEach((item) => {
    const acertos = acertosPorCategoria.get(item.categoria.id) ?? 0;
    const pNome = pontuarConsulta(consulta, [item.nome]);
    const pPalavra = pontuarConsulta(consulta, item.palavras) * 0.9;
    const pNoticias = acertos ? Math.min(0.85, 0.5 + 0.1 * acertos) : 0;
    const base = Math.max(pNome, pPalavra, pNoticias);
    if (base === 0) return;

    const sinaisFortes = [pNome, pPalavra, pNoticias].filter((v) => v >= 0.4).length;
    const pontuacao = Math.min(1, base + 0.05 * Math.max(0, sinaisFortes - 1));
    if (pontuacao < corte) return;

    const motivo = base === pNome ? 'nome' : base === pPalavra ? 'palavra-chave' : 'noticias';
    const descreveCategoria = motivo === 'nome' && (pNome >= 0.85 || acertos === 0);
    const semNoticias = indice.posts.length > 0 && acertos === 0;
    sugestoes.push({
      categoria: item.categoria,
      pontuacao,
      acertos,
      motivo,
      acao: descreveCategoria || semNoticias ? 'categoria' : 'buscar',
    });
  });

  return sugestoes
    .sort((a, b) => b.pontuacao - a.pontuacao
      || b.acertos - a.acertos
      || (b.categoria.total ?? 0) - (a.categoria.total ?? 0))
    .slice(0, limite);
}
