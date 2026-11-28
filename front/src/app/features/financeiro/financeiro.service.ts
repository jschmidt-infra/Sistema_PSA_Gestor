import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Criado, Pagina } from '../../core/api/modelos';
import { Aporte, AporteEntrada, SaldoFinanceiro } from './financeiro.modelos';

/** Cliente das rotas financeiras (exclusivas do gestor). Os valores vêm sempre do banco. */
@Injectable({ providedIn: 'root' })
export class FinanceiroService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/v1';

  /** Situação consolidada; sem projeto, a consulta é global. */
  saldo(projetoId?: number): Observable<SaldoFinanceiro> {
    const params: Record<string, number> = {};
    if (projetoId) params['projetoId'] = projetoId;
    return this.http.get<SaldoFinanceiro>(`${this.api}/financeiro/saldo`, { params });
  }

  listarAportes(projetoId: number, page: number, size: number): Observable<Pagina<Aporte>> {
    return this.http.get<Pagina<Aporte>>(`${this.api}/projetos/${projetoId}/aportes`, {
      params: { page, size },
    });
  }

  /** UC10: novo lançamento; não substitui os anteriores (RN08). */
  registrarAporte(projetoId: number, entrada: AporteEntrada): Observable<Aporte & Criado> {
    return this.http.post<Aporte & Criado>(`${this.api}/projetos/${projetoId}/aportes`, entrada);
  }
}
