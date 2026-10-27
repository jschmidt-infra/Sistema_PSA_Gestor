import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Data, Decimal, Instante, Pagina } from '../../core/api/modelos';
import {
  AvisoVencimento,
  SituacaoVencimento,
  StatusContrato,
} from '../contratos/contratos.modelos';

export interface FiltroConsulta {
  projetoId?: number | null;
  subBaciaId?: number | null;
  dataInicio?: Data | null;
  dataFim?: Data | null;
}

export interface PagamentoRelatorio {
  id: number;
  dataPagamento: Data;
  valor: Decimal;
  referencia: string;
  contratoId: number;
  projetoId: number;
  produtorId: number;
}

/** Totais consideram todo o conjunto filtrado, não só a página. */
export interface Relatorio extends Pagina<PagamentoRelatorio> {
  totalPago: Decimal;
}

export interface Indicadores {
  produtoresParticipantes: number;
  areaProtegida: Decimal;
  /** Indicadores não financeiros podem vir do cache (Redis); este é o instante da apuração. */
  apuradoEm: Instante;
  totalPago: Decimal;
  mediaPorPagamento: Decimal | null;
  financeiroApuradoEm: Instante;
}

export interface ContratoHistorico extends AvisoVencimento {
  id: number;
  numero: string;
  status: StatusContrato;
  inicio: Data;
  fim: Data;
  valorAnual: Decimal;
  pontuacao: Decimal;
  areaContratada: Decimal;
  totalPago: Decimal;
}

export interface PagamentoExtrato {
  id: number;
  dataPagamento: Data;
  valor: Decimal;
  referencia: string;
  observacao: string | null;
  contratoId: number;
  numero: string;
  projetoId: number;
}

function parametros(filtro: object, extra: Record<string, string | number> = {}) {
  const params: Record<string, string | number> = { ...extra };
  for (const [chave, valor] of Object.entries(filtro)) {
    if (valor != null && valor !== '') params[chave] = valor;
  }
  return params;
}

/** Cliente das consultas (RF15, RF16, RF18). O histórico usa sempre o vínculo da sessão. */
@Injectable({ providedIn: 'root' })
export class ConsultasService {
  private readonly http = inject(HttpClient);
  private readonly api = '/api/v1';

  relatorio(filtro: FiltroConsulta, page: number, size: number): Observable<Relatorio> {
    return this.http.get<Relatorio>(`${this.api}/relatorios/aplicacao-recursos`, {
      params: parametros(filtro, { page, size }),
    });
  }

  indicadores(filtro: FiltroConsulta & { dataReferencia?: Data | null }): Observable<Indicadores> {
    return this.http.get<Indicadores>(`${this.api}/indicadores`, { params: parametros(filtro) });
  }

  meuHistorico(
    situacaoVencimento: SituacaoVencimento | null,
    page: number,
    size: number,
  ): Observable<Pagina<ContratoHistorico>> {
    return this.http.get<Pagina<ContratoHistorico>>(`${this.api}/meu-historico`, {
      params: parametros({ situacaoVencimento }, { page, size }),
    });
  }

  meuExtrato(page: number, size: number): Observable<Pagina<PagamentoExtrato>> {
    return this.http.get<Pagina<PagamentoExtrato>>(`${this.api}/meu-historico/pagamentos`, {
      params: { page, size },
    });
  }
}
