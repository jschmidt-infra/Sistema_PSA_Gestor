import { Decimal } from '../../core/api/modelos';

/** Tipos do módulo financeiro (RF10/RF11/RF18). Ver api/docs/API.md, seção UC08. */

export interface Inconsistencia {
  codigo: string;
  mensagem: string;
  recurso: string;
  registroId: number | null;
  projetoId: number | null;
  contratoId: number | null;
  compromissoId: number | null;
}

/** GET /financeiro/saldo. Totais são indicativos quando consolidacaoCompleta é false (RN11). */
export interface SaldoFinanceiro {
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

/** UC10: o primeiro lançamento do projeto pode ser o saldo inicial; os demais são aportes. */
export type TipoAporte = 'SALDO_INICIAL' | 'APORTE';

export const NOMES_TIPO_APORTE: Record<TipoAporte, string> = {
  SALDO_INICIAL: 'Saldo inicial',
  APORTE: 'Aporte',
};

export interface Aporte {
  id: number;
  projetoId: number;
  tipo: TipoAporte;
  dataAporte: string;
  valor: Decimal;
  descricao: string;
  criadoEm: string;
  criadoPor: number;
}

export interface AporteEntrada {
  tipo: TipoAporte;
  dataAporte: string;
  valor: Decimal;
  /** Origem do recurso (ex.: repasse do Fundo Municipal). */
  descricao: string;
}

/** Pagamento simulado (RF10/UC07); não há transferência bancária. */
export interface Pagamento {
  id: number;
  compromissoId: number;
  dataPagamento: string;
  valor: Decimal;
  referencia: string;
  chaveOperacao: string;
  observacao: string | null;
  criadoEm: string;
  criadoPor: number;
  /** Presentes na listagem, derivados do compromisso (RN10). */
  contratoId?: number;
  projetoId?: number;
  produtorId?: number;
}

export interface PagamentoEntrada {
  compromissoId: number;
  projetoId: number;
  valor: Decimal;
  dataPagamento: string;
  referencia: string;
  /** DT02: 16–64 caracteres [A-Za-z0-9_-], uma por operação lógica. */
  chaveOperacao: string;
  observacao: string | null;
}

export interface FiltrosPagamento {
  projetoId?: number;
  contratoId?: number;
  dataInicio?: string;
  dataFim?: string;
  chaveOperacao?: string;
}
