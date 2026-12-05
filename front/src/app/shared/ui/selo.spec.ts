import { describe, expect, it } from 'vitest';
import { tomDoStatus } from './selo';

describe('tomDoStatus', () => {
  it('usa a mesma cor para o mesmo estado em qualquer tela', () => {
    expect(tomDoStatus('RASCUNHO')).toBe('info');
    expect(tomDoStatus('APROVADO')).toBe('ok');
    expect(tomDoStatus('CONCLUIDO')).toBe('ok');
    expect(tomDoStatus('EM_CORRECAO')).toBe('alerta');
    expect(tomDoStatus('OUTRO')).toBe('neutro');
    expect(tomDoStatus(null)).toBe('neutro');
  });
});
