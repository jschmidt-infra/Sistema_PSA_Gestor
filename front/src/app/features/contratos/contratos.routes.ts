import { Routes } from '@angular/router';
import { perfilGuard } from '../../core/auth/guards';

/** Gestor e técnico consultam; criação, edição e formalização são do gestor. */
export const CONTRATOS_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./contratos-lista').then((m) => m.ContratosLista) },
  {
    path: 'novo',
    canActivate: [perfilGuard('GESTOR')],
    loadComponent: () => import('./contrato-form').then((m) => m.ContratoForm),
  },
  {
    path: ':id',
    loadComponent: () => import('./contrato-detalhe').then((m) => m.ContratoDetalhe),
  },
  {
    path: ':id/editar',
    canActivate: [perfilGuard('GESTOR')],
    loadComponent: () => import('./contrato-form').then((m) => m.ContratoForm),
  },
];
