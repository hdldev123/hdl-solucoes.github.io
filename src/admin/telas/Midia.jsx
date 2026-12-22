import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, ImageIcon, Trash2, UploadCloud } from 'lucide-react';
import { enviar, enviarArquivo, ler, mensagemDe } from '../api.js';
import { useSessao } from '../Contexto.jsx';
import { formatarData, formatarTamanho, urlAbsoluta, validarArquivoMidia } from '../logica.js';
import { Carregando, Mensagem, Pagina } from '../ui.jsx';

function copiar(texto) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(texto);
  return new Promise((resolve, reject) => {
    const campo = document.createElement('textarea');
    campo.value = texto;
    campo.setAttribute('readonly', '');
    campo.style.position = 'fixed';
    campo.style.opacity = '0';
    document.body.appendChild(campo);
    campo.select();
    try { document.execCommand('copy') ? resolve() : reject(new Error('copy')); } catch (e) { reject(e); } finally { campo.remove(); }
  });
}

function InstrucoesBlob() {
  return (
    <Mensagem tipo="aviso">
      <p><strong>A biblioteca de mídia ainda não está ligada.</strong></p>
      <ol className="adm-passos">
        <li>Na Vercel, abra o projeto e vá em <em>Storage</em>.</li>
        <li>Crie um <em>Blob store</em> e conecte-o ao projeto (isso cria a variável <code>BLOB_READ_WRITE_TOKEN</code>).</li>
        <li>Faça um novo deploy para a variável valer.</li>
      </ol>
      <p>Enquanto isso, os campos de imagem aceitam uma URL https:// ou um caminho do próprio site (/imagem.webp).</p>
    </Mensagem>
  );
}

/** Biblioteca de imagens: gerencia (página) ou seleciona (dentro de um modal). */
export function BibliotecaMidia({ modo = 'gerenciar', aoEscolher }) {
  const { pode } = useSessao();
  const [estado, setEstado] = useState({ carregando: true, disponivel: false, itens: [], erro: '' });
  const [avisos, setAvisos] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const [copiado, setCopiado] = useState('');
  const entradaRef = useRef(null);

  const podeEnviar = pode('midia.enviar');
  const podeRemover = pode('midia.remover') && modo === 'gerenciar';

  const carregar = useCallback(async () => {
    const r = await ler('midia');
    if (r.ok) setEstado({ carregando: false, disponivel: Boolean(r.dados.disponivel), itens: r.dados.itens || [], erro: '' });
    else setEstado({ carregando: false, disponivel: false, itens: [], erro: mensagemDe(r, 'Não foi possível carregar a biblioteca.') });
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const aviso = (tipo, texto) => setAvisos((a) => [...a, { id: `${Date.now()}-${a.length}`, tipo, texto }]);

  const enviarArquivos = async (lista) => {
    const arquivos = Array.from(lista || []);
    if (!arquivos.length) return;
    setAvisos([]);
    setEnviando(true);
    let enviados = 0;
    for (const arquivo of arquivos) {
      const problema = validarArquivoMidia(arquivo);
      if (problema) { aviso('erro', problema); continue; }
      // eslint-disable-next-line no-await-in-loop
      const r = await enviarArquivo(arquivo);
      if (r.ok) enviados += 1;
      else aviso('erro', `${arquivo.name}: ${mensagemDe(r, 'falha no envio.')}`);
    }
    setEnviando(false);
    if (enviados) aviso('status', enviados === 1 ? 'Imagem enviada.' : `${enviados} imagens enviadas.`);
    if (entradaRef.current) entradaRef.current.value = '';
    await carregar();
  };

  const remover = async (item) => {
    if (!window.confirm(`Remover “${item.nome}” da biblioteca? Se alguma seção usar esta imagem, ela deixará de aparecer.`)) return;
    const r = await enviar('midia-remover', { url: item.url });
    if (r.ok) { setAvisos([]); aviso('status', 'Imagem removida.'); await carregar(); } else aviso('erro', mensagemDe(r));
  };

  const copiarUrl = async (item) => {
    try {
      await copiar(urlAbsoluta(item.url, window.location.origin));
      setCopiado(item.url);
      window.setTimeout(() => setCopiado(''), 2000);
    } catch {
      aviso('erro', 'Não foi possível copiar. Selecione a URL manualmente.');
    }
  };

  if (estado.carregando) return <Carregando texto="Carregando a biblioteca…" />;
  if (estado.erro) return <Mensagem tipo="erro"><p>{estado.erro}</p></Mensagem>;
  if (!estado.disponivel) return <InstrucoesBlob />;

  return (
    <div className="adm-midia">
      {avisos.map((a) => (
        <Mensagem key={a.id} tipo={a.tipo} onFechar={() => setAvisos((l) => l.filter((x) => x.id !== a.id))}><p>{a.texto}</p></Mensagem>
      ))}

      {podeEnviar && (
        <div
          className={arrastando ? 'adm-upload adm-upload--ativo' : 'adm-upload'}
          onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(e) => { e.preventDefault(); setArrastando(false); enviarArquivos(e.dataTransfer.files); }}
        >
          <UploadCloud size={28} aria-hidden="true" />
          <p>Arraste imagens para cá ou</p>
          <label className="adm-botao adm-botao--primario adm-upload-botao">
            {enviando ? 'Enviando…' : 'Escolher arquivos'}
            <input
              ref={entradaRef}
              className="adm-sr"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
              multiple
              disabled={enviando}
              onChange={(e) => enviarArquivos(e.target.files)}
            />
          </label>
          <p className="adm-ajuda">PNG, JPEG, WebP, GIF ou AVIF, até 4 MB cada. SVG não é aceito.</p>
        </div>
      )}

      {estado.itens.length === 0 ? (
        <p className="adm-vazio">A biblioteca está vazia.</p>
      ) : (
        <ul className="adm-grade-midia" aria-label="Imagens da biblioteca">
          {estado.itens.map((item) => (
            <li key={item.url} className="adm-midia-item">
              <div className="adm-midia-previa">
                <img src={item.url} alt={`Miniatura de ${item.nome}`} loading="lazy" />
              </div>
              <div className="adm-midia-info">
                <strong title={item.nome}>{item.nome}</strong>
                <span>{formatarTamanho(item.tamanho)} · {formatarData(item.enviadoEm)}</span>
                {item.enviadoPor && <span>por {item.enviadoPor}</span>}
              </div>
              <div className="adm-botoes">
                {modo === 'selecionar' && (
                  <button type="button" className="adm-botao adm-botao--primario adm-botao--pequeno" onClick={() => aoEscolher?.(item.url)}>
                    <ImageIcon size={14} aria-hidden="true" /> Usar esta imagem
                  </button>
                )}
                <button type="button" className="adm-botao adm-botao--secundario adm-botao--pequeno" onClick={() => copiarUrl(item)}>
                  {copiado === item.url ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  {copiado === item.url ? 'Copiada' : 'Copiar URL'}
                </button>
                {podeRemover && (
                  <button type="button" className="adm-botao adm-botao--perigo-contorno adm-botao--pequeno" onClick={() => remover(item)}>
                    <Trash2 size={14} aria-hidden="true" /> Remover<span className="adm-sr"> {item.nome}</span>
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Midia() {
  return (
    <Pagina titulo="Mídia" descricao="Imagens que podem ser usadas nos campos de imagem das seções.">
      <BibliotecaMidia />
    </Pagina>
  );
}
