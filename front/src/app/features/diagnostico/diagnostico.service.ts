import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Criado, Pagina } from '../../core/api/modelos';
import { Diagnostico, DiagnosticoEntrada, Questionario, Resposta } from './diagnostico.modelos';

/** Cliente das rotas do diagnóstico ambiental (UC03/UC04). */
@Injectable({ providedIn: 'root' })
export class DiagnosticoService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/v1';

  listar(propriedadeId: number, page: number, size: number): Observable<Pagina<Diagnostico>> {
    return this.http.get<Pagina<Diagnostico>>(
      `${this.api}/propriedades/${propriedadeId}/diagnosticos`,
      { params: { page, size } },
    );
  }

  /** Fixa a versão de parâmetros vigente do projeto no novo diagnóstico. */
  criar(propriedadeId: number, entrada: DiagnosticoEntrada): Observable<Criado> {
    return this.http.post<Criado>(
      `${this.api}/propriedades/${propriedadeId}/diagnosticos`,
      entrada,
    );
  }

  consultar(id: number): Observable<Diagnostico> {
    return this.http.get<Diagnostico>(`${this.api}/diagnosticos/${id}`);
  }

  /** Configuração histórica fixada no diagnóstico, não a versão atual do projeto. */
  questionario(id: number): Observable<Questionario> {
    return this.http.get<Questionario>(`${this.api}/diagnosticos/${id}/questionario`);
  }

  /** Substitui atomicamente o conjunto salvo; envie também as respostas a manter. */
  responder(id: number, respostas: Resposta[]): Observable<Diagnostico> {
    return this.http.put<Diagnostico>(`${this.api}/diagnosticos/${id}/respostas`, { respostas });
  }

  concluir(id: number): Observable<Diagnostico> {
    return this.http.post<Diagnostico>(`${this.api}/diagnosticos/${id}/concluir`, null);
  }

  reapurar(id: number): Observable<Diagnostico> {
    return this.http.post<Diagnostico>(`${this.api}/diagnosticos/${id}/reapurar`, null);
  }

  abrirCorrecao(id: number, motivo: string): Observable<Diagnostico> {
    return this.http.post<Diagnostico>(`${this.api}/diagnosticos/${id}/abrir-correcao`, { motivo });
  }
}
