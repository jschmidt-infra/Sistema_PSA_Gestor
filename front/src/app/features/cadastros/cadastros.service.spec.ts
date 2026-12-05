import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { CadastrosService } from './cadastros.service';

describe('CadastrosService: referências', () => {
  const geracao = signal(0);
  let service: CadastrosService;
  let backend: HttpTestingController;

  beforeEach(() => {
    geracao.set(0);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { geracao: geracao.asReadonly() } },
      ],
    });
    service = TestBed.inject(CadastrosService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  function responder(nome: string): void {
    backend
      .expectOne((r) => r.url === '/api/v1/projetos')
      .flush({ items: [{ id: 1, nome }], page: 0, size: 100, totalItems: 1 });
  }

  it('reaproveita a lista dentro da mesma sessão', async () => {
    const primeira = firstValueFrom(service.projetos());
    responder('Projeto A');
    expect((await primeira)[0].nome).toBe('Projeto A');
    expect((await firstValueFrom(service.projetos()))[0].nome).toBe('Projeto A');
  });

  it('descarta a lista quando a conta muda', async () => {
    const primeira = firstValueFrom(service.projetos());
    responder('Da conta anterior');
    await primeira;

    geracao.set(1);
    const segunda = firstValueFrom(service.projetos());
    responder('Da conta atual');
    expect((await segunda)[0].nome).toBe('Da conta atual');
  });
});
