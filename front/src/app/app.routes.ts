import { Routes } from '@angular/router';
import { anonimoGuard, autenticadoGuard, perfilGuard } from './core/auth/guards';
import { Shell } from './core/layout/shell';
import { AcessoNegado, Indisponivel, NaoEncontrada } from './shared/ui/paginas-status';

/**
 * Rotas organizadas pelos módulos do backend. Cada módulo é carregado sob demanda,
 * reduzindo o pacote inicial (Arquitetura 2.0, seção 11.1).
 */
export const routes: Routes = [
  {
    path: 'login',
    canActivate: [anonimoGuard],
    loadComponent: () => import('./features/acesso/login').then((m) => m.Login),
  },
  { path: 'indisponivel', component: Indisponivel },
  {
    path: '',
    component: Shell,
    canActivate: [autenticadoGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
      {
        path: 'inicio',
        loadComponent: () => import('./features/inicio/inicio').then((m) => m.Inicio),
      },

      // acesso
      {
        path: 'usuarios',
        canActivate: [perfilGuard('ADMINISTRADOR')],
        loadComponent: () => import('./features/acesso/usuarios').then((m) => m.Usuarios),
      },
      {
        path: 'conta/senha',
        loadComponent: () => import('./features/acesso/alterar-senha').then((m) => m.AlterarSenha),
      },

      // cadastros
      {
        path: 'produtores',
        canActivate: [perfilGuard('GESTOR', 'TECNICO')],
        loadChildren: () =>
          import('./features/cadastros/cadastros.routes').then((m) => m.PRODUTORES_ROUTES),
      },
      {
        path: 'propriedades',
        canActivate: [perfilGuard('GESTOR', 'TECNICO')],
        loadChildren: () =>
          import('./features/cadastros/cadastros.routes').then((m) => m.PROPRIEDADES_ROUTES),
      },

      // configuracao
      {
        path: 'parametros',
        canActivate: [perfilGuard('ADMINISTRADOR')],
        loadComponent: () => import('./features/configuracao/parametros').then((m) => m.Parametros),
      },
      {
        path: 'configuracoes/vencimento',
        canActivate: [perfilGuard('ADMINISTRADOR')],
        loadComponent: () => import('./features/configuracao/vencimento').then((m) => m.Vencimento),
      },

      // diagnostico e calculo
      {
        path: 'diagnosticos',
        canActivate: [perfilGuard('GESTOR', 'TECNICO')],
        loadChildren: () =>
          import('./features/diagnostico/diagnostico.routes').then((m) => m.DIAGNOSTICOS_ROUTES),
      },
      {
        path: 'calculos',
        canActivate: [perfilGuard('GESTOR', 'TECNICO')],
        loadChildren: () =>
          import('./features/diagnostico/diagnostico.routes').then((m) => m.CALCULOS_ROUTES),
      },

      // contratos
      {
        path: 'contratos',
        canActivate: [perfilGuard('GESTOR', 'TECNICO')],
        loadChildren: () =>
          import('./features/contratos/contratos.routes').then((m) => m.CONTRATOS_ROUTES),
      },

      // financeiro
      {
        path: 'financeiro',
        canActivate: [perfilGuard('GESTOR')],
        loadChildren: () =>
          import('./features/financeiro/financeiro.routes').then((m) => m.FINANCEIRO_ROUTES),
      },

      // consultas
      {
        path: 'consultas',
        canActivate: [perfilGuard('GESTOR')],
        loadChildren: () =>
          import('./features/consultas/consultas.routes').then((m) => m.CONSULTAS_ROUTES),
      },
      {
        path: 'meu-historico',
        canActivate: [perfilGuard('PRODUTOR')],
        loadComponent: () =>
          import('./features/consultas/meu-historico').then((m) => m.MeuHistorico),
      },

      { path: 'acesso-negado', component: AcessoNegado },
      { path: '**', component: NaoEncontrada },
    ],
  },
];
