// @ts-check
// Fila de exemplo da Panelinhas (docs/jogos/panelinhas/PLANO.md, seção 7): 3 dias com conteúdo inventado, só para testar a tela.
// Vale na máquina do dev sem chave e, fora de produção, enquanto fila.gerada.js estiver vazio. Em produção, nunca.
// Traz uma palavra de 12 caracteres sem espaço, um item de duas palavras, itens com hífen e grupos para provocar "faltou uma".

/** @type {{ versao: 1, formato: 'aberto', jogo: 'panelinhas', inicio: null, fila: unknown }} */
export default {
  versao: 1,
  formato: 'aberto',
  jogo: 'panelinhas',
  inicio: null,
  fila: {
    versao: 1,
    jogo: 'panelinhas',
    geradoEm: '2026-12-05T00:00:00.000Z',
    rascunho: true,
    dias: [
      {
        "dia": 1,
        "palavras": [
          "FIREFOX",
          "TRIÂNGULO",
          "CONCHA",
          "PRANCHA",
          "CÍRCULO",
          "RALADOR",
          "BALDE",
          "OPERA",
          "GUARDA-SOL",
          "ESPÁTULA",
          "QUADRILÁTERO",
          "CHROME",
          "PENEIRA",
          "LOSANGO",
          "SAFARI",
          "AREIA"
        ],
        "grupos": [
          {
            "nivel": 1,
            "tema": "Formas geométricas",
            "itens": [
              1,
              4,
              10,
              13
            ]
          },
          {
            "nivel": 2,
            "tema": "Coisas de praia",
            "itens": [
              3,
              6,
              8,
              15
            ]
          },
          {
            "nivel": 3,
            "tema": "Navegadores",
            "itens": [
              0,
              7,
              11,
              14
            ]
          },
          {
            "nivel": 4,
            "tema": "Utensílios de cozinha",
            "itens": [
              2,
              5,
              9,
              12
            ]
          }
        ],
        "tecnologia": 3
      },
      {
        "dia": 2,
        "palavras": [
          "ZÉFIRO",
          "OURIVES",
          "LIMÃO",
          "EXT4",
          "ZINCAGEM",
          "BERGAMOTA",
          "FAT32",
          "LARANJA",
          "MINUANO",
          "CHUMBADA",
          "MONÇÃO",
          "APFS",
          "TANGERINA",
          "NTFS",
          "PRATELEIRA",
          "SIROCO"
        ],
        "grupos": [
          {
            "nivel": 1,
            "tema": "Cítricos do pomar inventado",
            "itens": [
              2,
              5,
              7,
              12
            ]
          },
          {
            "nivel": 2,
            "tema": "Ventos regionais",
            "itens": [
              0,
              8,
              10,
              15
            ]
          },
          {
            "nivel": 3,
            "tema": "Sistemas de arquivos",
            "itens": [
              3,
              6,
              11,
              13
            ]
          },
          {
            "nivel": 4,
            "tema": "Começam com um metal",
            "itens": [
              1,
              4,
              9,
              14
            ]
          }
        ],
        "tecnologia": 3
      },
      {
        "dia": 3,
        "palavras": [
          "TÂMISA",
          "ESCRIVANINHA",
          "NILO",
          "ARMÁRIO",
          "PÉGASO",
          "ETHERNET",
          "PÉTALA",
          "VGA",
          "RIO NEGRO",
          "ESTANTE",
          "PÉROLA",
          "P2",
          "USB-C",
          "PÉSSIMO",
          "POLTRONA",
          "DANÚBIO"
        ],
        "grupos": [
          {
            "nivel": 1,
            "tema": "Móveis",
            "itens": [
              1,
              3,
              9,
              14
            ]
          },
          {
            "nivel": 2,
            "tema": "Entradas de aparelhos",
            "itens": [
              5,
              7,
              11,
              12
            ]
          },
          {
            "nivel": 3,
            "tema": "Rios do mundo",
            "itens": [
              0,
              2,
              8,
              15
            ]
          },
          {
            "nivel": 4,
            "tema": "Começam com pé",
            "itens": [
              4,
              6,
              10,
              13
            ]
          }
        ],
        "tecnologia": 2
      }
    ],
  },
};
