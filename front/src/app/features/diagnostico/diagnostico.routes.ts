import { Routes } from '@angular/router';

/** Diagnósticos são abertos a partir da propriedade; o cálculo, a partir do diagnóstico. */
export const DIAGNOSTICOS_ROUTES: Routes = [
  {
    path: ':id',
    loadComponent: () => import('./diagnostico-detalhe').then((m) => m.DiagnosticoDetalhe),
  },
];

export const CALCULOS_ROUTES: Routes = [
  { path: ':id', loadComponent: () => import('./calculo-detalhe').then((m) => m.CalculoDetalhe) },
];
