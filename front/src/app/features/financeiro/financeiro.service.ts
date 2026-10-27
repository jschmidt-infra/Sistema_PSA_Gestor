import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Pagina } from '../../core/api/modelos';
import {
  Aporte,
  AporteEntrada,
  FiltroPagamentos,
  Pagamento,
  PagamentoEntrada,
  Saldo,
} from './financeiro.modelos';

/** Cliente das rotas financeiras (RF12–RF14, UC08), exclusivas do gestor. */
@Injectable({ providedIn: 'root' })
export class FinanceiroService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/v1';

  listarAportes(projetoId: number, page: number, size: number): Observable<Pagina<Aporte>> {
    return this.http.get<Pagina<Aporte>>(`${this.api}/projetos/${projetoId}/aportes`, {
      params: { page, size },
    });
  }

  registrarAporte(projetoId: number, entrada: AporteEntrada): Observable<Aporte> {
    return this.http.post<Aporte>(`${this.api}/projetos/${projetoId}/aportes`, entrada);
  }

  /** Sem projeto, a consulta é global. Uma consulta concluída é 200 mesmo com inconsistências. */
  saldo(projetoId?: number | null): Observable<Saldo> {
    const params: Record<string, number> = {};
    if (projetoId) params['projetoId'] = projetoId;
    return this.http.get<Saldo>(`${this.api}/financeiro/saldo`, { params });
  }

  listarPagamentos(
    filtro: FiltroPagamentos,
    page: number,
    size: number,
  ): Observable<Pagina<Pagamento>> {
    const params: Record<string, string | number> = { page, size };
    for (const [chave, valor] of Object.entries(filtro)) {
      if (valor != null && valor !== '') params[chave] = valor;
    }
    return this.http.get<Pagina<Pagamento>>(`${this.api}/pagamentos`, { params });
  }

  /**
   * 201 para o primeiro registro; 200 com o mesmo pagamento quando a chave é repetida
   * com os mesmos dados. A resposta completa é devolvida para distinguir os dois casos.
   */
  registrarPagamento(entrada: PagamentoEntrada): Observable<HttpResponse<Pagamento>> {
    return this.http.post<Pagamento>(`${this.api}/pagamentos`, entrada, { observe: 'response' });
  }
}
