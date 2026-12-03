import { Data, Decimal, Instante } from '../../core/api/modelos';
import { SituacaoVencimento } from '../contratos/contratos.modelos';

/** Tipos das consultas do gestor (RF12/RF13; US04/US05). Ver api/docs/API.md. */

export interface FiltrosConsulta {
  projetoId?: number;
  subBaciaId?: number;
  /** Datas inclusivas, referentes à data do pagamento (RN23). */
  dataInicio?: Data;
  dataFim?: Data;
}

export interface LinhaRelatorio {
  id: number;
  dataPagamento: Data;
  valor: Decimal;
  referencia: string;
  contratoId: number;
  projetoId: number;
  produtorId: number;
}

/** Página do relatório; totalItems e totalPago abrangem todo o recorte, não só a página. */
export interface RelatorioAplicacao {
  items: LinhaRelatorio[];
  page: number;
  size: number;
  totalItems: number;
  totalPago: Decimal;
}

export interface Indicadores {
  /** Produtores distintos em contratos vigentes na data de referência (pode vir do cache). */
  produtoresParticipantes: number;
  /** Soma das áreas contratadas; não é união geoespacial. */
  areaProtegida: Decimal;
  /** Momento da apuração dos indicadores não financeiros; até 60 s de defasagem. */
  apuradoEm: Instante;
  totalPago: Decimal;
  /** Média por registro de pagamento; null quando não há pagamentos. */
  mediaPorPagamento: Decimal | null;
  financeiroApuradoEm: Instante;
}

/** Item de GET /meu-historico: contrato do produtor da sessão, com valores e aviso (RF16/US07). */
export interface ContratoHistorico {
  id: number;
  numero: string;
  status: 'RASCUNHO' | 'APROVADO';
  inicio: Data;
  fim: Data;
  valorAnual: Decimal;
  pontuacao: Decimal;
  areaContratada: Decimal;
  totalPago: Decimal;
  situacaoVencimento: SituacaoVencimento;
  diasParaVencimento: number | null;
  antecedenciaAvisoDias: number;
  dataReferenciaVencimento: Data;
}

/** Item de GET /meu-historico/pagamentos: repasse simulado do próprio produtor. */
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
