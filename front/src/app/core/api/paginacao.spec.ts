import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { Pagina } from './modelos';
import { TAMANHO_MAXIMO, carregarTodas } from './paginacao';

function colecao(total: number) {
  const chamadas: number[] = [];
  const buscar = (page: number, size: number) => {
    chamadas.push(page);
    const inicio = page * size;
    const items = Array.from(
      { length: Math.max(0, Math.min(size, total - inicio)) },
      (_, i) => inicio + i,
    );
    return of<Pagina<number>>({ items, page, size, totalItems: total });
  };
  return { buscar, chamadas };
}

describe('carregarTodas', () => {
  it('reúne todas as páginas', async () => {
    const { buscar, chamadas } = colecao(TAMANHO_MAXIMO * 2 + 5);
    const itens = await firstValueFrom(carregarTodas(buscar));
    expect(itens).toHaveLength(TAMANHO_MAXIMO * 2 + 5);
    expect(itens.at(-1)).toBe(TAMANHO_MAXIMO * 2 + 4);
    expect(chamadas).toEqual([0, 1, 2]);
  });

  it('faz uma única chamada quando cabe numa página ou está vazia', async () => {
    const um = colecao(TAMANHO_MAXIMO);
    expect(await firstValueFrom(carregarTodas(um.buscar))).toHaveLength(TAMANHO_MAXIMO);
    expect(um.chamadas).toEqual([0]);
    const vazio = colecao(0);
    expect(await firstValueFrom(carregarTodas(vazio.buscar))).toEqual([]);
    expect(vazio.chamadas).toEqual([0]);
  });

  it('para se a API devolver página vazia antes do total', async () => {
    const chamadas: number[] = [];
    const buscar = (page: number, size: number) => {
      chamadas.push(page);
      return of<Pagina<number>>({ items: [], page, size, totalItems: 500 });
    };
    expect(await firstValueFrom(carregarTodas(buscar))).toEqual([]);
    expect(chamadas).toEqual([0]);
  });
});
