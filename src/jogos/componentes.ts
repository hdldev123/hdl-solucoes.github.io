// Telas dos jogos diários, carregadas sob demanda (docs/jogos/diario/PLANO.md, seção 4.9).
// Só import() com texto literal: o Vite precisa enxergar cada caminho. Um jogo novo não mexe neste arquivo.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export const COMPONENTES_DIARIOS: Record<string, LazyExoticComponent<ComponentType>> = {
  panelinhas: lazy(() => import('./panelinhas/Jogo')),
  emojionario: lazy(() => import('./emojionario/Jogo')),
  'quanto-custava': lazy(() => import('./quanto-custava/Jogo')),
  'rumo-certo': lazy(() => import('./rumo-certo/Jogo')),
  coroas: lazy(() => import('./coroas/Jogo')),
  'tarja-preta': lazy(() => import('./tarja-preta/Jogo')),
  colmeia: lazy(() => import('./colmeia/Jogo')),
  termometro: lazy(() => import('./termometro/Jogo')),
};
