import { Routes } from '@angular/router';
import { perfilGuard } from '../../core/auth/guards';
import { confirmarSaidaGuard } from '../../shared/alteracoes-pendentes';

/** Rotas de contratos: gestor prepara e formaliza; técnico consulta. */
export const CONTRATOS_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./contratos-lista').then((m) => m.ContratosLista) },
  {
    path: 'novo',
    canActivate: [perfilGuard('GESTOR')],
    canDeactivate: [confirmarSaidaGuard],
    loadComponent: () => import('./contrato').then((m) => m.ContratoPagina),
  },
  {
    path: ':id',
    canDeactivate: [confirmarSaidaGuard],
    loadComponent: () => import('./contrato').then((m) => m.ContratoPagina),
  },
];
