import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  ConfiguracaoVencimento,
  ParametroProjeto,
  ParametrosEntrada,
} from './configuracao.modelos';

/** Cliente das rotas de configuração: parâmetros por projeto (US01) e avisos de vencimento (US06). */
@Injectable({ providedIn: 'root' })
export class ConfiguracaoService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/v1';

  /** Versão mais recente do projeto; 404 quando ainda não há configuração. */
  consultarParametros(projetoId: number): Observable<ParametroProjeto> {
    return this.http.get<ParametroProjeto>(`${this.api}/projetos/${projetoId}/parametros`);
  }

  /** Cria uma nova versão; as anteriores não são alteradas. */
  salvarParametros(projetoId: number, entrada: ParametrosEntrada): Observable<ParametroProjeto> {
    return this.http.put<ParametroProjeto>(`${this.api}/projetos/${projetoId}/parametros`, entrada);
  }

  consultarVencimento(): Observable<ConfiguracaoVencimento> {
    return this.http.get<ConfiguracaoVencimento>(`${this.api}/configuracoes/vencimento-contratos`);
  }

  salvarVencimento(entrada: ConfiguracaoVencimento): Observable<ConfiguracaoVencimento> {
    return this.http.put<ConfiguracaoVencimento>(
      `${this.api}/configuracoes/vencimento-contratos`,
      entrada,
    );
  }
}
