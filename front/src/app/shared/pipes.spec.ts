import { describe, expect, it } from 'vitest';
import { AreaPipe, DataPipe, DecimalBrPipe, InstantePipe, MoedaPipe } from './pipes';

describe('pipes de exibição', () => {
  it('formatam e tratam ausência com travessão', () => {
    expect(new MoedaPipe().transform('1234.5')).toMatch(/R\$\s1\.234,50/);
    expect(new MoedaPipe().transform(null)).toBe('—');
    expect(new AreaPipe().transform('10.5')).toBe('10,50 ha');
    expect(new DataPipe().transform('2026-12-05')).toBe('05/12/2026');
    expect(new InstantePipe().transform(undefined)).toBe('—');
    expect(new DecimalBrPipe().transform('0.833333')).toBe('0,833333');
    expect(new DecimalBrPipe().transform(null)).toBe('—');
  });
});
