// E-mail que a equipe recebe quando alguém preenche o formulário "Fale com a HDL".
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// O Brevo interpreta {{ }}, {% %} e {# #} no assunto e no corpo: o texto do visitante não pode virar comando.
const semModelo = (s) => s.replace(/\{(?=[{%#])/g, '{ ');

export function emailContato({ email, descricao }) {
  const de = semModelo(email);
  const mensagem = semModelo(descricao);
  const rodape = 'Enviado pelo formulário "Fale com a HDL". Para responder ao visitante, basta responder a este e-mail. O endereço e o texto foram digitados por ele e não foram confirmados: não envie dados nem acessos sem conferir.';
  return {
    assunto: `Contato pelo site: ${de}`,
    html: `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"></head>
<body style="margin:0;padding:24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#111926;">
<p style="margin:0 0 4px;"><strong>E-mail:</strong> ${esc(de)}</p>
<p style="margin:0 0 24px;"><strong>Mensagem:</strong> ${esc(mensagem)}</p>
<p style="margin:0;font-size:13px;color:#4b5563;">${esc(rodape)}</p>
</body></html>`,
    texto: `E-mail: ${de}\nMensagem: ${mensagem}\n\n${rodape}\n`,
  };
}
