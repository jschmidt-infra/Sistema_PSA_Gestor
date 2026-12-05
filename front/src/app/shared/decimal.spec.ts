import { FormControl } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import {
  REGRAS,
  compararDecimais,
  deEscala,
  decimalBr,
  decimalValido,
  deslocarCasas,
  ehZero,
  emEscala,
  somarDecimais,
  subtrairDecimais,
  validadorDecimal,
} from './decimal';

describe('decimal', () => {
  it('converte para escala e volta, com sinal', () => {
    expect(emEscala('1.5', 2)).toBe(150n);
    expect(emEscala('-0.01', 2)).toBe(-1n);
    expect(emEscala('1.001', 2)).toBeNull();
    expect(emEscala('abc', 2)).toBeNull();
    expect(deEscala(150n, 2)).toBe('1.50');
    expect(deEscala(-5n, 2)).toBe('-0.05');
    expect(deEscala(7n, 0)).toBe('7');
  });

  it('compara sem ponto flutuante, inclusive negativos', () => {
    expect(compararDecimais('10', '10.0000')).toBe(0);
    expect(compararDecimais('0.1', '0.10000000000000001')).toBe(-1);
    expect(compararDecimais('-1', '0')).toBe(-1);
    expect(compararDecimais('x', '0')).toBeNull();
    expect(ehZero('-0.00')).toBe(true);
    expect(ehZero('0.01')).toBe(false);
  });

  it('soma e subtrai em escala fixa', () => {
    expect(somarDecimais(['0.10', '0.20'], 2)).toBe('0.30');
    expect(somarDecimais([], 2)).toBe('0.00');
    expect(somarDecimais(['1.001'], 2)).toBeNull();
    expect(subtrairDecimais('1.00', '1.50', 2)).toBe('-0.50');
  });

  it('desloca casas sem zeros supérfluos', () => {
    expect(deslocarCasas('0.04', 2)).toBe('4');
    expect(deslocarCasas('0.045', 2)).toBe('4.5');
    expect(deslocarCasas('4.5', -2)).toBe('0.045');
    expect(deslocarCasas('100', -2)).toBe('1');
    expect(deslocarCasas('-0.5', 1)).toBe('-5');
  });

  it('valida formato e limites', () => {
    expect(decimalValido('0.01', REGRAS.monetario)).toBe(true);
    expect(decimalValido('0.00', REGRAS.monetario)).toBe(false);
    expect(decimalValido('99999999999999', REGRAS.monetario)).toBe(false);
    expect(decimalValido('-1', { inteiros: 2, casas: 0 })).toBe(false);
    expect(decimalValido('-1', { inteiros: 2, casas: 0, negativo: true })).toBe(true);
    expect(decimalValido('100.0001', { inteiros: 3, casas: 4, maximo: '100' })).toBe(false);
    expect(decimalValido(null, REGRAS.area)).toBe(false);
    expect(decimalValido('0', REGRAS.areaPositiva)).toBe(false);
    expect(decimalValido('0.0000', REGRAS.areaPositiva)).toBe(false);
    expect(decimalValido('0.0001', REGRAS.areaPositiva)).toBe(true);
  });

  it('valida campos digitados com vírgula e aceita vazio', () => {
    const v = validadorDecimal({ inteiros: 1, casas: 6, minimo: '0', maximo: '1' });
    expect(v(new FormControl(''))).toBeNull();
    expect(v(new FormControl('0,5'))).toBeNull();
    expect(v(new FormControl('1,000001'))).not.toBeNull();
    expect(decimalBr('1234.5')).toBe('1234,5');
    expect(decimalBr(null)).toBe('');
  });
});
