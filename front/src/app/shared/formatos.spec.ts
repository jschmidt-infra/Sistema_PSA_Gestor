import {
  formatarData,
  normalizarDecimal,
  somenteDigitos,
  VALOR_MONETARIO,
  vazioParaNulo,
} from './formatos';

describe('formatos', () => {
  it('normaliza decimais digitados com vírgula sem converter para número', () => {
    expect(normalizarDecimal('10,5')).toBe('10.5');
    expect(normalizarDecimal('1.234,5678')).toBe('1234.5678');
    expect(normalizarDecimal('10.5000')).toBe('10.5000');
    expect(normalizarDecimal('  ')).toBeNull();
  });

  it('exibe datas YYYY-MM-DD sem deslocamento de fuso', () => {
    expect(formatarData('2026-01-01')).toBe('01/01/2026');
    expect(formatarData(null)).toBe('—');
  });

  it('remove máscara de documento e converte vazios em null', () => {
    expect(somenteDigitos('123.456.789-01')).toBe('12345678901');
    expect(somenteDigitos('')).toBeNull();
    expect(vazioParaNulo('  ')).toBeNull();
    expect(vazioParaNulo(' a ')).toBe('a');
  });
});

describe('VALOR_MONETARIO', () => {
  it('aceita valores com vírgula, ponto decimal ou milhar com centavos', () => {
    for (const v of ['5000', '5000,5', '5000.00', '5.000,00', '1.234.567,89']) {
      expect(VALOR_MONETARIO.test(v)).toBe(true);
    }
  });

  it('recusa milhar sem centavos, que seria ambíguo', () => {
    for (const v of ['5.000', '5,000.00', '-10', '10,123', '']) {
      expect(VALOR_MONETARIO.test(v)).toBe(false);
    }
  });
});
