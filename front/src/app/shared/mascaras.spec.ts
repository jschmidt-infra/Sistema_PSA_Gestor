import { FormControl } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import {
  carValido,
  mascararCar,
  mascararCpfCnpj,
  mascararTelefone,
  telefoneValido,
} from './mascaras';

describe('mascararCpfCnpj', () => {
  it('formata o CPF de forma progressiva', () => {
    expect(mascararCpfCnpj('123')).toBe('123');
    expect(mascararCpfCnpj('1234')).toBe('123.4');
    expect(mascararCpfCnpj('12345678901')).toBe('123.456.789-01');
  });

  it('passa para CNPJ a partir do 12º dígito', () => {
    expect(mascararCpfCnpj('123.456.789-012')).toBe('12.345.678/9012');
    expect(mascararCpfCnpj('12345678000190')).toBe('12.345.678/0001-90');
  });

  it('mantém valores que não cabem na máscara', () => {
    expect(mascararCpfCnpj('123456789012345')).toBe('123456789012345');
    expect(mascararCpfCnpj('abc')).toBe('abc');
  });
});

describe('mascararTelefone', () => {
  it('formata fixo e celular', () => {
    expect(mascararTelefone('5')).toBe('(5');
    expect(mascararTelefone('513')).toBe('(51) 3');
    expect(mascararTelefone('5133334444')).toBe('(51) 3333-4444');
    expect(mascararTelefone('51999998888')).toBe('(51) 99999-8888');
  });

  it('mantém formatos que não cabem na máscara', () => {
    expect(mascararTelefone('+55 51 99999-8888')).toBe('+55 51 99999-8888');
    expect(mascararTelefone('5551999998888')).toBe('5551999998888');
  });

  it('valida DDD e número', () => {
    expect(telefoneValido(new FormControl(''))).toBeNull();
    expect(telefoneValido(new FormControl('(51) 99999-8888'))).toBeNull();
    expect(telefoneValido(new FormControl('(51) 9999'))).toEqual({ telefone: true });
    expect(telefoneValido(new FormControl('+55 51 99999-8888'))).toEqual({ telefone: true });
  });
});

describe('mascararCar', () => {
  const codigo = '1A2B3C4D5E6F7A8B9C0D1E2F3A4B5C6D';

  it('formata, converte para maiúsculas e aceita colar com pontos', () => {
    expect(mascararCar('rs')).toBe('RS');
    expect(mascararCar('rs4')).toBe('RS-4');
    expect(mascararCar('RS43168081')).toBe('RS-4316808-1');
    expect(mascararCar(`RS-4316808-${codigo.match(/.{4}/g)!.join('.')}`)).toBe(
      `RS-4316808-${codigo}`,
    );
  });

  it('mantém valores fora do formato', () => {
    expect(mascararCar('123')).toBe('123');
  });

  it('valida o número completo', () => {
    expect(carValido(new FormControl(`RS-4316808-${codigo}`))).toBeNull();
    expect(carValido(new FormControl('RS-4316808-1A2B'))).toEqual({ car: true });
  });
});
