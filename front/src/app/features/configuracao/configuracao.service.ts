import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ConfiguracaoVencimento,
  ParametroProjeto,
  ParametrosEntrada,
} from './configuracao.modelos';

/** Cliente das rotas de configuração: parâmetros versionados (RF03) e avisos de vencimento. */
@Injectable({ providedIn: 'root' })
export class ConfiguracaoService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/v1';

  /** Versão mais recente; 404 quando o projeto ainda não tem parâmetros. */
  parametros(projetoId: number): Observable<ParametroProjeto> {
    return this.http.get<ParametroProjeto>(`${this.api}/projetos/${projetoId}/parametros`);
  }

  criarVersao(projetoId: number, entrada: ParametrosEntrada): Observable<ParametroProjeto> {
    return this.http.put<ParametroProjeto>(`${this.api}/projetos/${projetoId}/parametros`, entrada);
  }

  vencimento(): Observable<ConfiguracaoVencimento> {
    return this.http.get<ConfiguracaoVencimento>(`${this.api}/configuracoes/vencimento-contratos`);
  }

  alterarVencimento(entrada: ConfiguracaoVencimento): Observable<ConfiguracaoVencimento> {
    return this.http.put<ConfiguracaoVencimento>(
      `${this.api}/configuracoes/vencimento-contratos`,
      entrada,
    );
  }
}
