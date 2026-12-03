import { CanDeactivateFn } from '@angular/router';

/** Telas que podem ter dados digitados e ainda não confirmados pela API. */
export interface ComAlteracoesPendentes {
  temAlteracoesPendentes(): boolean;
}

export const MENSAGEM_ALTERACOES_PENDENTES =
  'Há alterações que ainda não foram salvas. Deseja sair mesmo assim e descartá-las?';

/**
 * Pede confirmação ao sair de uma tela com alterações não salvas (Entrega 4, seção 4.2).
 * Sair sem confirmar não grava nada: a decisão é apenas manter ou abandonar a tela.
 */
export const confirmarSaidaGuard: CanDeactivateFn<ComAlteracoesPendentes> = (tela) =>
  !tela?.temAlteracoesPendentes() || window.confirm(MENSAGEM_ALTERACOES_PENDENTES);

/**
 * Para recarregar ou fechar a aba: o navegador mostra o aviso padrão dele.
 * Use com @HostListener('window:beforeunload', ['$event']).
 */
export function avisarAoFecharAba(tela: ComAlteracoesPendentes, evento: BeforeUnloadEvent): void {
  if (tela.temAlteracoesPendentes()) evento.preventDefault();
}
