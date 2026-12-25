// Envio do formulário "Fale com a HDL". A mensagem vai por e-mail à equipe (api/_lib/caderno/contato.js);
// o formulário do Brevo só guarda uma cópia da pessoa na lista de contatos.
import { avisar } from '../monitoramento/navegador.js';

const TEMPO_MAX = 20000; // maior que o prazo da API com o Brevo (15 s)
const FALHA = 'Não conseguimos confirmar o envio da sua mensagem. Tente de novo ou use o e-mail abaixo do formulário.';

/** Devolve null quando o e-mail foi aceito para entrega; senão, o texto de erro para o visitante. */
export async function enviarMensagem({ email, descricao, site, tempo }) {
  try {
    const resposta = await fetch('/api/caderno/contato', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, descricao, site, tempo }),
      signal: AbortSignal.timeout?.(TEMPO_MAX),
    });
    if (resposta.status >= 500) return FALHA; // a API ou o monitoramento já avisou a equipe
    const dados = await resposta.json();
    if (resposta.ok && dados.ok) return null;
    return dados.erro || FALHA;
  } catch {
    avisar('A mensagem do formulário de contato não foi enviada: o navegador não recebeu a confirmação do site.', { origem: 'contato', nivel: 'warning' });
    return FALHA;
  }
}

/** Cópia no Brevo. Não muda o resultado para o visitante: a mensagem segue por e-mail. */
export async function guardarNoBrevo(endereco, campos) {
  let resposta;
  try {
    resposta = await fetch(`${endereco}?isAjax=1`, { method: 'POST', body: campos });
  } catch {
    return; // rede do visitante ou bloqueador de anúncios
  }
  const dados = await resposta.json().catch(() => ({}));
  if (resposta.ok && dados.success) return;
  const recusados = Object.keys(dados.errors || {}).join(', ');
  const motivo = recusados ? `os campos ${recusados}` : `o cadastro (HTTP ${resposta.status})`;
  avisar(`O Brevo recusou ${motivo} no formulário de contato.`, { origem: 'contato:copia', nivel: 'warning' });
}
