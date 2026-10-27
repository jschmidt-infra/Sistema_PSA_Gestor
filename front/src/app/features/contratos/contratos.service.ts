import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Data, Pagina } from '../../core/api/modelos';
import {
  Compromisso,
  Contrato,
  ContratoEntrada,
  ContratoResumo,
  FiltroContratos,
} from './contratos.modelos';

/** Cliente das rotas de contratos (RF09–RF11) e alertas de vencimento. */
@Injectable({ providedIn: 'root' })
export class ContratosService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/v1/contratos';

  listar(filtro: FiltroContratos, page: number, size: number): Observable<Pagina<ContratoResumo>> {
    const params: Record<string, string | number> = { page, size };
    for (const [chave, valor] of Object.entries(filtro)) {
      if (valor != null && valor !== '') params[chave] = valor;
    }
    return this.http.get<Pagina<ContratoResumo>>(this.api, { params });
  }

  consultar(id: number): Observable<Contrato> {
    return this.http.get<Contrato>(`${this.api}/${id}`);
  }

  criar(entrada: ContratoEntrada): Observable<Contrato> {
    return this.http.post<Contrato>(this.api, entrada);
  }

  editar(id: number, entrada: ContratoEntrada): Observable<Contrato> {
    return this.http.put<Contrato>(`${this.api}/${id}`, entrada);
  }

  gerarDocumento(id: number): Observable<{ arquivoDisponivel: boolean }> {
    return this.http.post<{ arquivoDisponivel: boolean }>(
      `${this.api}/${id}/gerar-documento`,
      null,
    );
  }

  baixarDocumento(id: number): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.api}/${id}/documento`, {
      observe: 'response',
      responseType: 'blob',
    });
  }

  registrarAssinatura(id: number, dataRegistro: Data): Observable<Contrato> {
    return this.http.post<Contrato>(`${this.api}/${id}/assinatura-simulada`, { dataRegistro });
  }

  /** Aprova e reserva o valor do exercício inicial; exige saldo disponível no projeto. */
  aprovar(id: number, exercicio: number): Observable<Contrato> {
    return this.http.post<Contrato>(`${this.api}/${id}/aprovar`, { exercicio });
  }

  compromissos(id: number): Observable<Pagina<Compromisso>> {
    return this.http.get<Pagina<Compromisso>>(`${this.api}/${id}/compromissos`, {
      params: { page: 0, size: 100 },
    });
  }
}
