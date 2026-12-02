import { GRUPOS } from '../../cms/esquema.js';
import TabelaSecoes from '../TabelaSecoes.jsx';
import { Pagina } from '../ui.jsx';

export default function ListaSecoes({ grupo }) {
  const info = GRUPOS.find((g) => g.id === grupo);
  return (
    <Pagina titulo={info?.rotulo || 'Seções'} descricao={info?.descricao}>
      <TabelaSecoes grupo={grupo} titulo={info?.rotulo} />
    </Pagina>
  );
}
