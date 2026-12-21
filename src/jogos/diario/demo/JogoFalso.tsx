// Jogo falso (adivinhar um número de 1 a 9) para a página de teste local da casca. Não é um jogo do site.
import CascaDiaria from '../CascaDiaria';
import { REGRAS_FALSAS } from '../regras-falsas.mjs';
// Só para ver a folha com imagem na página de teste: usa a arte do Emojionário (o fim falso tem o mesmo formato de código).
import { imagemDoResultado } from '../../emojionario/imagem.js';

type Conteudo = { alvo: number };
type EstadoFalso = { tentativas: number[] };

const DICAS: Record<string, string> = { maior: 'O número é maior.', menor: 'O número é menor.', acertou: 'Acertou!', errou: 'Acabaram as tentativas.' };

export default function JogoFalso({ cliente, sigla }: { cliente: Parameters<typeof CascaDiaria>[0]['cliente']; sigla?: string }) {
  return (
    <CascaDiaria<Conteudo>
      slug="panelinhas"
      titulo="Jogo falso"
      regras={REGRAS_FALSAS}
      cliente={cliente}
      siglaDeTeste={sigla}
      comoJogar={['Descubra o número de 1 a 9 em até 3 tentativas.', 'Depois de cada tentativa você recebe uma dica.']}
      ehVitoria={(fim) => fim.codigo !== 'x'}
      linhasCompartilhar={({ fim }) => [fim?.codigo === 'x' ? 'Não achei o número' : `Achei em ${fim?.codigo} tentativas`]}
      imagemCompartilhar={imagemDoResultado}
      textoDaAcao={(acao) => DICAS[acao] ?? ''}
      rotuloDaFatia={(codigo) => (codigo === 'x' ? 'Não achou' : `${codigo} ${codigo === '1' ? 'tentativa' : 'tentativas'}`)}
      fim={({ conteudo, estado }) => (
        <>
          <h2>{(estado as EstadoFalso).tentativas.includes(conteudo.alvo) ? 'Você achou!' : 'Não foi dessa vez.'}</h2>
          <p>O número era {conteudo.alvo}.</p>
        </>
      )}
    >
      {({ estado, jogar, ultimaAcao }) => (
        <div className="jd-demo-tabuleiro">
          <p>Tentativas: {(estado as EstadoFalso).tentativas.join(', ') || 'nenhuma'}</p>
          <p>{DICAS[ultimaAcao] ?? 'Escolha um número.'}</p>
          <div className="ddo-acoes">
            {Array.from({ length: 9 }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" className="button ddo-botao-secundario" onClick={() => jogar({ n })}>
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
    </CascaDiaria>
  );
}
