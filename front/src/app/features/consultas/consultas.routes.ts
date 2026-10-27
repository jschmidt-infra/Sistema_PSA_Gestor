import { Routes } from '@angular/router';

/** Relatório e indicadores do gestor. O histórico do produtor tem rota própria. */
export const CONSULTAS_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'relatorio' },
  { path: 'relatorio', loadComponent: () => import('./relatorio').then((m) => m.Relatorio) },
  { path: 'indicadores', loadComponent: () => import('./indicadores').then((m) => m.Indicadores) },
];
