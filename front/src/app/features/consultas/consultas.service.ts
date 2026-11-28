import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Data } from '../../core/api/modelos';
import { FiltrosConsulta, Indicadores, RelatorioAplicacao } from './consultas.modelos';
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
}
