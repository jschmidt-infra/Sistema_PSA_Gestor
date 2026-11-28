import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SaldoFinanceiro } from './financeiro.modelos';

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
}
