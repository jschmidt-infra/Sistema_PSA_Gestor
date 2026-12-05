import { describe, expect, it } from 'vitest';
import { UltimaCarga } from './ultima-carga';

describe('UltimaCarga', () => {
  it('só a carga mais recente continua válida', () => {
    const carga = new UltimaCarga();
    const primeira = carga.iniciar();
    expect(primeira()).toBe(true);
    const segunda = carga.iniciar();
    expect(primeira()).toBe(false);
    expect(segunda()).toBe(true);
  });

  it('descarta a resposta antiga que chega depois da nova', async () => {
    const carga = new UltimaCarga();
    let exibida = '';
    const carregar = async (valor: string, atraso: number) => {
      const atual = carga.iniciar();
      await new Promise((r) => setTimeout(r, atraso));
      if (!atual()) return;
      exibida = valor;
    };
    await Promise.all([carregar('página 1', 20), carregar('página 2', 0)]);
    expect(exibida).toBe('página 2');
  });
});
