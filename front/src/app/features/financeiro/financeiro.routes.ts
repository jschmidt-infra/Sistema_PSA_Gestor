import { Routes } from '@angular/router';

/** Rotas financeiras: todas exclusivas do gestor (guard aplicado no módulo). */
export const FINANCEIRO_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'saldo' },
  { path: 'saldo', loadComponent: () => import('./saldo').then((m) => m.Saldo) },
  { path: 'aportes', loadComponent: () => import('./aportes').then((m) => m.Aportes) },
  { path: 'pagamentos', loadComponent: () => import('./pagamentos').then((m) => m.Pagamentos) },
];
