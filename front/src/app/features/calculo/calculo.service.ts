import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Criado, Pagina } from '../../core/api/modelos';
import { CalculoEntrada, CalculoPsa, Croqui, CroquiEntrada } from './calculo.modelos';

/** Cliente das rotas de cálculo do PSA e de croquis. */
@Injectable({ providedIn: 'root' })
export class CalculoService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/v1';

  /** O servidor aplica a fórmula e registra a memória; o navegador não envia o valor anual. */
  calcular(entrada: CalculoEntrada): Observable<Criado> {
    return this.http.post<Criado>(`${this.api}/calculos`, entrada);
  }

  consultar(id: number): Observable<CalculoPsa> {
    return this.http.get<CalculoPsa>(`${this.api}/calculos/${id}`);
  }

  listarDoDiagnostico(
    diagnosticoId: number,
    page: number,
    size: number,
  ): Observable<Pagina<CalculoPsa>> {
    return this.http.get<Pagina<CalculoPsa>>(`${this.api}/diagnosticos/${diagnosticoId}/calculos`, {
      params: { page, size },
    });
  }

  listarCroquis(propriedadeId: number, page: number, size: number): Observable<Pagina<Croqui>> {
    return this.http.get<Pagina<Croqui>>(`${this.api}/propriedades/${propriedadeId}/croquis`, {
      params: { page, size },
    });
  }

  /** Envio multipart (não URL nem base64). */
  enviarCroqui(propriedadeId: number, entrada: CroquiEntrada): Observable<Criado> {
    return this.http.post<Criado>(
      `${this.api}/propriedades/${propriedadeId}/croquis`,
      this.formulario(entrada),
    );
  }

  /** Substitui arquivo e área; recusado (409) quando o croqui está em contrato aprovado. */
  substituirCroqui(id: number, entrada: CroquiEntrada): Observable<Criado> {
    return this.http.put<Criado>(`${this.api}/croquis/${id}`, this.formulario(entrada));
  }

  /** Download autorizado pela API, na mesma origem; a sessão segue no cookie. */
  urlArquivo(croquiId: number): string {
    return `${this.api}/croquis/${croquiId}/arquivo`;
  }

  private formulario(e: CroquiEntrada): FormData {
    const dados = new FormData();
    dados.append('arquivo', e.arquivo, e.arquivo.name);
    dados.append('areaPsa', e.areaPsa);
    if (e.observacoes) dados.append('observacoes', e.observacoes);
    return dados;
  }
}
