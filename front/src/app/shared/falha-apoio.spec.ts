import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { FalhaApoio } from './falha-apoio';

describe('FalhaApoio', () => {
  it('segue com o valor vazio e registra a falha', async () => {
    const apoio = new FalhaApoio();
    const erro = new HttpErrorResponse({ status: 503 });
    expect(await firstValueFrom(throwError(() => erro).pipe(apoio.tratar<number[]>([])))).toEqual(
      [],
    );
    expect(apoio.falha()?.status).toBe(503);
    expect(apoio.falha()?.mensagem).toContain('listas desta tela');
  });

  it('não registra nada quando a lista carrega', async () => {
    const apoio = new FalhaApoio();
    expect(await firstValueFrom(of([1]).pipe(apoio.tratar<number[]>([])))).toEqual([1]);
    expect(apoio.falha()).toBeNull();
  });
});
