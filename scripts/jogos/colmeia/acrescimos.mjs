// Formas de dicionário que o léxico guarda de outro jeito (docs/jogos/colmeia/PLANO.md, seção 2.4, passo 5), cada uma com
// justificativa. O script confere cada uma contra os mesmos filtros de letras e de bloqueio e ignora a que já está no
// dicionário. Mudar a lista muda o dicionário: depois da estreia, só na v2 (CM-07).
const PLURAL = 'Substantivo usado só no plural: o léxico guarda só o singular, que tem outro sentido ou nenhum';
/** @type {readonly { forma: string, motivo: string }[]} */
export const ACRESCIMOS = Object.freeze([
  { forma: 'férias', motivo: PLURAL },
  { forma: 'óculos', motivo: 'Substantivo de forma única (singular e plural iguais), que o léxico não traz como lema' },
  { forma: 'pêsames', motivo: PLURAL },
  { forma: 'arredores', motivo: PLURAL },
  { forma: 'costas', motivo: PLURAL },
]);
