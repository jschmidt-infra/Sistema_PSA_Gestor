import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { ComAlteracoesPendentes, confirmarSaidaGuard } from './alteracoes-pendentes';

function sair(pendente: boolean): boolean {
  const tela: ComAlteracoesPendentes = { temAlteracoesPendentes: () => pendente };
  return confirmarSaidaGuard(
    tela,
    {} as ActivatedRouteSnapshot,
    {} as RouterStateSnapshot,
    {} as RouterStateSnapshot,
  ) as boolean;
}

describe('confirmarSaidaGuard', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sai sem perguntar quando não há alterações', () => {
    const confirmar = vi.spyOn(window, 'confirm');
    expect(sair(false)).toBe(true);
    expect(confirmar).not.toHaveBeenCalled();
  });

  it('com alterações, respeita a decisão do usuário', () => {
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    expect(sair(true)).toBe(false);
    expect(sair(true)).toBe(true);
  });
});
