// Tabela de seções (como a lista "Conteúdo" do Drupal): nome + descrição, situação e ação.
// No celular cada linha vira um bloco empilhado (ver .adm-secoes no admin.css).
import { ChevronRight } from 'lucide-react';
import { GRUPOS, SECOES } from '../cms/esquema.js';
import { useDocumento, useSessao } from './Contexto.jsx';
import { Selo } from './ui.jsx';

export function SelosSecao({ secao }) {
  const doc = useDocumento();
  const valor = doc.editado?.[secao.id];
  const temVisivel = secao.campos.some((c) => c.chave === 'visivel');
  const temAtivo = secao.campos.some((c) => c.chave === 'ativo' && c.tipo === 'booleano');
  const naoSalva = doc.naoSalvas.includes(secao.id);
  const alterada = doc.diferentesDoPublicado.includes(secao.id);
  return (
    <div className="adm-selos">
      {naoSalva && <Selo tipo="aviso">Não salva</Selo>}
      {!naoSalva && alterada && <Selo tipo="info">No rascunho</Selo>}
      {temAtivo && (valor?.ativo ? <Selo tipo="aviso">Ativo</Selo> : <Selo>Desligado</Selo>)}
      {temVisivel && valor?.visivel === false && <Selo>Oculta</Selo>}
      {!naoSalva && !alterada && !temAtivo && valor?.visivel !== false && <span className="adm-mudo adm-selo-vazio">No ar</span>}
    </div>
  );
}

function Linha({ secao, rotuloAcao }) {
  return (
    <tr>
      <th scope="row">
        <a className="adm-secao-nome" href={`#/editar/${secao.id}`}>{secao.rotulo}</a>
        <span className="adm-secao-descricao">{secao.descricao}</span>
      </th>
      <td className="adm-secao-situacao"><SelosSecao secao={secao} /></td>
      <td className="adm-secao-acao">
        <a href={`#/editar/${secao.id}`} tabIndex={-1} aria-hidden="true">
          {rotuloAcao} <ChevronRight size={16} />
        </a>
      </td>
    </tr>
  );
}

/** grupo: id do grupo para listar só ele; sem grupo, lista todos com cabeçalhos. */
export default function TabelaSecoes({ grupo, titulo }) {
  const { pode } = useSessao();
  const rotuloAcao = pode('conteudo.editar') ? 'Editar' : 'Ver';
  const grupos = grupo ? GRUPOS.filter((g) => g.id === grupo) : GRUPOS;
  return (
    <div className="adm-secoes-caixa">
      <table className="adm-secoes">
        <caption className="adm-sr">{titulo || 'Seções do site'}</caption>
        <thead>
          <tr>
            <th scope="col">Seção</th>
            <th scope="col">Situação</th>
            <th scope="col"><span className="adm-sr">Ação</span></th>
          </tr>
        </thead>
        {grupos.map((g) => (
          <tbody key={g.id}>
            {!grupo && (
              <tr className="adm-secoes-grupo">
                <th scope="colgroup" colSpan={3}>{g.rotulo}</th>
              </tr>
            )}
            {SECOES.filter((s) => s.grupo === g.id).map((s) => <Linha key={s.id} secao={s} rotuloAcao={rotuloAcao} />)}
          </tbody>
        ))}
      </table>
    </div>
  );
}
