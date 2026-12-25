// Papéis e permissões do CMS (modelo do Drupal: usuário -> papel -> permissões).
// Compartilhado entre a API (autorização real) e o painel (só esconde botões).

export const PERMISSOES = {
  'conteudo.editar': 'Editar conteúdo e salvar rascunho',
  'conteudo.publicar': 'Publicar conteúdo no site',
  'conteudo.reverter': 'Reverter para uma revisão anterior',
  'revisoes.ver': 'Ver histórico de revisões',
  'midia.enviar': 'Enviar imagens para a biblioteca de mídia',
  'midia.remover': 'Remover imagens da biblioteca de mídia',
  'usuarios.gerenciar': 'Gerenciar pessoas e papéis',
  'registro.ver': 'Ver o registro de atividades',
  'agenda.editar': 'Configurar os agendamentos do Caderno (coleta e Instagram) e as datas comemorativas',
};

export const PAPEIS = {
  administrador: {
    rotulo: 'Administrador',
    descricao: 'Acesso total, inclusive pessoas e registro de atividades.',
    permissoes: Object.keys(PERMISSOES),
  },
  editor: {
    rotulo: 'Editor',
    descricao: 'Edita, publica e reverte conteúdo; gerencia mídia.',
    permissoes: ['conteudo.editar', 'conteudo.publicar', 'conteudo.reverter', 'revisoes.ver', 'midia.enviar', 'midia.remover', 'registro.ver', 'agenda.editar'],
  },
  redator: {
    rotulo: 'Redator',
    descricao: 'Edita e salva rascunhos; não publica.',
    permissoes: ['conteudo.editar', 'revisoes.ver', 'midia.enviar'],
  },
};

export function permissoesDoPapel(papel) {
  return PAPEIS[papel]?.permissoes ?? [];
}

export function pode(usuario, permissao) {
  return Boolean(usuario && usuario.ativo !== false && permissoesDoPapel(usuario.papel).includes(permissao));
}
