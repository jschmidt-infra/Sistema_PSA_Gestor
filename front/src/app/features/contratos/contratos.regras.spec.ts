import { avisoVencimento, exercicioInicial, vigenciaValida } from './contratos.regras';

describe('aviso de vencimento (RN21)', () => {
  it('usa a classificação da API, com singular e plural', () => {
    expect(avisoVencimento('VENCIDO', -3)).toEqual({ texto: 'Vencido há 3 dias', tom: 'inativo' });
    expect(avisoVencimento('VENCIDO', -1)?.texto).toBe('Vencido há 1 dia');
    expect(avisoVencimento('VENCE_HOJE', 0)?.texto).toBe('Vence hoje');
    expect(avisoVencimento('PROXIMO_DO_VENCIMENTO', 30)?.texto).toBe('Vence em 30 dias');
    expect(avisoVencimento('DENTRO_DO_PRAZO', 200)?.tom).toBe('ok');
  });

  it('rascunho não tem aviso', () => {
    expect(avisoVencimento('NAO_APLICAVEL', null)).toBeNull();
    expect(avisoVencimento(undefined, undefined)).toBeNull();
  });
});

describe('vigência e exercício', () => {
  it('aceita vigência de um dia e rejeita fim anterior ao início (CT55)', () => {
    expect(vigenciaValida('2026-11-06', '2026-11-06')).toBe(true);
    expect(vigenciaValida('2026-11-06', '2027-11-05')).toBe(true);
    expect(vigenciaValida('2026-11-06', '2026-11-05')).toBe(false);
    expect(vigenciaValida('', '2026-11-05')).toBe(false);
  });

  it('exercício inicial é o ano de início', () => {
    expect(exercicioInicial('2026-11-06')).toBe(2026);
  });
});
