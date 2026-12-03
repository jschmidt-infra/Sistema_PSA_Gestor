import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Data, Pagina } from '../../core/api/modelos';
import {
  CompromissoAnual,
  Contrato,
  ContratoEntrada,
  ContratoResumo,
  FiltrosContrato,
} from './contratos.modelos';

/** Cliente das rotas de contratos. Aprovação e reserva ficam a cargo do financeiro na API. */
@Injectable({ providedIn: 'root' })
export class ContratosService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/v1/contratos';

  listar(filtros: FiltrosContrato, page: number, size: number): Observable<Pagina<ContratoResumo>> {
    const params: Record<string, string | number> = { page, size };
    for (const [chave, valor] of Object.entries(filtros)) {
      if (valor !== undefined && valor !== null && valor !== '') params[chave] = valor;
    }
    return this.http.get<Pagina<ContratoResumo>>(this.api, { params });
  }

  consultar(id: number): Observable<Contrato> {
    return this.http.get<Contrato>(`${this.api}/${id}`);
  }

  criar(entrada: ContratoEntrada): Observable<Contrato> {
    return this.http.post<Contrato>(this.api, entrada);
  }

  /** Só rascunhos; invalida o documento gerado anteriormente. */
  editar(id: number, entrada: ContratoEntrada): Observable<Contrato> {
    return this.http.put<Contrato>(`${this.api}/${id}`, entrada);
  }

  /** Gera o PDF e registra a fotografia dos dados; não aprova nem reserva. */
  gerarDocumento(id: number): Observable<{ arquivoDisponivel: boolean }> {
    return this.http.post<{ arquivoDisponivel: boolean }>(
      `${this.api}/${id}/gerar-documento`,
      null,
    );
  }

  /** Registro simulado, único e posterior à geração do documento (RN20). */
  registrarAssinatura(id: number, dataRegistro: Data): Observable<Contrato> {
    return this.http.post<Contrato>(`${this.api}/${id}/assinatura-simulada`, { dataRegistro });
  }

  /** Aprova e reserva o valor anual do exercício inicial, de forma atômica (RN16). */
  aprovar(id: number, exercicio: number): Observable<Contrato> {
    return this.http.post<Contrato>(`${this.api}/${id}/aprovar`, { exercicio });
  }

  compromissos(id: number): Observable<Pagina<CompromissoAnual>> {
    return this.http.get<Pagina<CompromissoAnual>>(`${this.api}/${id}/compromissos`, {
      params: { page: 0, size: 100 },
    });
  }

  urlDocumento(id: number): string {
    return `${this.api}/${id}/documento`;
  }
}
