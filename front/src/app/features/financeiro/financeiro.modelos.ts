import { Data, Decimal, Instante } from '../../core/api/modelos';

export type TipoAporte = 'SALDO_INICIAL' | 'APORTE';

export const NOMES_TIPO_APORTE: Record<TipoAporte, string> = {
  SALDO_INICIAL: 'Saldo inicial',
  APORTE: 'Aporte',
};

export interface Aporte {
  id: number;
  projetoId: number;
  tipo: TipoAporte;
  dataAporte: Data;
  valor: Decimal;
  descricao: string;
  criadoEm: Instante;
  criadoPor: number;
}

export interface AporteEntrada {
  tipo: TipoAporte;
  dataAporte: Data;
  valor: Decimal;
  descricao: string;
}

export interface Inconsistencia {
  codigo: string;
  mensagem: string;
  recurso: string;
  registroId: number | null;
  projetoId: number | null;
  contratoId: number | null;
  compromissoId: number | null;
}

/** UC08 — totais e resultado da conferência da consolidação financeira. */
export interface Saldo {
  recursos: Decimal;
  totalPago: Decimal;
  saldoCaixa: Decimal;
  saldoComprometido: Decimal;
  saldoDisponivel: Decimal;
  consolidacaoCompleta: boolean;
  statusConsolidacao: 'COMPLETA' | 'INCOMPLETA';
  mensagem: string | null;
  quantidadeInconsistencias: number;
  inconsistencias: Inconsistencia[];
}

export interface Pagamento {
  id: number;
  compromissoId: number;
  valor: Decimal;
  dataPagamento: Data;
  referencia: string;
  chaveOperacao: string;
  observacao: string | null;
  criadoEm: Instante;
  criadoPor: number;
  contratoId: number;
  projetoId: number;
  produtorId: number;
}

export interface PagamentoEntrada {
  compromissoId: number;
  projetoId: number;
  valor: Decimal;
  dataPagamento: Data;
  referencia: string;
  /** Uma por operação lógica, preservada em reenvios (16 a 64 caracteres [A-Za-z0-9_-]). */
  chaveOperacao: string;
  observacao: string | null;
}

export interface FiltroPagamentos {
  projetoId?: number | null;
  contratoId?: number | null;
  dataInicio?: Data | null;
  dataFim?: Data | null;
  chaveOperacao?: string | null;
}

/** Nova chave de idempotência; UUID (36 caracteres) atende ao formato exigido pela API. */
export function novaChaveOperacao(): string {
  return crypto.randomUUID();
}
