import { useEffect, useMemo, useState } from 'react';
import { ler, mensagemDe } from '../api.js';
import { formatarData, ROTULOS_ACAO, rotuloAcao } from '../logica.js';
import { Carregando, Mensagem, Pagina } from '../ui.jsx';

export default function Registro() {
  const [estado, setEstado] = useState({ carregando: true, itens: [], erro: '' });
  const [acao, setAcao] = useState('');
  const [pessoa, setPessoa] = useState('');

  useEffect(() => {
    let vivo = true;
    ler('registro', { limite: '300' }).then((r) => {
      if (!vivo) return;
      if (r.ok) setEstado({ carregando: false, itens: r.dados.itens || [], erro: '' });
      else setEstado({ carregando: false, itens: [], erro: mensagemDe(r, 'Não foi possível carregar o registro.') });
    });
    return () => { vivo = false; };
  }, []);

  const pessoas = useMemo(() => [...new Set(estado.itens.map((i) => i.quem).filter(Boolean))].sort(), [estado.itens]);
  const filtrados = useMemo(
    () => estado.itens.filter((i) => (!acao || i.acao === acao) && (!pessoa || i.quem === pessoa)),
    [estado.itens, acao, pessoa],
  );

  return (
    <Pagina
      titulo="Registro de atividades"
      migalhas={[{ rotulo: 'Relatórios' }]}
      descricao="Quem fez o quê e quando. Os registros mais recentes aparecem primeiro."
    >
      {estado.carregando && <Carregando />}
      {estado.erro && <Mensagem tipo="erro"><p>{estado.erro}</p></Mensagem>}
      {!estado.carregando && !estado.erro && (
        <>
          <div className="adm-filtros">
            <div className="adm-campo">
              <label className="adm-rotulo" htmlFor="adm-f-acao">Ação</label>
              <select id="adm-f-acao" className="adm-entrada" value={acao} onChange={(e) => setAcao(e.target.value)}>
                <option value="">Todas</option>
                {Object.entries(ROTULOS_ACAO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="adm-campo">
              <label className="adm-rotulo" htmlFor="adm-f-pessoa">Pessoa</label>
              <select id="adm-f-pessoa" className="adm-entrada" value={pessoa} onChange={(e) => setPessoa(e.target.value)}>
                <option value="">Todas</option>
                {pessoas.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            {(acao || pessoa) && (
              <button type="button" className="adm-botao adm-botao--texto" onClick={() => { setAcao(''); setPessoa(''); }}>Limpar filtros</button>
            )}
          </div>
          <p className="adm-ajuda" role="status">{filtrados.length} de {estado.itens.length} registros.</p>
          {filtrados.length === 0 ? <p className="adm-vazio">Nenhum registro encontrado.</p> : (
            <div className="adm-tabela-rolagem">
              <table className="adm-tabela">
                <caption className="adm-sr">Registro de atividades</caption>
                <thead>
                  <tr>
                    <th scope="col">Data</th>
                    <th scope="col">Pessoa</th>
                    <th scope="col">Ação</th>
                    <th scope="col">Detalhe</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((i, idx) => (
                    <tr key={`${i.em}-${idx}`}>
                      <td className="adm-nowrap"><time dateTime={i.em}>{formatarData(i.em)}</time></td>
                      <td>{i.quem || <span className="adm-mudo">sistema</span>}</td>
                      <td>{rotuloAcao(i.acao)}</td>
                      <td>{i.detalhe || <span className="adm-mudo">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Pagina>
  );
}
