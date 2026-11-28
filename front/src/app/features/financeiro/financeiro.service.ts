import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Criado, Pagina } from '../../core/api/modelos';
import {
  Aporte,
  AporteEntrada,
  FiltrosPagamento,
  Pagamento,
  PagamentoEntrada,
  SaldoFinanceiro,
} from './financeiro.modelos';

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

  /**
   * Registra o pagamento simulado. A resposta completa permite distinguir 201 (novo) de
   * 200 (reenvio idêntico já registrado). Nunca é repetido automaticamente.
   */
  pagar(entrada: PagamentoEntrada): Observable<HttpResponse<Pagamento>> {
    return this.http.post<Pagamento>(`${this.api}/pagamentos`, entrada, { observe: 'response' });
  }

  listarPagamentos(
    filtros: FiltrosPagamento,
    page: number,
    size: number,
  ): Observable<Pagina<Pagamento>> {
    const params: Record<string, string | number> = { page, size };
    for (const [chave, valor] of Object.entries(filtros)) {
      if (valor !== undefined && valor !== null && valor !== '') params[chave] = valor;
    }
    return this.http.get<Pagina<Pagamento>>(`${this.api}/pagamentos`, { params });
  }

  consultarPagamento(id: number): Observable<Pagamento> {
    return this.http.get<Pagamento>(`${this.api}/pagamentos/${id}`);
  }
}
