import { filtrosEfetivos, periodoValido } from './consultas.regras';

describe('filtros das consultas (RN23)', () => {
  it('aceita limites isolados e iguais, recusa período invertido', () => {
    expect(periodoValido({})).toBe(true);
    expect(periodoValido({ dataInicio: '2026-11-01' })).toBe(true);
    expect(periodoValido({ dataFim: '2026-11-30' })).toBe(true);
    expect(periodoValido({ dataInicio: '2026-11-30', dataFim: '2026-11-30' })).toBe(true);
    expect(periodoValido({ dataInicio: '2026-12-01', dataFim: '2026-11-30' })).toBe(false);
  });

  it('descarta filtros vazios', () => {
    expect(filtrosEfetivos({ projetoId: 2, dataInicio: '', subBaciaId: undefined })).toEqual({
      projetoId: 2,
    });
  });
});
