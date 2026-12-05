import { EMPTY, Observable, expand, map, reduce } from 'rxjs';
import { Pagina } from './modelos';

/** Maior tamanho de página aceito pela API. */
export const TAMANHO_MAXIMO = 100;

/**
 * Percorre todas as páginas de uma coleção e devolve os itens reunidos.
 * Usado nas listas de apoio (seletores, mapas de nomes) e nas listas completas
 * de uma entidade, que não podem ficar limitadas à primeira página.
 */
export function carregarTodas<T>(
  buscar: (page: number, size: number) => Observable<Pagina<T>>,
): Observable<T[]> {
  return buscar(0, TAMANHO_MAXIMO).pipe(
    expand((p) =>
      p.items.length > 0 && (p.page + 1) * TAMANHO_MAXIMO < p.totalItems
        ? buscar(p.page + 1, TAMANHO_MAXIMO)
        : EMPTY,
    ),
    map((p) => p.items),
    reduce((todos, itens) => todos.concat(itens), [] as T[]),
  );
}
