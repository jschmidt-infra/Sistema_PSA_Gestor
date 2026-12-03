import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Data, Pagina } from '../../core/api/modelos';
import { SituacaoVencimento } from '../contratos/contratos.modelos';
import {
  ContratoHistorico,
  FiltrosConsulta,
  Indicadores,
  PagamentoExtrato,
  RelatorioAplicacao,
} from './consultas.modelos';
import { filtrosEfetivos } from './consultas.regras';

/** Cliente das consultas exclusivas do gestor: relatório de aplicação e indicadores. */
@Injectable({ providedIn: 'root' })
export class ConsultasService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/v1';

  relatorio(filtros: FiltrosConsulta, page: number, size: number): Observable<RelatorioAplicacao> {
    return this.http.get<RelatorioAplicacao>(`${this.api}/relatorios/aplicacao-recursos`, {
      params: { ...filtrosEfetivos(filtros), page, size },
    });
  }

  indicadores(filtros: FiltrosConsulta, dataReferencia?: Data): Observable<Indicadores> {
    const params: Record<string, string | number> = { ...filtrosEfetivos(filtros) };
    if (dataReferencia) params['dataReferencia'] = dataReferencia;
    return this.http.get<Indicadores>(`${this.api}/indicadores`, { params });
  }

  /** Contratos do produtor da sessão; não aceita outro titular por parâmetro (RN12). */
  meuHistorico(
    situacaoVencimento: Exclude<SituacaoVencimento, 'NAO_APLICAVEL'> | undefined,
    page: number,
    size: number,
  ): Observable<Pagina<ContratoHistorico>> {
    const params: Record<string, string | number> = { page, size };
    if (situacaoVencimento) params['situacaoVencimento'] = situacaoVencimento;
    return this.http.get<Pagina<ContratoHistorico>>(`${this.api}/meu-historico`, { params });
  }

  meusPagamentos(page: number, size: number): Observable<Pagina<PagamentoExtrato>> {
    return this.http.get<Pagina<PagamentoExtrato>>(`${this.api}/meu-historico/pagamentos`, {
      params: { page, size },
    });
  }
}
