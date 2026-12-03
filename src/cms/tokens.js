// Marcadores (como o módulo Token do Drupal): escritos em qualquer texto ou link do CMS e
// trocados pelo valor real na hora de exibir o site. Assim um dado que aparece em vários
// lugares (o e-mail de contato) é mantido num campo só.
//
//   {email}  ->  Configuração › Informações do site › E-mail de contato

export const TOKENS = [
  { token: '{email}', rotulo: 'E-mail de contato', secao: 'site', chave: 'emailContato' },
];

// Usado só para validar links com marcadores (ex.: "mailto:{email}?subject=Oi").
const EXEMPLOS = { '{email}': 'contato@exemplo.com' };

function substituir(texto, valores) {
  let s = texto;
  for (const [token, valor] of Object.entries(valores)) s = s.split(token).join(valor);
  return s;
}

/** Troca os marcadores pelos valores de exemplo (validação de links). */
export function comExemplos(texto) {
  return typeof texto === 'string' ? substituir(texto, EXEMPLOS) : texto;
}

/** Devolve uma cópia do documento com todos os marcadores resolvidos. */
export function resolverTokens(documento) {
  if (!documento || typeof documento !== 'object') return documento;
  const valores = Object.fromEntries(
    TOKENS.map((t) => [t.token, String(documento?.[t.secao]?.[t.chave] ?? '')]),
  );
  const trocar = (v) => {
    if (typeof v === 'string') return v.includes('{') ? substituir(v, valores) : v;
    if (Array.isArray(v)) return v.map(trocar);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trocar(x)]));
    return v;
  };
  const resolvido = trocar(documento);
  // Os campos de origem ficam como estão (evita um marcador "resolver a si mesmo").
  for (const t of TOKENS) {
    if (resolvido[t.secao] && documento[t.secao]) resolvido[t.secao][t.chave] = documento[t.secao][t.chave];
  }
  return resolvido;
}
