import { Routes } from '@angular/router';
import { anonimoGuard, autenticadoGuard, perfilGuard } from './core/auth/guards';
import { Shell } from './core/layout/shell';
import { confirmarSaidaGuard } from './shared/alteracoes-pendentes';
import {
  AcessoNegado,
  EmConstrucao,
  Indisponivel,
  NaoEncontrada,
} from './shared/ui/paginas-status';

/** Funcionalidade com API pronta e tela ainda não implementada. */
function emConstrucao(path: string, titulo: string, ...perfis: Parameters<typeof perfilGuard>) {
  return { path, component: EmConstrucao, canActivate: [perfilGuard(...perfis)], data: { titulo } };
}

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

      // diagnostico
      {
        path: 'diagnosticos/:id',
        canActivate: [perfilGuard('GESTOR', 'TECNICO')],
        canDeactivate: [confirmarSaidaGuard],
        loadComponent: () =>
          import('./features/diagnostico/diagnostico').then((m) => m.Diagnostico),
      },

      // calculo
      {
        path: 'diagnosticos/:id/calculos',
        canActivate: [perfilGuard('GESTOR', 'TECNICO')],
        loadComponent: () =>
          import('./features/calculo/calculo-psa').then((m) => m.CalculoPsaPagina),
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
        path: 'financeiro/saldo',
        canActivate: [perfilGuard('GESTOR')],
        loadComponent: () => import('./features/financeiro/saldo').then((m) => m.Saldo),
      },
      {
        path: 'financeiro/aportes',
        canActivate: [perfilGuard('GESTOR')],
        canDeactivate: [confirmarSaidaGuard],
        loadComponent: () => import('./features/financeiro/aportes').then((m) => m.Aportes),
      },

      {
        path: 'financeiro/pagamentos',
        canActivate: [perfilGuard('GESTOR')],
        loadComponent: () =>
          import('./features/financeiro/pagamentos-lista').then((m) => m.PagamentosLista),
      },
      {
        path: 'financeiro/pagamentos/novo',
        canActivate: [perfilGuard('GESTOR')],
        canDeactivate: [confirmarSaidaGuard],
        loadComponent: () =>
          import('./features/financeiro/pagamento-novo').then((m) => m.PagamentoNovo),
      },

      // consultas
      {
        path: 'consultas/relatorio',
        canActivate: [perfilGuard('GESTOR')],
        loadComponent: () => import('./features/consultas/relatorio').then((m) => m.Relatorio),
      },
      {
        path: 'consultas/indicadores',
        canActivate: [perfilGuard('GESTOR')],
        loadComponent: () => import('./features/consultas/indicadores').then((m) => m.Indicadores),
      },

      // meu histórico: próxima etapa
      // configuracao
      {
        path: 'parametros',
        canActivate: [perfilGuard('ADMINISTRADOR')],
        canDeactivate: [confirmarSaidaGuard],
        loadComponent: () => import('./features/configuracao/parametros').then((m) => m.Parametros),
      },
      {
        path: 'configuracoes/vencimento',
        canActivate: [perfilGuard('ADMINISTRADOR')],
        loadComponent: () =>
          import('./features/configuracao/avisos-vencimento').then((m) => m.AvisosVencimento),
      },

      emConstrucao('meu-historico', 'Meu histórico', 'PRODUTOR'),

      { path: 'acesso-negado', component: AcessoNegado },
      { path: '**', component: NaoEncontrada },
    ],
  },
];
