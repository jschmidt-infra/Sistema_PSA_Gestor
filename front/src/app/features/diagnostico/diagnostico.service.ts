import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Criado, Pagina } from '../../core/api/modelos';
import {
  Calculo,
  CalculoEntrada,
  Diagnostico,
  DiagnosticoEntrada,
  Questionario,
  Resposta,
} from './diagnostico.modelos';

/** Cliente das rotas de diagnóstico (RF04–RF06) e cálculo do PSA (RF07). */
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

  criar(propriedadeId: number, entrada: DiagnosticoEntrada): Observable<Criado> {
    return this.http.post<Criado>(
      `${this.api}/propriedades/${propriedadeId}/diagnosticos`,
      entrada,
    );
  }

  consultar(id: number): Observable<Diagnostico> {
    return this.http.get<Diagnostico>(`${this.api}/diagnosticos/${id}`);
  }

  questionario(id: number): Observable<Questionario> {
    return this.http.get<Questionario>(`${this.api}/diagnosticos/${id}/questionario`);
  }

  /** Substitui atomicamente o conjunto salvo: envie todas as respostas que devem permanecer. */
  salvarRespostas(id: number, respostas: Resposta[]): Observable<Diagnostico> {
    return this.http.put<Diagnostico>(`${this.api}/diagnosticos/${id}/respostas`, { respostas });
  }

  concluir(id: number): Observable<Diagnostico> {
    return this.http.post<Diagnostico>(`${this.api}/diagnosticos/${id}/concluir`, null);
  }

  reapurar(id: number): Observable<Diagnostico> {
    return this.http.post<Diagnostico>(`${this.api}/diagnosticos/${id}/reapurar`, null);
  }

  abrirCorrecao(id: number, motivo: string): Observable<Diagnostico> {
    return this.http.post<Diagnostico>(`${this.api}/diagnosticos/${id}/abrir-correcao`, {
      motivo,
    });
  }

  calcular(entrada: CalculoEntrada): Observable<Criado> {
    return this.http.post<Criado>(`${this.api}/calculos`, entrada);
  }

  consultarCalculo(id: number): Observable<Calculo> {
    return this.http.get<Calculo>(`${this.api}/calculos/${id}`);
  }
}
