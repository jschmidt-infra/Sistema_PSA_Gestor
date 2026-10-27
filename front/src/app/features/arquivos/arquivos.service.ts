import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Criado, Decimal, Instante, Pagina } from '../../core/api/modelos';

export interface Croqui {
  id: number;
  propriedadeId: number;
  nomeOriginal: string;
  tipoMime: string;
  tamanho: number;
  areaPsa: Decimal;
  observacoes: string | null;
  criadoEm: Instante;
}

export interface CroquiEntrada {
  arquivo: File;
  areaPsa: Decimal;
  observacoes: string | null;
}

/** Limites conferidos novamente pela API (application.yml e ArquivoService). */
export const TAMANHO_MAXIMO_CROQUI = 10 * 1024 * 1024;
export const TIPOS_CROQUI = ['application/pdf', 'image/png', 'image/jpeg'];

/**
 * Cliente das rotas de croqui (RF08). Os arquivos são enviados em multipart/form-data
 * e baixados pela API, que verifica o titular; o bucket R2 nunca é acessado diretamente.
 */
@Injectable({ providedIn: 'root' })
export class ArquivosService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/v1';

  listarCroquis(propriedadeId: number, page: number, size: number): Observable<Pagina<Croqui>> {
    return this.http.get<Pagina<Croqui>>(`${this.api}/propriedades/${propriedadeId}/croquis`, {
      params: { page, size },
    });
  }

  enviarCroqui(propriedadeId: number, entrada: CroquiEntrada): Observable<Criado> {
    return this.http.post<Criado>(
      `${this.api}/propriedades/${propriedadeId}/croquis`,
      this.formulario(entrada),
    );
  }

  substituirCroqui(id: number, entrada: CroquiEntrada): Observable<Criado> {
    return this.http.put<Criado>(`${this.api}/croquis/${id}`, this.formulario(entrada));
  }

  baixarCroqui(id: number): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.api}/croquis/${id}/arquivo`, {
      observe: 'response',
      responseType: 'blob',
    });
  }

  private formulario(entrada: CroquiEntrada): FormData {
    // O navegador define o Content-Type com o boundary do multipart.
    const dados = new FormData();
    dados.append('arquivo', entrada.arquivo, entrada.arquivo.name);
    dados.append('areaPsa', entrada.areaPsa);
    if (entrada.observacoes) dados.append('observacoes', entrada.observacoes);
    return dados;
  }
}
