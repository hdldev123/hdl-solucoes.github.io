// Compartilhamento do Disco de Ouro: invólucro fino da folha comum aos jogos.
import { useCallback } from 'react';
import { ROTAS, type Musica } from '../contrato.js';
import { linkCompleto } from '../../compartilhar/textos.js';
import { TEXTOS } from '../textos.js';
import FolhaCompartilhar from '../../compartilhar/FolhaCompartilhar';
import { gerarImagem } from './imagem.js';
import { legendaCompartilhar, textoAlternativo } from './legenda.js';

type Props = {
  tipo: 'escolhas' | 'campea';
  itens: { ano: number; musica: Musica }[];
  totalAnos?: number;
  aoFechar: () => void;
};

export default function Compartilhar({ tipo, itens, totalAnos, aoFechar }: Props) {
  const gerar = useCallback(() => gerarImagem({ tipo, itens, totalAnos }), [tipo, itens, totalAnos]);
  return (
    <FolhaCompartilhar
      gerar={gerar}
      nomeArquivo={tipo === 'campea' ? 'disco-de-ouro-campea.png' : TEXTOS.compartilhar.arquivo}
      alt={textoAlternativo({ tipo, itens })}
      texto={legendaCompartilhar({ tipo, itens })}
      tituloCompartilhamento={TEXTOS.jogo.nome}
      link={linkCompleto(ROTAS.jogo)}
      aoFechar={aoFechar}
    />
  );
}
