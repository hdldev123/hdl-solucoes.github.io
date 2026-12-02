import { Pencil } from 'lucide-react';
import { GRUPOS, SECOES } from '../../cms/esquema.js';
import { useDocumento, useSessao } from '../Contexto.jsx';
import { Pagina, Selo } from '../ui.jsx';

export default function ListaSecoes({ grupo }) {
  const doc = useDocumento();
  const { pode } = useSessao();
  const info = GRUPOS.find((g) => g.id === grupo);
  const secoes = SECOES.filter((s) => s.grupo === grupo);
  const podeEditar = pode('conteudo.editar');

  return (
    <Pagina titulo={info?.rotulo || 'Seções'} descricao={info?.descricao}>
      <div className="adm-tabela-rolagem">
        <table className="adm-tabela">
          <caption className="adm-sr">{info?.rotulo}: seções que podem ser editadas</caption>
          <thead>
            <tr>
              <th scope="col">Seção</th>
              <th scope="col">Descrição</th>
              <th scope="col">Status</th>
              <th scope="col"><span className="adm-sr">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {secoes.map((s) => {
              const valor = doc.editado?.[s.id];
              const temVisivel = s.campos.some((c) => c.chave === 'visivel');
              const temAtivo = s.campos.some((c) => c.chave === 'ativo' && c.tipo === 'booleano');
              return (
                <tr key={s.id}>
                  <th scope="row" className="adm-celula-titulo"><a href={`#/editar/${s.id}`}>{s.rotulo}</a></th>
                  <td className="adm-celula-descricao">{s.descricao}</td>
                  <td>
                    <div className="adm-selos">
                      {temVisivel && (valor?.visivel === false ? <Selo>Oculta</Selo> : <Selo tipo="ok">Visível</Selo>)}
                      {temAtivo && (valor?.ativo ? <Selo tipo="aviso">Ativo</Selo> : <Selo>Inativo</Selo>)}
                      {doc.diferentesDoPublicado.includes(s.id) && <Selo tipo="info">Alterada no rascunho</Selo>}
                      {doc.naoSalvas.includes(s.id) && <Selo tipo="aviso">Não salva</Selo>}
                    </div>
                  </td>
                  <td className="adm-celula-acao">
                    <a className="adm-botao adm-botao--secundario adm-botao--pequeno" href={`#/editar/${s.id}`}>
                      <Pencil size={14} aria-hidden="true" /> {podeEditar ? 'Editar' : 'Ver'}<span className="adm-sr"> {s.rotulo}</span>
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Pagina>
  );
}
